// Pass and fail limits from test-brief.md. Starting targets, not industry standards.
import type { Finger } from './pinch'

export type Verdict = 'pass' | 'borderline' | 'fail'

const atMost = (value: number, pass: number, borderline: number): Verdict =>
  value <= pass ? 'pass' : value <= borderline ? 'borderline' : 'fail'

export const modelTimeVerdict = (p95Ms: number) => atMost(p95Ms, 20, 33)
export const extraSpreadVerdict = (ms: number) => atMost(ms, 15, 30)
export function fingerVerdict(finger: Finger, percent: number): Verdict {
  const [pass, borderline] = finger === 'index' || finger === 'middle' ? [95, 90] : [90, 80]
  return percent >= pass ? 'pass' : percent >= borderline ? 'borderline' : 'fail'
}
