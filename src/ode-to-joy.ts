// The demo song: Beethoven's "Ode to Joy" (1824, public domain), arranged and played in code. Pure logic.

export const BPM = 100
const BEAT = 60 / BPM
/** One bar of drums and chords before the melody, so the player can feel the beat. */
const INTRO_BEATS = 4
export const INTRO_MS = INTRO_BEATS * BEAT * 1000
const TAIL_SECONDS = 2
export const SAMPLE_RATE = 44_100
/** Just under full volume, so nothing distorts. */
const PEAK = 0.89

const PITCH = { G4: 67, C5: 72, D5: 74, E5: 76, F5: 77, G5: 79 } as const
type Pitch = keyof typeof PITCH
type Melody = readonly (readonly [pitch: Pitch, beats: number])[]
type Chord = 'C' | 'G' | 'D7' | 'E7'
/** Chord tones, with the bass note first. */
const CHORDS: Record<Chord, readonly number[]> = {
  C: [48, 60, 64, 67],
  G: [43, 59, 62, 67],
  D7: [50, 60, 62, 66],
  E7: [52, 59, 62, 68],
}

const OPENING = [['E5', 1], ['E5', 1], ['F5', 1], ['G5', 1], ['G5', 1], ['F5', 1], ['E5', 1], ['D5', 1], ['C5', 1], ['C5', 1], ['D5', 1], ['E5', 1]] as const
/** Four phrases of four bars. The chords change every two beats. */
const PHRASES = {
  question: { melody: [...OPENING, ['E5', 1.5], ['D5', 0.5], ['D5', 2]], chords: ['C', 'C', 'G', 'C', 'C', 'C', 'C', 'G'] },
  answer: { melody: [...OPENING, ['D5', 1.5], ['C5', 0.5], ['C5', 2]], chords: ['C', 'C', 'G', 'C', 'C', 'C', 'G', 'C'] },
  bridge: {
    melody: [
      ['D5', 1], ['D5', 1], ['E5', 1], ['C5', 1],
      ['D5', 1], ['E5', 0.5], ['F5', 0.5], ['E5', 1], ['C5', 1],
      ['D5', 1], ['E5', 0.5], ['F5', 0.5], ['E5', 1], ['D5', 1],
      ['C5', 1], ['D5', 1], ['G4', 2],
    ],
    chords: ['G', 'C', 'G', 'C', 'G', 'E7', 'D7', 'G'],
  },
} as const satisfies Record<string, { melody: Melody; chords: readonly Chord[] }>
const FORM = ['question', 'answer', 'question', 'answer', 'bridge', 'answer'] as const
const PHRASE_BEATS = 16
/** The drums join when the chart moves to one note per beat. */
const DRUMS_FROM_BEAT = 2 * PHRASE_BEATS
const SONG_BEATS = FORM.length * PHRASE_BEATS

/** Every melody note, with its position in beats after the intro. */
export const MELODY: readonly { beat: number; pitch: Pitch; beats: number }[] = FORM.flatMap((name, i) => {
  let beat = i * PHRASE_BEATS
  return PHRASES[name].melody.map(([pitch, beats]) => {
    const note = { beat, pitch, beats }
    beat += beats
    return note
  })
})

