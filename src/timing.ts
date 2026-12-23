// Timing test scoring. Pure logic.
import { median, standardDeviation } from './stats'

export const BPM = 100
export const BEATS = 40
export const COUNT_IN_BEATS = 4
export const BEAT_MS = 60_000 / BPM

export type TimingHit = { time: number; beat: number; offsetMs: number; extra: boolean }
export type TimingResult = {
  hits: TimingHit[]
  matchedBeats: number
  missedBeats: number
  extraHits: number
  medianOffsetMs: number | null
  sdOffsetMs: number | null
}

/**
 * Matches each hit to its nearest beat. The first hit on a beat counts towards the statistics,
 * later ones are extra. Hits nearest to a count-in beat, or after the last beat, are ignored.
 * Positive offsets are late.
 */
export function scoreTiming(firstBeat: number, hitTimes: readonly number[]): TimingResult {
  const seen = new Set<number>()
  const hits: TimingHit[] = []
  for (const time of [...hitTimes].sort((a, b) => a - b)) {
    const beat = Math.round((time - firstBeat) / BEAT_MS)
    if (beat < 0 || beat >= BEATS) continue
    hits.push({ time, beat, offsetMs: time - (firstBeat + beat * BEAT_MS), extra: seen.has(beat) })
    seen.add(beat)
  }
  const offsets = hits.filter((h) => !h.extra).map((h) => h.offsetMs)
  return {
    hits,
    matchedBeats: seen.size,
    missedBeats: BEATS - seen.size,
    extraHits: hits.length - seen.size,
    medianOffsetMs: median(offsets),
    sdOffsetMs: standardDeviation(offsets),
  }
}
