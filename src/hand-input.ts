import { CameraError, listCameras, openCamera, type Resolution } from './camera'
import { assignHands } from './hands'
import { LatestOnly } from './latest-only'
import type { FrameSample } from './metrics'
import { HANDS, PinchDetector, type Hand, type HandLandmarks, type PinchConfig, type PinchEvent, type Ratios } from './pinch'
import { createTracker, type Tracker } from './tracker'

/** The first frames include shader compilation, so they would distort the statistics. */
export const WARM_UP_FRAMES = 30

/** What one camera frame showed. */
export type HandFrame = {
  /** When the camera captured the frame, on the performance.now() clock. */
  time: number
  /** When the browser presented the frame. */
  now: number
  /** Presses and releases seen on this frame. */
  events: readonly PinchEvent[]
  /** The joints of every visible hand. Empty when no hand is visible. */
  hands: readonly HandLandmarks[]
  /** Picture width / height. Joints are 0..1 on each axis, so drawing them needs it. */
  aspect: number
  /** Thumb-to-fingertip ratios, or null for a hand that is not visible. */
  ratios: Readonly<Record<Hand, Ratios | null>>
  /** Hands that were visible on the previous frame and no longer are. */
  lost: readonly Hand[]
  /** Measurements of this frame, or null while the model warms up. */
  sample: FrameSample | null
}

export type HandInputStatus =
  | { state: 'starting-camera' | 'loading-model' | 'ready' }
  | { state: 'error'; message: string; retry?: () => void }

export type HandInputHandlers = {
  onFrame(frame: HandFrame): void
  onStatus(status: HandInputStatus): void
  /** The camera stopped or is changing. Carries a release for every finger that was down. */
  onReset(releases: readonly PinchEvent[]): void
}

/** An empty device ID means any camera. */
export type CameraChoice = { deviceId: string; size: Resolution }
export const DEFAULT_CAMERA: CameraChoice = { deviceId: '', size: { width: 640, height: 480 } }

/** A camera frame on its way to the model. */
type PendingFrame = {
  frame: VideoFrame
  time: number
  now: number
  captureTime: number | null
  presentedFrames: number
  aspect: number
  cameraStart: number
}

/** Turns the camera picture into presses and releases. Owns the camera, the hand model and the pinch detector. */
export class HandInput {
  /** Swaps the left and right labels, for cameras where they come out reversed. */
  swapHands = false

