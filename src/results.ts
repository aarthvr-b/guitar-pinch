import { sameTarget, type AccuracyResult } from './accuracy'
import { FINGERINGS, isDouble, type Fingering } from './fingering'
import type { PerformanceSummary } from './metrics'
import type { Finger, Hand, PinchConfig } from './pinch'
import { extraSpreadVerdict, fingerVerdict, modelTimeVerdict, type Verdict } from './targets'
import { BEATS, type TimingResult } from './timing'

export type HandChoice = Hand | 'both'
export type PromptChoice = 'singles' | 'mixed'
/** [frame time, hand, index, middle, ring, pinky] */
export type RatioSample = [number, Hand, number, number, number, number]

type RunBase = {
  startedAt: string
  hands: HandChoice
  detection: PinchConfig & { swapHands: boolean }
  camera: { label: string; settings: MediaTrackSettings } | null
  delegate: 'GPU' | 'CPU' | null
  performance: PerformanceSummary
  /** How often a visible hand disappeared during the run. */
  handLosses: number
  ratioTrace: RatioSample[]
}
export type Run = RunBase &
  (
    | { test: 'accuracy'; prompts: PromptChoice; result: AccuracyResult }
    | { test: 'timing'; input: 'pinch' | 'space'; audioOutputLatencyMs: number; result: TimingResult }
  )

export const formatMs = (value: number | null, digits = 0) => (value === null ? '-' : `${value.toFixed(digits)} ms`)
export const capitalize = (text: string) => text[0]!.toUpperCase() + text.slice(1)

export const fingeringLabel = (fingering: Fingering) => fingering.replace('+', ' + ')
const handsLabel = (hands: HandChoice) => (hands === 'both' ? 'both hands' : `${hands} hand`)

export function runTitle(run: Run): string {
  if (run.test === 'accuracy') return `Accuracy${run.prompts === 'mixed' ? ' with doubles' : ''}, ${handsLabel(run.hands)}`
  return run.input === 'space' ? 'Timing, space bar' : `Timing, ${handsLabel(run.hands)}`
}

export function runHeadline(run: Run): string {
  if (run.test === 'timing') {
    return `median ${formatMs(run.result.medianOffsetMs)}, SD ${formatMs(run.result.sdOffsetMs, 1)}`
  }
  const correct = run.result.prompts.filter((p) => p.outcome === 'correct').length
  return `${correct} of ${run.result.prompts.length} correct`
}

/** Latest pinch SD minus latest space bar SD: the spread the camera path adds. */
export function extraSpread(run: Run, runs: readonly Run[]): number | null {
  if (run.test !== 'timing' || run.input !== 'pinch') return null
  const baseline = runs.findLast((r) => r.test === 'timing' && r.input === 'space')
  if (baseline?.test !== 'timing' || baseline.result.sdOffsetMs === null || run.result.sdOffsetMs === null) return null
  return run.result.sdOffsetMs - baseline.result.sdOffsetMs
}

export function renderRun(run: Run, runs: readonly Run[]): HTMLElement {
  const card = el('div', { className: 'card' }, el('h3', {}, runTitle(run)))
  if (run.test === 'accuracy') {
    card.append(scoreTable(run.result), confusionTable(run.result))
  } else {
    const { result } = run
    card.append(
      table(null, ['Measure', 'Result'], [
        ['Median offset (positive is late)', formatMs(result.medianOffsetMs, 1)],
        ['Standard deviation', formatMs(result.sdOffsetMs, 1)],
        ['Beats matched', `${result.matchedBeats} of ${BEATS}`],
        ['Extra hits', String(result.extraHits)],
      ]),
    )
    if (run.input === 'pinch') {
      const extra = extraSpread(run, runs)
      card.append(
        extra === null
          ? el('p', {}, 'Run the timing test with the space bar to see how much spread the camera adds.')
          : el('p', {}, `Extra spread versus space bar: ${formatMs(extra, 1)} `, badge(extraSpreadVerdict(extra))),
      )
    }
  }
  const p95 = run.performance.modelMs.p95
  if (p95 !== null) card.append(el('p', {}, `Model time p95: ${formatMs(p95, 1)} `, badge(modelTimeVerdict(p95))))
  return card
}

function scoreTable({ scores }: AccuracyResult): HTMLElement {
  return table('Score per prompted pinch', ['Pinch', 'Correct', 'Wrong', 'Missed', 'Extra', 'Correct %', 'Target'],
    scores.map((s) => {
      const percent = s.prompted > 0 ? (100 * s.correct) / s.prompted : null
      return [
        `${capitalize(s.hand)} ${fingeringLabel(s.fingering)}`, String(s.correct), String(s.wrong), String(s.missed), String(s.extra),
        percent === null ? '-' : `${percent.toFixed(0)}%`,
        // The brief sets no target for double presses.
        percent === null || isDouble(s.fingering) ? '-' : badge(fingerVerdict(s.fingering as Finger, percent)),
      ]
    }),
  )
}

function confusionTable({ prompts, scores }: AccuracyResult): HTMLElement {
  const prompted = scores.filter((s) => s.prompted > 0)
  const hands = [...new Set(prompted.map((s) => s.hand))]
  const bothHands = hands.length > 1
  const columns = hands.flatMap((hand) => FINGERINGS.map((fingering) => ({ hand, fingering })))
  const heading = (hand: Hand, fingering: Fingering) =>
    bothHands ? `${hand[0]!.toUpperCase()} ${fingeringLabel(fingering)}` : capitalize(fingeringLabel(fingering))
  const rows = prompted.map((row) => {
    const own = prompts.filter((p) => sameTarget(p, row))
    const cells = columns.map((column) => {
      const count = own.filter((p) => p.detected && sameTarget(p.detected, column)).length
      return el('td', { className: count === 0 ? 'zero' : sameTarget(row, column) ? 'match' : '' }, String(count))
    })
    const other = own.filter((p) => p.detected && !hands.includes(p.detected.hand)).length
    const none = own.filter((p) => !p.detected).length
    return [`${capitalize(row.hand)} ${fingeringLabel(row.fingering)}`, ...cells, ...(bothHands ? [] : [String(other)]), String(none)]
  })
  return table('Prompted pinch (rows) versus detected pinch (columns)',
    ['Prompted', ...columns.map((c) => heading(c.hand, c.fingering)), ...(bothHands ? [] : ['Other hand']), 'None'], rows)
}

function badge(verdict: Verdict): HTMLElement {
  return el('span', { className: verdict }, capitalize(verdict))
}

function table(caption: string | null, head: string[], rows: (string | HTMLElement)[][]): HTMLElement {
  const cell = (content: string | HTMLElement, i: number) =>
    content instanceof HTMLTableCellElement ? content : el(i === 0 ? 'th' : 'td', {}, content)
  return el('table', {},
    ...(caption ? [el('caption', {}, caption)] : []),
    el('thead', {}, el('tr', {}, ...head.map((h) => el('th', {}, h)))),
    el('tbody', {}, ...rows.map((row) => el('tr', {}, ...row.map(cell)))),
  )
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (string | Node)[]
): HTMLElementTagNameMap[K] {
  const element = Object.assign(document.createElement(tag), props)
  element.append(...children)
  return element
}
