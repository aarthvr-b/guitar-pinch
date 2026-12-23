import { describe, expect, it } from 'vitest'
import { LatestOnly } from '../src/latest-only'

describe('LatestOnly', () => {
  function setUp() {
    const started: number[] = []
    const skipped: number[] = []
    let finish = () => {}
    const queue = new LatestOnly<number>(
      (item) => {
        started.push(item)
        return new Promise((resolve) => { finish = resolve })
      },
      (item) => skipped.push(item),
    )
    return { queue, started, skipped, finish: async () => { finish(); await new Promise((r) => setTimeout(r)) } }
  }

  it('starts at once when idle, and one at a time', async () => {
    const { queue, started, finish } = setUp()
    queue.add(1)
    queue.add(2)
    expect(started).toEqual([1])
    await finish()
    expect(started).toEqual([1, 2])
    await finish()
    queue.add(3)
    expect(started).toEqual([1, 2, 3])
  })

  it('skips everything but the newest waiting item', async () => {
    const { queue, started, skipped, finish } = setUp()
    for (const item of [1, 2, 3, 4]) queue.add(item)
    await finish()
    expect(started).toEqual([1, 4])
    expect(skipped).toEqual([2, 3])
  })
})
