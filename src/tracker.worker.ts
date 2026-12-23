// Runs the hand model away from the page, so that it cannot hold up drawing.
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import type { LabelledHand } from './hands'

export type ToWorker = { type: 'load'; assets: string } | { type: 'detect'; frame: VideoFrame; now: number }
export type FromWorker =
  | { type: 'ready'; delegate: 'GPU' | 'CPU' }
  | { type: 'result'; hands: LabelledHand[]; modelMs: number }
  | { type: 'failed'; message: string }

const reply = (message: FromWorker) => self.postMessage(message)
let landmarker: HandLandmarker | null = null
let lastTimestamp = 0

async function load(assets: string): Promise<void> {
  const fileset = await FilesetResolver.forVisionTasks(assets, true)
  const create = (delegate: 'GPU' | 'CPU') =>
    HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: `${assets}/hand_landmarker.task`, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
    })
  let delegate: 'GPU' | 'CPU' = 'GPU'
  landmarker = await create('GPU').catch((error: unknown) => {
    console.warn('GPU delegate unavailable, using CPU.', error)
    delegate = 'CPU'
    return create('CPU')
  })
  reply({ type: 'ready', delegate })
}

function detect(frame: VideoFrame, now: number): void {
  try {
    const start = performance.now()
    // MediaPipe requires strictly increasing timestamps.
    lastTimestamp = Math.max(now, lastTimestamp + 1)
    const result = landmarker!.detectForVideo(frame, lastTimestamp)
    const modelMs = performance.now() - start
    const hands = result.landmarks.map((landmarks, i) => {
      const category = result.handedness[i]?.[0]
      return { label: category?.categoryName ?? '', score: category?.score ?? 0, landmarks }
    })
    reply({ type: 'result', hands, modelMs })
  } finally {
    // The camera stops delivering when too many frames stay open.
    frame.close()
  }
}

self.addEventListener('message', async ({ data }: MessageEvent<ToWorker>) => {
  try {
    if (data.type === 'load') await load(data.assets)
    else detect(data.frame, data.now)
  } catch (error) {
    reply({ type: 'failed', message: error instanceof Error ? error.message : String(error) })
  }
})
