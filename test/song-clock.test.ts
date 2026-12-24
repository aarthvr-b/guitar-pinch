import { describe, expect, it } from 'vitest'
import { SongClock } from '../src/song-clock'

describe('SongClock', () => {
  it('stands at the start position until the song is heard', () => {
    const clock = new SongClock(-1000)
    expect(clock.toSongTime(5000)).toBe(-1000)
    expect(clock.toPerformanceTime(0)).toBeNull()
  })

  it('converts both ways, unmoved by a single odd sample', () => {
    const clock = new SongClock(-1000)
    for (let t = -990; t < 0; t += 16) clock.sample(t, 10_000 + t)
    clock.sample(1, 10_050)
    expect(clock.toSongTime(12_000)).toBe(2000)
    expect(clock.toPerformanceTime(2000)).toBe(12_000)
  })

  it('stands still while paused, then continues from there', () => {
    const clock = new SongClock(0)
    clock.sample(100, 1100)
    clock.hold(1500)
    expect(clock.toSongTime(9000)).toBe(500)
    clock.release(9000)
    // Stale reports: one from before the pause, one from just before the sound really stopped.
    clock.sample(490, 1490)
    clock.sample(505, 1505)
    expect(clock.toSongTime(9000)).toBe(500)
    clock.sample(510, 9010)
    expect(clock.toSongTime(9100)).toBe(600)
  })

  it('tells what the player did while the song played from what they did while it stood still', () => {
    const clock = new SongClock(-1000)
    expect(clock.toInputTime(5000)).toBeNull()
    clock.sample(100, 1100)
    expect(clock.toInputTime(1500)).toBe(500)
    clock.hold(2000)
    // Made just before the pause, and reported during it.
    expect(clock.toInputTime(1990)).toBe(990)
    expect(clock.toInputTime(2010)).toBeNull()
    clock.release(9000)
    // Pausing again before the sound is back changes nothing.
    clock.hold(9100)
    expect(clock.toInputTime(9050)).toBeNull()
    clock.release(9200)
    clock.sample(1010, 9510)
    expect(clock.toInputTime(9400)).toBeNull()
    expect(clock.toInputTime(9600)).toBe(1100)
  })

  it('follows slow drift between the two clocks', () => {
    const clock = new SongClock(0)
    for (let t = 1; t < 60_000; t += 16) clock.sample(t, 1000 + t * 1.0005)
    expect(Math.abs(clock.toSongTime(1000 + 60_000 * 1.0005) - 60_000)).toBeLessThan(2)
  })
})
