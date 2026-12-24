import { describe, expect, it } from 'vitest'
import { LEAD_TIME, notePosition } from '../src/note-position'

describe('notePosition', () => {
  it('appears one lead time early and is on the hit line on time', () => {
    for (const seconds of [LEAD_TIME.min, LEAD_TIME.default, LEAD_TIME.max]) {
      const leadMs = seconds * 1000
      expect(notePosition(5000, 5000 - leadMs, leadMs)).toBe(0)
      expect(notePosition(5000, 5000 - leadMs / 2, leadMs)).toBe(0.5)
      expect(notePosition(5000, 5000, leadMs)).toBe(1)
    }
  })

  it('is not visible yet before that, and keeps falling at the same speed past the line', () => {
    expect(notePosition(5000, 3000, 1500)).toBeLessThan(0)
    expect(notePosition(5000, 5150, 1500)).toBeCloseTo(1.1)
  })

  it('works during the lead-in, when song time is negative', () => {
    expect(notePosition(0, -750, 1500)).toBe(0.5)
  })
})
