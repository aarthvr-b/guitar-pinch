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
  /** When it last came to a standstill. */
  private heldAt = -Infinity
  /** The position it last moved on from. */
  private startedFrom: number
  /** Reports from before this moment belong to the time before a pause. */
  private validFrom = -Infinity

  constructor(startPosition: number) {
    this.held = this.startedFrom = startPosition
  }

  /** Records that a song time was audible at a performance.now() time. */
  sample(songTime: number, performanceTime: number): void {
    // After a pause the browser can repeat its last report, which would shift the song by the whole pause.
    if (performanceTime < this.validFrom || (this.held !== null && songTime <= this.held)) return
    if (this.held !== null) this.startedFrom = this.held
    this.held = null
    this.offsets.push(performanceTime - songTime)
    if (this.offsets.length > SAMPLES) this.offsets.shift()
  }

  /** Stands still at the current position until it is released. */
  hold(now: number): void {
    if (this.held === null) this.heldAt = now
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

  /**
   * The song time at which the player did something, or null if the song was standing still.
   * Camera frames arrive late, so one can be from before a pause, or from during a pause that has ended.
   */
  toInputTime(performanceTime: number): number | null {
    if (this.held !== null && performanceTime > this.heldAt) return null
    const songTime = this.held === null ? this.toSongTime(performanceTime) : this.held - (this.heldAt - performanceTime)
    return songTime > this.startedFrom ? songTime : null
  }

  /** Null while standing still, because the song time is then not going to be reached. */
  toPerformanceTime(songTime: number): number | null {
    return this.held === null ? songTime + median(this.offsets)! : null
  }
}
