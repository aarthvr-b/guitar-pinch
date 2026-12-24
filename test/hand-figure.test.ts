import { describe, expect, it } from 'vitest'
import { placeJoints } from '../src/hand-figure'
import type { Point } from '../src/pinch'

describe('placeJoints', () => {
  it('mirrors, so the hand moves like a reflection', () => {
    expect(placeJoints([{ x: 0, y: 0 }, { x: 0.25, y: 0.5 }], 4 / 3, 400, 300)).toMatchObject([{ x: 400, y: 0 }, { x: 300, y: 150 }])
  })

  it('keeps the proportions of a wide picture, centred in the box', () => {
    const [topRight, bottomLeft] = placeJoints([{ x: 0, y: 0 }, { x: 1, y: 1 }], 16 / 9, 400, 300) as [Point, Point]
    expect((topRight.x - bottomLeft.x) / (bottomLeft.y - topRight.y)).toBeCloseTo(16 / 9)
    expect(topRight.y).toBeCloseTo(300 - bottomLeft.y)
  })
})
