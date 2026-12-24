import { describe, expect, it } from 'vitest'
import { Game, HIT_WINDOW_MS } from '../src/game-rules'
import type { Finger } from '../src/pinch'

const chart = (...notes: [number, Finger][]) => notes.map(([time, fingering]) => ({ time, fingering, lengthMs: 0 }))
/** Index notes one second apart, the first at 1000. */
const steady = (count: number) => chart(...Array.from({ length: count }, (_, i): [number, Finger] => [1000 * (i + 1), 'index']))
const types = (events: { type: string }[]) => events.map((e) => e.type)
const playUpTo = (game: Game, count: number) => {
  for (let i = 1; i <= count; i++) game.press('index', i * 1000)
}

describe('Game', () => {
  it('hits a note up to and including both edges of its window', () => {
    for (const offset of [-HIT_WINDOW_MS, 0, HIT_WINDOW_MS]) {
      const game = new Game(steady(1))
      expect(types(game.press('index', 1000 + offset))).toEqual(['hit'])
      expect(game).toMatchObject({ score: 50, combo: 1, longestCombo: 1, notesHit: 1 })
      expect(game.stateOf(0)).toBe('hit')
    }
  })

  it('does not hit just outside the window', () => {
    const early = new Game(steady(1))
    expect(types(early.press('index', 1000 - HIT_WINDOW_MS - 0.1))).toEqual(['stray'])
    expect(early.stateOf(0)).toBe('waiting')
    // The note can still be hit after that.
    expect(types(early.press('index', 1000))).toEqual(['hit'])

    const late = new Game(steady(1))
    expect(types(late.press('index', 1000 + HIT_WINDOW_MS + 0.1))).toEqual(['miss', 'stray'])
    expect(late.notesHit).toBe(0)
  })

  it('gives a press to the earliest waiting note for its finger', () => {
    const game = new Game(chart([1000, 'index'], [1050, 'index']))
    game.press('index', 1040)
    expect([game.stateOf(0), game.stateOf(1)]).toEqual(['hit', 'waiting'])
    game.press('index', 1060)
    expect(game.stateOf(1)).toBe('hit')
    expect(game.combo).toBe(2)
  })

  it('calls the wrong finger, a second press and a press with no note near stray', () => {
    const game = new Game(steady(3))
    playUpTo(game, 2)
    expect(game.press('middle', 2010)).toEqual([{ type: 'stray', finger: 'middle' }])
    expect(game).toMatchObject({ combo: 0, longestCombo: 2, score: 100 })
    expect(types(game.press('index', 2020))).toEqual(['stray'])
    expect(types(game.press('index', 2500))).toEqual(['stray'])
    expect(types(game.press('index', 3000))).toEqual(['hit'])
    expect(types(game.press('index', 9000))).toEqual(['stray'])
    expect(game.score).toBe(150)
  })

  it('turns skipped notes into misses before hitting a later one', () => {
    const game = new Game([...steady(2), ...chart([2950, 'middle'], [3000, 'ring'])])
    playUpTo(game, 2)
    expect(types(game.press('ring', 2960))).toEqual(['miss', 'hit'])
    expect(game.stateOf(2)).toBe('missed')
    expect(game.combo).toBe(1)
  })

  it('misses a note only once input is complete past its window', () => {
    const game = new Game(steady(2))
    expect(game.completeUntil(1000 + HIT_WINDOW_MS)).toEqual([])
    // A press that arrives late still counts, because it is judged by when it was made.
    expect(types(game.press('index', 1060))).toEqual(['hit'])
    expect(types(game.completeUntil(2000 + HIT_WINDOW_MS + 0.1))).toEqual(['miss'])
    expect(game).toMatchObject({ combo: 0, longestCombo: 1, notesHit: 1 })
    expect(game.completeUntil(9000)).toEqual([])
  })

  it('raises the multiplier with the 10th, 20th and 30th hit in a row, and no further', () => {
    const game = new Game(steady(45))
    const points: number[] = []
    for (let i = 1; i <= 45; i++) {
      const before = game.score
      game.press('index', i * 1000)
      points.push(game.score - before)
    }
    expect([points[8], points[9], points[18], points[19], points[28], points[29], points[44]]).toEqual([50, 100, 100, 150, 150, 200, 200])
    expect(game.longestCombo).toBe(45)
  })

  it('goes back to 1x after a miss or a stray stroke, and keeps the points', () => {
    for (const slip of [(g: Game) => g.completeUntil(12_500), (g: Game) => g.press('pinky', 11_500)]) {
      const game = new Game(steady(13))
      playUpTo(game, 11)
      const { score } = game
      expect(game.multiplier).toBe(2)
      slip(game)
      expect(game).toMatchObject({ multiplier: 1, combo: 0, score, longestCombo: 11 })
      game.press('index', 13_000)
      expect(game.score).toBe(score + 50)
    }
  })

  it('takes the calibration offset off every input time', () => {
    const game = new Game(steady(2), 100)
    expect(types(game.press('index', 1000 + 100 + HIT_WINDOW_MS))).toEqual(['hit'])
    expect(game.completeUntil(2000 + 100 + HIT_WINDOW_MS)).toEqual([])
    expect(types(game.completeUntil(2000 + 101 + HIT_WINDOW_MS))).toEqual(['miss'])
  })
})
