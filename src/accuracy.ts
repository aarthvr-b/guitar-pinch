// Accuracy test: prompt order and scoring. Pure logic.
import { DOUBLES, FINGERS, HANDS, type Finger, type Hand, type PinchEvent } from './pinch'

export const PROMPT_INTERVAL_MS = 1500
export const PROMPTS_PER_NOTE = 10

/** What one pinch plays: a single finger, or a pair such as "index+middle". */
export type Note = Finger | `${Finger}+${Finger}`
export const DOUBLE_NOTES: readonly Note[] = DOUBLES.map(([a, b]) => `${a}+${b}` as const)
export const NOTES: readonly Note[] = [...FINGERS, ...DOUBLE_NOTES]
export const fingersOf = (note: Note) => note.split('+') as Finger[]
export const isDouble = (note: Note) => note.includes('+')

export type Target = { hand: Hand; note: Note }
export type Prompt = Target & { time: number }
export type Press = Target & { time: number }

export type PromptResult = Prompt & {
  outcome: 'correct' | 'wrong' | 'missed'
  detected: Target | null
  reactionMs: number | null
}
export type NoteScore = Target & {
  prompted: number
  correct: number
  wrong: number
  missed: number
  /** Surplus presses reported for this note, whatever was prompted. */
  extra: number
}
export type AccuracyResult = { prompts: PromptResult[]; extras: Press[]; scores: NoteScore[] }

/** Adds a press event to the list, merging the second finger of a double into the first. */
export function recordPress(presses: Press[], { hand, finger, joins, time }: PinchEvent): void {
  const first = joins ? presses.findLast((p) => p.hand === hand) : undefined
  if (!first) {
    presses.push({ hand, note: finger, time })
    return
  }
  first.note = DOUBLE_NOTES.find((n) => fingersOf(n).includes(finger)) ?? first.note
}

export function createTargets(
  hands: readonly Hand[],
  notes: readonly Note[] = FINGERS,
  random: () => number = Math.random,
): Target[] {
  const targets = hands.flatMap((hand) =>
    notes.flatMap((note) => Array.from({ length: PROMPTS_PER_NOTE }, () => ({ hand, note }))),
  )
  for (let i = targets.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[targets[i], targets[j]] = [targets[j]!, targets[i]!]
  }
  return targets
}

/** The first press after a prompt answers it. Any later press before the next prompt is extra. */
export function scoreAccuracy(prompts: readonly Prompt[], presses: readonly Press[]): AccuracyResult {
  const ordered = [...presses].sort((a, b) => a.time - b.time)
  const extras: Press[] = []
  const results = prompts.map((prompt, i): PromptResult => {
    const end = prompts[i + 1]?.time ?? prompt.time + PROMPT_INTERVAL_MS
    const [answer, ...surplus] = ordered.filter((p) => p.time >= prompt.time && p.time < end)
    extras.push(...surplus)
    if (!answer) return { ...prompt, outcome: 'missed', detected: null, reactionMs: null }
    return {
      ...prompt,
      outcome: sameTarget(answer, prompt) ? 'correct' : 'wrong',
      detected: { hand: answer.hand, note: answer.note },
      reactionMs: answer.time - prompt.time,
    }
  })

  // Notes that were never prompted still get a row if they produced extra presses.
  const scores = HANDS.flatMap((hand) =>
    NOTES.map((note): NoteScore => {
      const own = results.filter((r) => sameTarget(r, { hand, note }))
      const count = (outcome: PromptResult['outcome']) => own.filter((r) => r.outcome === outcome).length
      return {
        hand,
        note,
        prompted: own.length,
        correct: count('correct'),
        wrong: count('wrong'),
        missed: count('missed'),
        extra: extras.filter((e) => sameTarget(e, { hand, note })).length,
      }
    }),
  ).filter((s) => s.prompted > 0 || s.extra > 0)
  return { prompts: results, extras, scores }
}

export function sameTarget(a: Target, b: Target): boolean {
  return a.hand === b.hand && a.note === b.note
}
