import { median, percentile } from './stats'

export type FrameSample = {
  now: number
  presentedFrames: number
  /** Camera capture to frame callback. Null when the browser gives no capture time. */
  captureToCallbackMs: number | null
  modelMs: number
  frameToResultMs: number
}

export type PerformanceSummary = {
  processedFrames: number
  cameraFps: number | null
  droppedCameraFrames: number
  droppedDisplayFrames: number
  captureToCallbackMs: Spread
  modelMs: Spread
  frameToResultMs: Spread
  timestampSource: 'captureTime' | 'callbackNow' | 'mixed' | null
}
type Spread = { median: number | null; p95: number | null }

/** Collects frame measurements. With a limit it keeps only the newest samples. */
export class Metrics {
  private samples: (FrameSample & { displayDrops: number })[] = []
  private pendingDisplayDrops = 0

  constructor(private readonly limit = Infinity) {}

  addFrame(sample: FrameSample): void {
    // The counter restarts when the camera changes.
    const previous = this.samples.at(-1)
    if (previous && sample.presentedFrames <= previous.presentedFrames) this.samples = []
    this.samples.push({ ...sample, displayDrops: this.pendingDisplayDrops })
    this.pendingDisplayDrops = 0
    if (this.samples.length > this.limit) this.samples.shift()
  }

  addDroppedDisplayFrames(count: number): void {
    this.pendingDisplayDrops += count
  }

  summary(): PerformanceSummary {
    const first = this.samples[0]
    const last = this.samples.at(-1)
    const presented = first && last ? last.presentedFrames - first.presentedFrames : 0
    const elapsed = first && last ? last.now - first.now : 0
    const captures = this.samples.flatMap((s) => (s.captureToCallbackMs === null ? [] : [s.captureToCallbackMs]))
    return {
      processedFrames: this.samples.length,
      cameraFps: elapsed > 0 ? (presented * 1000) / elapsed : null,
      droppedCameraFrames: first ? presented - (this.samples.length - 1) : 0,
      droppedDisplayFrames: this.samples.reduce((sum, s) => sum + s.displayDrops, 0),
      captureToCallbackMs: spread(captures),
      modelMs: spread(this.samples.map((s) => s.modelMs)),
      frameToResultMs: spread(this.samples.map((s) => s.frameToResultMs)),
      timestampSource: !first
        ? null
        : captures.length === this.samples.length
          ? 'captureTime'
          : captures.length === 0
            ? 'callbackNow'
            : 'mixed',
    }
  }
}

function spread(values: number[]): Spread {
  return { median: median(values), p95: percentile(values, 95) }
}

/** Calls back with the number of display refreshes missed since the last one, whenever that is not zero. */
export function watchDisplay(onDropped: (count: number) => void): void {
  const gaps: number[] = []
  let last = 0
  const tick = (now: number) => {
    const gap = now - last
    // A long gap means the tab was hidden, not that the display stuttered.
    if (last && gap < 1000) {
      const refresh = median(gaps)
      if (refresh && gaps.length >= 30) {
        const missed = Math.round(gap / refresh) - 1
        if (missed > 0) onDropped(missed)
      }
      gaps.push(gap)
      if (gaps.length > 120) gaps.shift()
    }
    last = now
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
