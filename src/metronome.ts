import { BEAT_MS, BEATS, COUNT_IN_BEATS } from './timing'
import { median } from './stats'

/** Clicks scheduled on the audio clock, plus a mapping from that clock to performance.now(). */
export class Metronome {
  private readonly context = new AudioContext({ latencyHint: 'interactive' })
  private readonly clockOffsets: number[] = []
  private firstBeat = 0

  async start(): Promise<void> {
    await this.context.resume()
    const countIn = this.context.currentTime + 0.5
    for (let i = 0; i < COUNT_IN_BEATS + BEATS; i++) {
      this.click(countIn + (i * BEAT_MS) / 1000, i < COUNT_IN_BEATS ? 1400 : 900)
    }
    this.firstBeat = countIn + (COUNT_IN_BEATS * BEAT_MS) / 1000
    this.sampleClock()
  }

  /** Call regularly: the median of many samples removes jitter from the clock mapping. */
  sampleClock(): void {
    const { contextTime = 0, performanceTime = 0 } = this.context.getOutputTimestamp()
    this.clockOffsets.push(
      contextTime > 0 && performanceTime > 0
        ? performanceTime - contextTime * 1000
        : performance.now() - (this.context.currentTime - this.outputLatency()) * 1000,
    )
  }

  /** When the first scored beat leaves the speakers, on the performance.now() clock. */
  firstBeatTime(): number {
    return this.firstBeat * 1000 + (median(this.clockOffsets) ?? 0)
  }

  outputLatencyMs(): number {
    return this.outputLatency() * 1000
  }

  stop(): void {
    void this.context.close()
  }

  private outputLatency(): number {
    return this.context.outputLatency || this.context.baseLatency || 0
  }

  private click(time: number, frequency: number): void {
    const oscillator = this.context.createOscillator()
    const gain = this.context.createGain()
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.6, time)
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05)
    oscillator.connect(gain).connect(this.context.destination)
    oscillator.start(time)
    oscillator.stop(time + 0.06)
  }
}
