import type { LabelledHand } from './hands'
import type { FromWorker, ToWorker } from './tracker.worker'
import workerUrl from './tracker.worker.ts?worker&url'

export const MEDIAPIPE_VERSION = '1.5.0'

export type Detection = { hands: LabelledHand[]; modelMs: number }
export type Tracker = {
  delegate: 'GPU' | 'CPU'
  /** Takes over the frame and closes it. Wait for the result before sending the next one. */
  detect(frame: VideoFrame, now: number): Promise<Detection>
}

/** Loads the hand model in a worker. Reports a failure after loading through onFailure, once. */
export function createTracker(onFailure: (message: string) => void): Promise<Tracker> {
  // A worker loaded from a file would escape the page's Content-Security-Policy, and MediaPipe would
  // send usage metrics to Google. A worker started from a blob inherits the policy.
  const script = `import ${JSON.stringify(new URL(workerUrl, location.href).href)}`
  const blobUrl = URL.createObjectURL(new Blob([script], { type: 'text/javascript' }))
  const worker = new Worker(blobUrl, { type: 'module' })
  const send = (message: ToWorker, transfer: Transferable[] = []) => worker.postMessage(message, transfer)

  return new Promise((resolve, reject) => {
    let loaded = false
    let onResult: (detection: Detection) => void = () => {}
    const fail = (message: string) => {
      worker.terminate()
      URL.revokeObjectURL(blobUrl)
      if (loaded) onFailure(message)
      else reject(new Error(message))
    }
    worker.addEventListener('error', (event) => fail(event.message || 'its worker could not start.'))
    worker.addEventListener('message', ({ data }: MessageEvent<FromWorker>) => {
      if (data.type === 'failed') {
        fail(data.message)
      } else if (data.type === 'result') {
        onResult(data)
      } else {
        loaded = true
        URL.revokeObjectURL(blobUrl)
        resolve({
          delegate: data.delegate,
          detect: (frame, now) =>
            new Promise((done) => {
              onResult = done
              send({ type: 'detect', frame, now }, [frame])
            }),
        })
      }
    })
    // Absolute, because Vite's development server refuses to serve a relative import from public/.
    send({ type: 'load', assets: new URL(`${import.meta.env.BASE_URL}mediapipe`, location.href).href })
  })
}
