// The chart format: which notes a song has, and when. Pure logic.
import { FINGERINGS, type Fingering } from './fingering'

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const
export type Difficulty = (typeof DIFFICULTIES)[number]

/** A chart as written in its JSON file. Positions and lengths are in beats. */
export type ChartFile = {
  title: string
  /** Where the sound comes from. "generated:<name>" is made in code. */
  audio: string
  /** Milliseconds from the start of the audio to beat 0. */
  offsetMs: number
  /** Beats per minute from the given beat on. The first entry is at beat 0. */
  tempos: { beat: number; bpm: number }[]
  difficulties: Partial<Record<Difficulty, { beat: number; fingering: Fingering; length: number }[]>>
}

/** A note with its times worked out, in milliseconds from the start of the audio. */
export type ChartNote = { time: number; fingering: Fingering; lengthMs: number }
export type Chart = {
  title: string
  audio: string
  difficulties: Partial<Record<Difficulty, readonly ChartNote[]>>
}

export type ChartError = { where: string; problem: string }
export type ChartResult = { chart: Chart; errors: null } | { chart: null; errors: ChartError[] }

type Tempo = { beat: number; bpm: number }
type Fields = Record<string, unknown>

/** Checks everything before giving up, so one look shows all that needs fixing. */
export function readChart(data: unknown): ChartResult {
  const errors: ChartError[] = []
  const report = (where: string, problem: string) => void errors.push({ where, problem })
  if (!isObject(data)) return { chart: null, errors: [{ where: 'chart', problem: 'is not a JSON object' }] }

  const text = (key: string) => {
    const value = data[key]
    if (typeof value !== 'string' || value.trim() === '') report(key, value === undefined ? 'is missing' : 'must be text')
  }
  text('title')
  text('audio')
  number(data, 'offsetMs', 'offsetMs', report)

  const tempos = readTempos(data.tempos, report)
  const notes = readDifficulties(data.difficulties, report)
  if (errors.length > 0) return { chart: null, errors }

  const { title, audio, offsetMs } = data as ChartFile
  const timeOf = (beat: number) => offsetMs + beatToMs(beat, tempos)
  const difficulties: Chart['difficulties'] = {}
  for (const [name, list] of notes) {
    difficulties[name] = list.map(({ beat, fingering, length }) => {
      const time = timeOf(beat)
      return { time, fingering, lengthMs: timeOf(beat + length) - time }
    })
  }
  return { chart: { title, audio, difficulties }, errors: null }
}

/** Milliseconds from beat 0. The tempos must be in order and start at beat 0. */
export function beatToMs(beat: number, tempos: readonly Tempo[]): number {
  return tempos.reduce((ms, tempo, i) => {
    const end = Math.min(beat, tempos[i + 1]?.beat ?? Infinity)
    return end > tempo.beat ? ms + ((end - tempo.beat) * 60_000) / tempo.bpm : ms
  }, 0)
}

type Report = (where: string, problem: string) => void

function readTempos(value: unknown, report: Report): Tempo[] {
  if (!Array.isArray(value) || value.length === 0) {
    report('tempos', value === undefined ? 'is missing' : 'must be a list with at least one tempo')
    return []
  }
  let previous: number | null = null
  value.forEach((tempo: unknown, i) => {
    const where = `tempo ${i + 1}`
    if (!isObject(tempo)) return report(where, 'must have a beat and a bpm')
    const beat = number(tempo, 'beat', where, report)
    const bpm = number(tempo, 'bpm', where, report)
    if (bpm !== null && bpm <= 0) report(where, `bpm must be above 0, not ${bpm}`)
    if (beat === null) return
    if (i === 0 && beat !== 0) report(where, `the first tempo must be at beat 0, not ${beat}`)
    if (previous !== null && beat <= previous) report(where, `beat ${beat} must come after beat ${previous}`)
    previous = beat
  })
  return value as Tempo[]
}

type FileNotes = NonNullable<ChartFile['difficulties'][Difficulty]>

function readDifficulties(value: unknown, report: Report): [Difficulty, FileNotes][] {
  if (!isObject(value) || Object.keys(value).length === 0) {
    report('difficulties', value === undefined ? 'is missing' : `must have at least one of ${DIFFICULTIES.join(', ')}`)
    return []
  }
  for (const [name, notes] of Object.entries(value)) {
    if (!(DIFFICULTIES as readonly string[]).includes(name)) report(name, `is not a difficulty. Use ${DIFFICULTIES.join(', ')}`)
    else if (!Array.isArray(notes) || notes.length === 0) report(name, 'must be a list with at least one note')
    else readNotes(name, notes, report)
  }
  return Object.entries(value) as [Difficulty, FileNotes][]
}

function readNotes(difficulty: string, notes: readonly unknown[], report: Report): void {
  let previous: { beat: number; index: number } | null = null
  notes.forEach((note, index) => {
    const where = `${difficulty}, note ${index + 1}`
    if (!isObject(note)) return report(where, 'must have a beat, a fingering and a length')
    const beat = number(note, 'beat', where, report)
    const length = number(note, 'length', where, report)
    if (beat !== null && beat < 0) report(where, `beat must not be negative, but is ${beat}`)
    if (length !== null && length < 0) report(where, `length must not be negative, but is ${length}`)
    if (note.fingering === undefined) report(where, 'fingering is missing')
    else if (!(FINGERINGS as readonly unknown[]).includes(note.fingering)) {
      report(where, `${JSON.stringify(note.fingering)} is not a fingering. Use ${FINGERINGS.join(', ')}`)
    }
    if (beat === null) return
    if (previous && beat === previous.beat) report(where, `is at the same moment as note ${previous.index + 1}. Use one double instead`)
    else if (previous && beat < previous.beat) report(where, `beat ${beat} comes before note ${previous.index + 1} at beat ${previous.beat}`)
    previous = { beat, index }
  })
}

/** Reports a missing or unusable number and returns null for it. */
function number(fields: Fields, key: string, where: string, report: Report): number | null {
  const value = fields[key]
  if (typeof value === 'number' && Number.isFinite(value)) return value
  const subject = where === key ? '' : `${key} `
  report(where, `${subject}${value === undefined ? 'is missing' : 'must be a number'}`)
  return null
}

const isObject = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value)
