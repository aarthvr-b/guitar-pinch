import { describe, expect, it } from 'vitest'
import { createTargets, recordPress, scoreAccuracy, type Press, type Prompt } from '../src/accuracy'
import { FINGERINGS } from '../src/fingering'
import { assignHands } from '../src/hands'
import { median, percentile, standardDeviation } from '../src/stats'
import { BEAT_MS, BEATS, scoreTiming } from '../src/timing'

describe('accuracy', () => {
  it('prompts every finger ten times per hand', () => {
    const targets = createTargets(['left', 'right'])
    expect(targets).toHaveLength(80)
    expect(targets.filter((t) => t.hand === 'left' && t.fingering === 'ring')).toHaveLength(10)
  })

  it('scores correct, wrong, missed and extra presses', () => {
    const at = (time: number, fingering: Prompt['fingering'], hand: Prompt['hand'] = 'right') => ({ time, fingering, hand })
    const prompts: Prompt[] = [at(0, 'index'), at(1500, 'ring'), at(3000, 'pinky'), at(4500, 'middle')]
    const presses: Press[] = [
      at(-10, 'index'), // before the test
      at(400, 'index'),
      at(700, 'middle'), // extra
      at(1900, 'middle'), // wrong finger
      at(4900, 'middle', 'left'), // wrong hand
      at(6100, 'index'), // after the test
    ]
    const result = scoreAccuracy(prompts, presses)
    expect(result.prompts.map((p) => p.outcome)).toEqual(['correct', 'wrong', 'missed', 'wrong'])
    expect(result.prompts[0]!.reactionMs).toBe(400)
    expect(result.extras).toEqual([at(700, 'middle')])
    expect(result.scores.find((s) => s.fingering === 'middle')).toMatchObject({ prompted: 1, correct: 0, wrong: 1, extra: 1 })
  })
})

describe('double presses in the accuracy test', () => {
  const event = (finger: 'index' | 'middle', time: number, joins: boolean) =>
    ({ type: 'press', hand: 'right', finger, time, joins, ratios: null }) as const

  it('adds the pairs to the prompts', () => {
    expect(createTargets(['right'], FINGERINGS)).toHaveLength(60)
  })

  it('merges both fingers into one press, in either order', () => {
    const presses: Press[] = []
    recordPress(presses, event('middle', 400, false))
    recordPress(presses, event('index', 433, true))
    recordPress(presses, event('index', 900, false))
    expect(presses).toEqual([
      { hand: 'right', fingering: 'index+middle', time: 400 },
      { hand: 'right', fingering: 'index', time: 900 },
    ])
  })

  it('counts half a double, or an unwanted double, as wrong', () => {
    const prompts: Prompt[] = [
      { hand: 'right', fingering: 'index+middle', time: 0 },
      { hand: 'right', fingering: 'index', time: 1500 },
    ]
    const { prompts: results } = scoreAccuracy(prompts, [
      { hand: 'right', fingering: 'index', time: 400 },
      { hand: 'right', fingering: 'index+middle', time: 1900 },
    ])
    expect(results.map((r) => r.outcome)).toEqual(['wrong', 'wrong'])
  })

  it('keeps a row for extra presses of a fingering that was never prompted', () => {
    const at = (time: number, fingering: Prompt['fingering']) => ({ hand: 'right' as const, fingering, time })
    const { scores } = scoreAccuracy([at(0, 'index')], [at(400, 'index'), at(800, 'ring+pinky')])
    expect(scores.map((s) => [s.fingering, s.prompted, s.extra])).toEqual([['index', 1, 0], ['ring+pinky', 0, 1]])
  })
})

describe('timing', () => {
  it('reports median and spread, and separates missed and extra hits', () => {
    const start = 10_000
    const beat = (n: number, offset: number) => start + n * BEAT_MS + offset
    const result = scoreTiming(start, [beat(-1, 0), beat(0, 90), beat(1, 100), beat(1, 200), beat(2, 110), beat(BEATS, 0)])
    expect(result.matchedBeats).toBe(3)
    expect(result.missedBeats).toBe(BEATS - 3)
    expect(result.extraHits).toBe(1)
    expect(result.medianOffsetMs).toBeCloseTo(100)
    expect(result.sdOffsetMs).toBeCloseTo(10)
  })

  it('keeps early hits negative', () => {
    expect(scoreTiming(0, [-40]).medianOffsetMs).toBe(-40)
  })
})

describe('assignHands', () => {
  const hand = (label: string, score: number, x: number) => ({ label, score, landmarks: [{ x, y: 0.5 }] })

  it('maps labels, with optional swap', () => {
    expect(assignHands([hand('Left', 0.9, 0.2)], false)[0]!.hand).toBe('left')
    expect(assignHands([hand('Left', 0.9, 0.2)], true)[0]!.hand).toBe('right')
  })

  it('gives a mislabelled second hand the other side', () => {
    const result = assignHands([hand('Left', 0.6, 0.2), hand('Left', 0.9, 0.8)], false)
    expect(result.map((h) => [h.hand, h.landmarks[0]!.x])).toEqual([['left', 0.8], ['right', 0.2]])
  })

  it('drops a duplicate of the same hand', () => {
    expect(assignHands([hand('Left', 0.6, 0.51), hand('Left', 0.9, 0.5)], false)).toHaveLength(1)
  })
})

describe('stats', () => {
  it('handles normal and empty input', () => {
    expect(median([3, 1, 2, 4])).toBe(2.5)
    expect(percentile(Array.from({ length: 100 }, (_, i) => i + 1), 95)).toBe(95)
    expect(standardDeviation([1, 3])).toBeCloseTo(Math.SQRT2)
    expect([median([]), percentile([], 95), standardDeviation([1])]).toEqual([null, null, null])
  })
})
