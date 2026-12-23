import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'
import type { LabelledHand } from './hands'

export const MEDIAPIPE_VERSION = '1.5.0'
export const HAND_CONNECTIONS = HandLandmarker.HAND_CONNECTIONS

export type Tracker = {
  delegate: 'GPU' | 'CPU'
  /** Blocks until the model has finished. */
  detect(video: HTMLVideoElement, now: number): LabelledHand[]
}

export async function createTracker(): Promise<Tracker> {
  const assets = `${import.meta.env.BASE_URL}mediapipe`
  const fileset = await FilesetResolver.forVisionTasks(assets)
  const create = (delegate: 'GPU' | 'CPU') =>
    HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: `${assets}/hand_landmarker.task`, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
    })

  let delegate: Tracker['delegate'] = 'GPU'
  const landmarker = await create('GPU').catch((error: unknown) => {
    console.warn('GPU delegate unavailable, using CPU.', error)
    delegate = 'CPU'
    return create('CPU')
  })

  let lastTimestamp = 0
  return {
    delegate,
    detect(video, now) {
      // MediaPipe requires strictly increasing timestamps.
      lastTimestamp = Math.max(now, lastTimestamp + 1)
      const result = landmarker.detectForVideo(video, lastTimestamp)
      return result.landmarks.map((landmarks, i) => {
        const category = result.handedness[i]?.[0]
        return { label: category?.categoryName ?? '', score: category?.score ?? 0, landmarks }
      })
    },
  }
}
