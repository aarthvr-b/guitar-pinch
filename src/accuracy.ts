// Accuracy test: prompt order and scoring. Pure logic.
import { DOUBLE_FINGERINGS, FINGERINGS, fingersOf, type Fingering } from './fingering'
import { FINGERS, HANDS, type Hand, type PinchEvent } from './pinch'

export const PROMPT_INTERVAL_MS = 1500
export const PROMPTS_PER_FINGERING = 10

export type Target = { hand: Hand; fingering: Fingering }
export type Prompt = Target & { time: number }
export type Press = Target & { time: number }

export type PromptResult = Prompt & {
  outcome: 'correct' | 'wrong' | 'missed'
  detected: Target | null
  reactionMs: number | null
}
export type FingeringScore = Target & {
  prompted: number
  correct: number
  wrong: number
  missed: number
  /** Surplus presses reported for this fingering, whatever was prompted. */
  extra: number
}
export type AccuracyResult = { prompts: PromptResult[]; extras: Press[]; scores: FingeringScore[] }

/** Adds a press event to the list, merging the second finger of a double into the first. */
export function recordPress(presses: Press[], { hand, finger, joins, time }: PinchEvent): void {
  const first = joins ? presses.findLast((p) => p.hand === hand) : undefined
  if (!first) {
    presses.push({ hand, fingering: finger, time })
    return
  }
  first.fingering = DOUBLE_FINGERINGS.find((f) => fingersOf(f).includes(finger)) ?? first.fingering
}

export function createTargets(
  hands: readonly Hand[],
  fingerings: readonly Fingering[] = FINGERS,
  random: () => number = Math.random,
): Target[] {
  const targets = hands.flatMap((hand) =>
    fingerings.flatMap((fingering) => Array.from({ length: PROMPTS_PER_FINGERING }, () => ({ hand, fingering }))),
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
      detected: { hand: answer.hand, fingering: answer.fingering },
      reactionMs: answer.time - prompt.time,
    }
  })

  // Fingerings that were never prompted still get a row if they produced extra presses.
  const scores = HANDS.flatMap((hand) =>
    FINGERINGS.map((fingering): FingeringScore => {
      const own = results.filter((r) => sameTarget(r, { hand, fingering }))
      const count = (outcome: PromptResult['outcome']) => own.filter((r) => r.outcome === outcome).length
      return {
        hand,
        fingering,
        prompted: own.length,
        correct: count('correct'),
        wrong: count('wrong'),
        missed: count('missed'),
        extra: extras.filter((e) => sameTarget(e, { hand, fingering })).length,
      }
    }),
  ).filter((s) => s.prompted > 0 || s.extra > 0)
  return { prompts: results, extras, scores }
}

export function sameTarget(a: Target, b: Target): boolean {
  return a.hand === b.hand && a.fingering === b.fingering
}
