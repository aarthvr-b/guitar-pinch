// Which moment of the song is audible at which moment of performance.now(). Pure logic.
import { median } from './stats'

/** About two seconds of display frames: enough to remove jitter, short enough to follow drift. */
const SAMPLES = 120

/**
 * Maps between song time and performance.now(), which camera frames use too. Both in milliseconds.
 * Song time 0 is the start of the audio, and is negative during the lead-in.
 */
export class SongClock {
  /** performance.now() minus song time, sampled repeatedly. */
  private offsets: number[] = []
  /** The position while standing still, or null while running. */
  private held: number | null
  /** Reports from before this moment belong to the time before a pause. */
  private validFrom = -Infinity

  constructor(startPosition: number) {
    this.held = startPosition
  }

  /** Records that a song time was audible at a performance.now() time. */
  sample(songTime: number, performanceTime: number): void {
    // After a pause the browser can repeat its last report, which would shift the song by the whole pause.
    if (performanceTime < this.validFrom || (this.held !== null && songTime <= this.held)) return
    this.held = null
    this.offsets.push(performanceTime - songTime)
    if (this.offsets.length > SAMPLES) this.offsets.shift()
  }

  /** Stands still at the current position until it is released. */
  hold(now: number): void {
    this.held = this.toSongTime(now)
    this.offsets = []
    this.validFrom = Infinity
  }

  /** Lets the song continue. The clock moves again from the first report made after now. */
  release(now: number): void {
    this.validFrom = now
  }

  toSongTime(performanceTime: number): number {
    return this.held ?? performanceTime - median(this.offsets)!
  }

  /** Null while standing still, because the song time is then not going to be reached. */
  toPerformanceTime(songTime: number): number | null {
    return this.held === null ? songTime + median(this.offsets)! : null
  }
}
