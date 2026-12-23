// Which finger or fingers a pinch uses. Pure logic.
import { DOUBLES, FINGERS, type Finger } from './pinch'

type Pair<D> = D extends readonly [infer A extends Finger, infer B extends Finger] ? `${A}+${B}` : never
/** A finger, or a supported pair such as "index+middle". */
export type Fingering = Finger | Pair<(typeof DOUBLES)[number]>

export const DOUBLE_FINGERINGS = DOUBLES.map(([a, b]) => `${a}+${b}` as Pair<(typeof DOUBLES)[number]>)
export const FINGERINGS: readonly Fingering[] = [...FINGERS, ...DOUBLE_FINGERINGS]
export const fingersOf = (fingering: Fingering) => fingering.split('+') as Finger[]
export const isDouble = (fingering: Fingering) => fingering.includes('+')