/** The whole song as one channel of samples. */
export function renderOdeToJoy(): Float32Array<ArrayBuffer> {
  const song = new Float32Array(Math.ceil(((INTRO_BEATS + SONG_BEATS) * BEAT + TAIL_SECONDS) * SAMPLE_RATE))
  // The same few sounds repeat throughout, so each is made once and then copied in.
  const sounds = new Map<string, Float32Array>()
  const play = (beat: number, volume: number, key: string, make: () => Float32Array) => {
    const sound = sounds.get(key) ?? make()
    sounds.set(key, sound)
    const start = Math.round((INTRO_BEATS + beat) * BEAT * SAMPLE_RATE)
    const length = Math.min(sound.length, song.length - start)
    for (let i = 0; i < length; i++) song[start + i]! += sound[i]! * volume
  }

  for (const { beat, pitch, beats } of MELODY) play(beat, 0.34, `lead ${pitch} ${beats}`, () => lead(PITCH[pitch], beats * BEAT))

  const intro = (['C', 'G'] as const).map((chord, i) => ({ chord, beat: 2 * i - INTRO_BEATS }))
  const verses = FORM.flatMap((name) => PHRASES[name].chords as readonly Chord[]).map((chord, i) => ({ chord, beat: 2 * i }))
  for (const { chord, beat } of [...intro, ...verses]) {
    const [bass, ...tones] = CHORDS[chord] as [number, ...number[]]
    const last = beat === SONG_BEATS - 2
    play(beat, 0.34, `bass ${bass} ${last}`, () => pluck(bass, last ? 2.4 : 1.1))
    if (!last) play(beat + 1, 0.2, `bass ${bass} short`, () => pluck(bass, 0.5))
    for (const midi of tones) play(beat, 0.05, `pad ${midi} ${last}`, () => pad(midi, (last ? 3 : 2) * BEAT))
  }

  for (let beat = -INTRO_BEATS; beat < SONG_BEATS - 2; beat++) {
    play(beat, 0.1, 'hat', hat)
    if (beat < DRUMS_FROM_BEAT) continue
    play(beat + 0.5, 0.05, 'hat', hat)
    if (beat % 2 === 0) play(beat, 0.5, 'kick', kick)
    else play(beat, 0.16, 'snare', snare)
  }
  play(SONG_BEATS - 2, 0.5, 'kick', kick)

  const loudest = song.reduce((max, x) => Math.max(max, Math.abs(x)), 0)
  return song.map((x) => (x * PEAK) / loudest)
}

const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
const sine = (hertz: number, t: number) => Math.sin(2 * Math.PI * hertz * t)
/** Softer than a square wave: the first odd harmonics only, so it cannot sound harsh. */
const mellow = (hertz: number, t: number) => sine(hertz, t) - sine(3 * hertz, t) / 9 + sine(5 * hertz, t) / 25
/** A quick rise, then a natural fade to silence at the end. */
const strike = (t: number, attack: number, seconds: number) => Math.min(1, t / attack) * Math.exp((-6 * t) / seconds) * Math.min(1, (seconds - t) / 0.02)

function sound(seconds: number, sample: (t: number, i: number) => number): Float32Array {
  return Float32Array.from({ length: Math.ceil(seconds * SAMPLE_RATE) }, (_, i) => sample(i / SAMPLE_RATE, i))
}

/** Bell-like, with a sharp attack, so the beat is easy to hear. */
function lead(midi: number, held: number): Float32Array {
  const hertz = frequency(midi)
  const seconds = held + 0.35
  return sound(seconds, (t) => {
    const body = mellow(hertz, t) + 0.3 * sine(hertz * 1.003, t)
    const sparkle = t < 0.3 ? 0.35 * sine(2 * hertz, t) * strike(t, 0.002, 0.3) : 0
    return body * strike(t, 0.004, seconds) + sparkle
  })
}

function pluck(midi: number, seconds: number): Float32Array {
  const hertz = frequency(midi)
  return sound(seconds, (t) => mellow(hertz, t) * strike(t, 0.006, seconds))
}

/** A quiet chord tone that swells in and out. */
function pad(midi: number, seconds: number): Float32Array {
  const hertz = frequency(midi)
  return sound(seconds, (t) => mellow(hertz, t) * Math.min(1, t / 0.06, (seconds - t) / 0.12))
}

function kick(): Float32Array {
  // The pitch drops from 130 to 45 Hz, so the phase is the sum of a changing frequency.
  const fall = 0.045
  return sound(0.28, (t) => Math.sin(2 * Math.PI * (45 * t + 85 * fall * (1 - Math.exp(-t / fall)))) * strike(t, 0.002, 0.28))
}

function snare(): Float32Array {
  const noise = noiseSource()
  return sound(0.2, (t) => (0.8 * noise() + 0.6 * sine(185, t)) * strike(t, 0.001, 0.2))
}

function hat(): Float32Array {
  const noise = noiseSource()
  let previous = 0
  return sound(0.06, (t) => {
    const next = noise()
    // The difference between neighbours keeps only the high frequencies.
    const bright = next - previous
    previous = next
    return bright * strike(t, 0.001, 0.06)
  })
}

/** Repeatable noise between -1 and 1, so the song is identical every time. */
function noiseSource(): () => number {
  let state = 1
  return () => {
    state = (state * 48_271) % 2_147_483_647
    return (state / 2_147_483_647) * 2 - 1
  }
}
