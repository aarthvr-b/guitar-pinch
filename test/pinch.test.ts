import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, FINGERS, JOIN_WINDOW_MS, PinchDetector, pinchRatios, type Finger, type Hand, type Point } from '../src/pinch'

const TIPS: Record<Finger, number> = { index: 8, middle: 12, ring: 16, pinky: 20 }

/** Landmarks for a hand of size 0.2 whose fingertips sit at the given ratios (default: open). */
function landmarks(ratios: Partial<Record<Finger, number>> = {}, aspect = 1): Point[] {
  const points: Point[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }))
  points[9] = { x: 0.5, y: 0.3 } // wrist to middle knuckle: 0.2
  points[4] = { x: 0.3, y: 0.5 }
  for (const finger of FINGERS) {
    points[TIPS[finger]] = { x: 0.3 + ((ratios[finger] ?? 1) * 0.2) / aspect, y: 0.5 }
  }
  return points
}

function play(frames: (Partial<Record<Finger, number>> | null)[], detector = new PinchDetector(), hand: Hand = 'right') {
  return frames.flatMap((ratios, i) =>
    detector
      .update(ratios ? [{ hand, landmarks: landmarks(ratios) }] : [], 1, i)
      .map((e) => `${e.type} ${e.hand} ${e.finger} @${e.time}`),
  )
}

describe('pinchRatios', () => {
  it('corrects for the aspect ratio', () => {
    expect(pinchRatios(landmarks({ index: 0.4 }, 4 / 3), 4 / 3)!.index).toBeCloseTo(0.4)
  })

  it('uses the larger of palm width and palm length as hand size', () => {
    const points = landmarks({ index: 0.4 })
    points[5] = { x: 0.1, y: 0.5 }
    points[17] = { x: 0.5, y: 0.5 } // palm width 0.4, twice the palm length
    expect(pinchRatios(points, 1)!.index).toBeCloseTo(0.2)
  })

  it('rejects unusable landmarks', () => {
    expect(pinchRatios([], 1)).toBeNull()
    expect(pinchRatios(Array.from({ length: 21 }, () => ({ x: 0, y: 0 })), 1)).toBeNull()
  })
})

describe('PinchDetector', () => {
  it.each(FINGERS)('presses and releases %s', (finger) => {
    expect(play([{}, { [finger]: 0.1 }, {}])).toEqual([`press right ${finger} @1`, `release right ${finger} @2`])
  })

  it('fires once while a pinch is held', () => {
    expect(play([{ index: 0.1 }, { index: 0.05 }, { index: 0.2 }, { index: 0.1 }])).toEqual(['press right index @0'])
  })

  it('ignores flicker between the two thresholds', () => {
    expect(play([{ index: 0.3 }, { index: 0.24 }, { index: 0.27 }, { index: 0.24 }, { index: 0.34 }, { index: 0.24 }, { index: 0.36 }]))
      .toEqual(['press right index @1', 'release right index @6'])
  })

  it('chooses the smallest ratio when several fingers qualify', () => {
    expect(play([{ middle: 0.2, ring: 0.1 }])).toEqual(['press right ring @0'])
  })

  it('does not let a closer neighbour steal a held pinch', () => {
    expect(play([{ middle: 0.1, ring: 0.2 }, { middle: 0.15, ring: 0.1 }])).toEqual(['press right middle @0'])
  })

  it('presses the next finger on the frame the previous one opens', () => {
    expect(play([{ index: 0.1 }, { index: 0.4, middle: 0.1 }])).toEqual([
      'press right index @0',
      'release right index @1',
      'press right middle @1',
    ])
  })

  it('releases when the hand is lost, and can press again', () => {
    const detector = new PinchDetector()
    expect(play([{ ring: 0.1 }, null, null, { ring: 0.1 }], detector)).toEqual([
      'press right ring @0',
      'release right ring @1',
      'press right ring @3',
    ])
    detector.update([], 1, 4)
    expect(detector.active('right')).toEqual([])
    expect(detector.ratios('right')).toBeNull()
  })

  it('tracks both hands independently', () => {
    const detector = new PinchDetector()
    const events = detector.update(
      [
        { hand: 'right', landmarks: landmarks({ index: 0.1 }) },
        { hand: 'left', landmarks: landmarks({ pinky: 0.1 }) },
      ],
      1,
      0,
    )
    expect(events.map((e) => `${e.hand} ${e.finger}`)).toEqual(['left pinky', 'right index'])
  })

  it('delays the press when smoothing is on', () => {
    const smoothed = new PinchDetector({ ...DEFAULT_CONFIG, smoothing: true })
    const frames = [{ index: 0.5 }, { index: 0.5 }, { index: 0.1 }, { index: 0.1 }, { index: 0.1 }]
    expect(play(frames)).toEqual(['press right index @2'])
    expect(play(frames, smoothed)).toEqual(['press right index @3'])
  })
})

describe('double presses', () => {
  it.each([['index', 'middle'], ['ring', 'pinky']] as const)('presses %s and %s together', (a, b) => {
    expect(play([{ [a]: 0.1, [b]: 0.15 }, { [a]: 0.1, [b]: 0.1 }, {}])).toEqual([
      `press right ${a} @0`, `press right ${b} @0`, `release right ${a} @2`, `release right ${b} @2`,
    ])
  })

  it('fires the first finger at once and marks the one that joins', () => {
    const detector = new PinchDetector()
    const at = (time: number, ratios: Partial<Record<Finger, number>>) =>
      detector.update([{ hand: 'left', landmarks: landmarks(ratios) }], 1, time).map((e) => [e.finger, e.joins])
    expect(at(0, { pinky: 0.1, ring: 0.4 })).toEqual([['pinky', false]])
    expect(at(33, { pinky: 0.1, ring: 0.2 })).toEqual([['ring', true]])
    expect(detector.active('left')).toEqual(['pinky', 'ring'])
  })

  it('does not let a finger join a pinch that is already being held', () => {
    const detector = new PinchDetector()
    const at = (time: number, ratios: Partial<Record<Finger, number>>) =>
      detector.update([{ hand: 'left', landmarks: landmarks(ratios) }], 1, time)
    at(0, { index: 0.1 })
    expect(at(JOIN_WINDOW_MS + 1, { index: 0.1, middle: 0.1 })).toEqual([])
  })

  it('releases each finger separately, without letting it rejoin', () => {
    expect(play([{ index: 0.1, middle: 0.1 }, { index: 0.4, middle: 0.1 }, { index: 0.1, middle: 0.1 }, {}])).toEqual([
      'press right index @0', 'press right middle @0', 'release right index @1', 'release right middle @3',
    ])
  })

  it('has its own threshold, and can be turned off', () => {
    const near = [{ index: 0.1, middle: 0.2 }]
    expect(play(near, new PinchDetector({ ...DEFAULT_CONFIG, second: 0.15 }))).toEqual(['press right index @0'])
    expect(play(near, new PinchDetector({ ...DEFAULT_CONFIG, doubles: false }))).toEqual(['press right index @0'])
  })

  it('releases both fingers when the hand is lost', () => {
    expect(play([{ ring: 0.1, pinky: 0.1 }, null])).toHaveLength(4)
  })
})
