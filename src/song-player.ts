import { readChart, type Chart, type ChartError } from './chart'
import { renderOdeToJoy, SAMPLE_RATE } from './ode-to-joy'
import { SongClock } from './song-clock'

/** Silence before the audio starts, so that no note arrives before the player is ready. */
export const LEAD_IN_MS = 1000

export type Song = { chart: Chart; audio: AudioBuffer }

/** A song that cannot be played, with one line for each thing that is wrong. */
export class SongError extends Error {
  constructor(message: string, readonly details: readonly ChartError[] = []) {
    super(message)
  }
}

const GENERATED: Record<string, () => Float32Array<ArrayBuffer>> = { 'generated:ode-to-joy': renderOdeToJoy }

export async function loadSong(url: string): Promise<Song> {
  const response = await fetch(url).catch(() => null)
  if (!response?.ok) throw new SongError('The song could not be loaded.')
  let data: unknown
  try {
    data = await response.json()
  } catch {
    throw new SongError('The song cannot be played because its chart is not valid JSON.')
  }
  const { chart, errors } = readChart(data)
  if (!chart) throw new SongError('The song cannot be played because its chart has mistakes.', errors)
  const render = GENERATED[chart.audio]
  if (!render) throw new SongError('The song cannot be played because its chart has mistakes.', [{ where: 'audio', problem: `there is no "${chart.audio}"` }])
  const samples = render()
  const audio = new AudioBuffer({ length: samples.length, numberOfChannels: 1, sampleRate: SAMPLE_RATE })
  audio.copyToChannel(samples, 0)
  return { chart, audio }
}

/** Plays a song once. Create it in response to a click, or the browser keeps it silent. */
export class SongPlayer {
  readonly durationMs: number
  private readonly context = new AudioContext({ latencyHint: 'interactive' })
  private readonly clock = new SongClock(-LEAD_IN_MS)
  /** When the audio starts, on the audio context's own clock, in seconds. Null until it is scheduled. */
  private startsAt: number | null = null
  private paused = false
  /** Counts pauses and resumes, so that a resume can tell it has been overtaken. */
  private turns = 0
  /** The audio clock at the last display frame, in seconds. */
  private lastTime = 0

  constructor(private readonly audio: AudioBuffer) {
    this.durationMs = audio.duration * 1000
  }

  async start(): Promise<void> {
    await this.context.resume()
    const source = this.context.createBufferSource()
    source.buffer = this.audio
    source.connect(this.context.destination)
    this.lastTime = this.context.currentTime
    this.startsAt = this.lastTime + LEAD_IN_MS / 1000
    source.start(this.startsAt)
  }

  async pause(): Promise<void> {
    this.turns++
    this.paused = true
    this.clock.hold(performance.now())
    // Stops the audio clock itself, so the song continues exactly where it was.
    await this.context.suspend()
  }

  async resume(): Promise<void> {
    const turn = ++this.turns
    await this.context.resume()
    if (turn !== this.turns) return
    this.lastTime = this.context.currentTime
    this.clock.release(performance.now())
    this.paused = false
  }

  stop(): void {
    void this.context.close()
  }

  /** Call on every display frame: many samples remove the jitter of a single one. */
  sampleClock(): void {
    if (this.startsAt === null || this.paused || this.context.state !== 'running') return
    // The audio clock stands still while the device wakes up, up to half a second. Nothing is audible then.
    const { currentTime } = this.context
    if (currentTime === this.lastTime) return
    this.lastTime = currentTime
    const { contextTime = 0, performanceTime = 0 } = this.context.getOutputTimestamp()
    if (contextTime > 0 && performanceTime > 0) {
      this.clock.sample((contextTime - this.startsAt) * 1000, performanceTime)
    } else {
      const latency = this.context.outputLatency || this.context.baseLatency || 0
      this.clock.sample((currentTime - latency - this.startsAt) * 1000, performance.now())
    }
  }

  /** The song time that was or will be audible at a performance.now() time, such as a camera frame's. */
  toSongTime(performanceTime: number): number {
    return this.clock.toSongTime(performanceTime)
  }

  /** The song time at which the player did something, or null if the song was not playing then. */
  toInputTime(performanceTime: number): number | null {
    return this.clock.toInputTime(performanceTime)
  }
}