  private readonly detector = new PinchDetector()
  private tracker: Tracker | null = null
  private trackerError = ''
  private stream: MediaStream | null = null
  private cameraError: Extract<HandInputStatus, { state: 'error' }> | null = null
  private choice = DEFAULT_CAMERA
  private availableCameras: readonly MediaDeviceInfo[] = []
  /** Counts camera starts, so a slow one cannot overwrite a newer one. */
  private cameraStarts = 0
  private warmUp = WARM_UP_FRAMES
  private newestFrame: number | null = null
  private readonly pending = new LatestOnly<PendingFrame>(
    (item) => this.process(item),
    (item) => item.frame.close(),
  )

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly handlers: HandInputHandlers,
  ) {}

  get config(): Readonly<PinchConfig> {
    return this.detector.config
  }

  set config(config: PinchConfig) {
    this.detector.config = { ...config }
  }

  /** Every press up to this frame time has been reported. Null before the first frame. */
  get completeUntil(): number | null {
    return this.newestFrame
  }

  get ready(): boolean {
    return this.tracker !== null && this.stream !== null
  }

  get delegate(): Tracker['delegate'] | null {
    return this.tracker?.delegate ?? null
  }

  /** The camera in use, or null while there is none. */
  get track(): MediaStreamTrack | null {
    return this.stream?.getVideoTracks()[0] ?? null
  }

  get cameras(): readonly MediaDeviceInfo[] {
    return this.availableCameras
  }

  start(choice: CameraChoice = DEFAULT_CAMERA): void {
    if (!('requestVideoFrameCallback' in this.video) || !('VideoFrame' in window)) {
      this.handlers.onStatus({ state: 'error', message: 'This browser is too old. Use a current version of Chrome or Safari.' })
      return
    }
    this.video.requestVideoFrameCallback(this.onFrame)
    void this.useCamera(choice)
    void this.loadTracker()
  }

  async useCamera(choice: CameraChoice): Promise<void> {
    const start = ++this.cameraStarts
    this.choice = choice
    this.cameraError = null
    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = null
    this.reset()
    this.reportStatus()
    let opened: MediaStream | null = null
    try {
      opened = await openCamera(choice.deviceId, choice.size)
      if (start !== this.cameraStarts) return stop(opened)
      opened.getVideoTracks()[0]!.addEventListener('ended', () => {
        if (start === this.cameraStarts) this.failCamera('The camera was disconnected.')
      })
      this.video.srcObject = opened
      await this.video.play()
      const cameras = await listCameras()
      // Also covers a camera that was disconnected during the lines above.
      if (start !== this.cameraStarts || this.cameraError) return stop(opened)
      this.availableCameras = cameras
      this.stream = opened
      this.reportStatus()
    } catch (error) {
      if (opened) stop(opened)
      if (start !== this.cameraStarts) return
      // Forget the choice, so retrying can fall back to any working camera.
      this.choice = { ...choice, deviceId: '' }
      this.failCamera(error instanceof CameraError ? error.message : `The camera could not start: ${errorText(error)}`)
    }
  }

  private failCamera(message: string): void {
    this.stream = null
    this.cameraError = { state: 'error', message, retry: () => void this.useCamera(this.choice) }
    this.reset()
    this.reportStatus()
  }

  private async loadTracker(): Promise<void> {
    try {
      this.tracker = await createTracker((message) => {
        this.tracker = null
        this.trackerError = `The hand model stopped working: ${message}`
        this.reset()
        this.reportStatus()
      })
    } catch (error) {
      this.trackerError = `The hand model could not load: ${errorText(error)}`
    }
    this.reportStatus()
  }

  private reset(): void {
    this.handlers.onReset(this.detector.update([], 1, performance.now()))
  }

  /** Camera messages take priority: without a camera, the model does not matter yet. */
  private reportStatus(): void {
    this.handlers.onStatus(
      this.cameraError
        ? this.cameraError
        : !this.stream
          ? { state: 'starting-camera' }
          : this.trackerError
            ? { state: 'error', message: this.trackerError, retry: () => location.reload() }
            : { state: this.tracker ? 'ready' : 'loading-model' },
    )
  }

  private readonly onFrame = (now: number, metadata: VideoFrameCallbackMetadata): void => {
    this.video.requestVideoFrameCallback(this.onFrame)
    const { videoWidth, videoHeight } = this.video
    if (!this.tracker || !this.stream || !videoWidth) return
    const captureTime = validCaptureTime(metadata.captureTime, now)
    this.pending.add({
      frame: new VideoFrame(this.video),
      time: captureTime ?? now,
      now,
      captureTime,
      presentedFrames: metadata.presentedFrames,
      aspect: videoWidth / videoHeight,
      cameraStart: this.cameraStarts,
    })
  }

  private async process({ frame, time, now, captureTime, presentedFrames, aspect, cameraStart }: PendingFrame): Promise<void> {
    if (!this.tracker) return frame.close()
    const { hands: detections, modelMs } = await this.tracker.detect(frame, now)
    // The camera may have stopped or changed in the meantime.
    if (!this.stream || cameraStart !== this.cameraStarts) return

    const hands = assignHands(detections, this.swapHands)
    const visibleBefore = HANDS.filter((hand) => this.detector.ratios(hand) !== null)
    const events = this.detector.update(hands, aspect, time)
    const ratios = { left: this.detector.ratios('left'), right: this.detector.ratios('right') }
    this.newestFrame = time

    let sample: FrameSample | null = null
    if (this.warmUp > 0) {
      this.warmUp--
    } else {
      sample = {
        now,
        presentedFrames,
        captureToCallbackMs: captureTime === null ? null : now - captureTime,
        modelMs,
        frameToResultMs: performance.now() - time,
      }
    }
    this.handlers.onFrame({ time, now, events, hands, aspect, ratios, lost: visibleBefore.filter((hand) => !ratios[hand]), sample })
  }
}

/** Capture times on another clock would corrupt every measurement, so implausible ones are rejected. */
function validCaptureTime(captureTime: number | undefined, now: number): number | null {
  if (captureTime === undefined || !Number.isFinite(captureTime)) return null
  const age = now - captureTime
  return age > -50 && age < 1000 ? captureTime : null
}

function stop(stream: MediaStream): void {
  stream.getTracks().forEach((track) => track.stop())
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error))
