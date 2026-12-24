import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { beatToMs, readChart, type ChartFile } from '../src/chart'
import { BPM, INTRO_MS, MELODY, renderOdeToJoy, SAMPLE_RATE } from '../src/ode-to-joy'

const valid = (): ChartFile => ({
  title: 'Test',
  audio: 'test.mp3',
  offsetMs: 500,
  tempos: [{ beat: 0, bpm: 60 }, { beat: 4, bpm: 120 }],
  difficulties: {
    easy: [
      { beat: 0, fingering: 'index', length: 0 },
      { beat: 3, fingering: 'ring+pinky', length: 2 },
      { beat: 6, fingering: 'pinky', length: 0 },
    ],
  },
})
/** The problems found after changing a valid chart. */
function problems(change: (chart: Record<string, unknown> & { tempos: unknown[]; difficulties: Record<string, unknown[]> }) => void): string[] {
  const chart = structuredClone(valid()) as never
  change(chart)
  return (readChart(chart).errors ?? []).map(({ where, problem }) => `${where}: ${problem}`)
}

describe('readChart', () => {
  it('works out note times through tempo changes', () => {
    const { chart, errors } = readChart(valid())
    expect(errors).toBeNull()
    expect(chart!.difficulties.easy).toEqual([
      { time: 500, fingering: 'index', lengthMs: 0 },
      { time: 3500, fingering: 'ring+pinky', lengthMs: 1500 },
      { time: 5500, fingering: 'pinky', lengthMs: 0 },
    ])
  })

  it('reports every missing field at once', () => {
    expect(readChart({}).errors!.map((e) => e.where)).toEqual(['title', 'audio', 'offsetMs', 'tempos', 'difficulties'])
    expect(problems((c) => { c.difficulties.easy![1] = {} })).toEqual([
      'easy, note 2: beat is missing', 'easy, note 2: length is missing', 'easy, note 2: fingering is missing',
    ])
  })

  it('rejects something that is not a chart', () => {
    for (const data of [null, [], 'chart', 3]) expect(readChart(data).errors).toHaveLength(1)
    expect(problems((c) => { c.title = '' })).toEqual(['title: must be text'])
    expect(problems((c) => { c.offsetMs = '5' })).toEqual(['offsetMs: must be a number'])
  })

  it('rejects unknown fingers and unsupported pairs', () => {
    for (const fingering of ['thumb', 'middle+ring', 'middle+index', 4]) {
      expect(problems((c) => { c.difficulties.easy![0] = { beat: 0, fingering, length: 0 } })[0]).toMatch(/^easy, note 1: .* is not a fingering/)
    }
  })

  it('rejects notes out of order or at the same moment', () => {
    const at = (beat: number) => ({ beat, fingering: 'index', length: 0 })
    expect(problems((c) => { c.difficulties.easy = [at(2), at(1), at(1)] })).toEqual([
      'easy, note 2: beat 1 comes before note 1 at beat 2',
      'easy, note 3: is at the same moment as note 2. Use one double instead',
    ])
  })

  it('rejects negative positions and lengths', () => {
    expect(problems((c) => { c.difficulties.easy![0] = { beat: -1, fingering: 'index', length: -2 } })).toHaveLength(2)
  })

  it('rejects unusable tempos', () => {
    expect(problems((c) => { c.tempos = [] })).toHaveLength(1)
    expect(problems((c) => { c.tempos = [{ beat: 1, bpm: 100 }] })).toEqual(['tempo 1: the first tempo must be at beat 0, not 1'])
    expect(problems((c) => { c.tempos = [{ beat: 0, bpm: 0 }, { beat: 0, bpm: -5 }] })).toHaveLength(3)
  })

  it('rejects unknown or empty difficulties', () => {
    expect(problems((c) => { c.difficulties = {} })).toHaveLength(1)
    expect(problems((c) => { c.difficulties = { expert: [{}], easy: [] } })).toHaveLength(2)
  })
})

describe('beatToMs', () => {
  it('uses each tempo for its own stretch', () => {
    const tempos = [{ beat: 0, bpm: 60 }, { beat: 2, bpm: 120 }, { beat: 4, bpm: 30 }]
    expect([0, 1, 2, 3, 4, 5].map((beat) => beatToMs(beat, tempos))).toEqual([0, 1000, 2000, 2500, 3000, 5000])
  })
})

describe('the demo song', () => {
  const file = JSON.parse(readFileSync('public/songs/ode-to-joy.json', 'utf8')) as ChartFile
  const beats = file.difficulties.easy!.map((note) => note.beat)

  it('has a valid chart that matches its audio', () => {
    expect(readChart(file).errors).toBeNull()
    expect(file.offsetMs).toBe(INTRO_MS)
    expect(file.tempos).toEqual([{ beat: 0, bpm: BPM }])
  })

  it('has a melody that fills its 24 bars', () => {
    const last = MELODY.at(-1)!
    expect(last.beat + last.beats).toBe(96)
  })

  it('sounds for about a minute, without distortion, and ends in silence', () => {
    const samples = renderOdeToJoy()
    const loudest = (from: number, to: number) => samples.slice(from, to).reduce((max, x) => Math.max(max, Math.abs(x)), 0)
    expect(samples.length / SAMPLE_RATE).toBeCloseTo(62)
    expect(loudest(0, samples.length)).toBeCloseTo(0.89)
    expect(loudest(samples.length - 1000, samples.length)).toBe(0)
  })

  it('puts every note on a melody note', () => {
    const melody = new Set(MELODY.map((note) => note.beat))
    expect(beats.filter((beat) => !melody.has(beat))).toEqual([])
  })

  it('starts with a note every two beats, then has at most one per beat', () => {
    const gaps = beats.slice(1).map((beat, i) => ({ beat, gap: beat - beats[i]! }))
    expect(new Set(gaps.filter(({ beat }) => beat <= 32).map(({ gap }) => gap))).toEqual(new Set([2]))
    expect(Math.min(...gaps.map(({ gap }) => gap))).toBe(1)
  })
})
