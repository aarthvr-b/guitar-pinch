// Pinch rules. Pure logic: no camera, DOM or MediaPipe imports.

export const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const
export const HANDS = ['left', 'right'] as const
export type Finger = (typeof FINGERS)[number]
export type Hand = (typeof HANDS)[number]
/** Finger pairs the thumb can touch together. */
export const DOUBLES = [['index', 'middle'], ['ring', 'pinky']] as const satisfies readonly (readonly [Finger, Finger])[]
/** z is depth, in the scale of x and smaller when nearer. Only the hand model's joints have it. */
export type Point = { x: number; y: number; z?: number }
export type Ratios = Record<Finger, number>

/** One detected hand. Landmarks are normalized 0..1 on each axis, as MediaPipe returns them. */
export type HandLandmarks = { hand: Hand; landmarks: readonly Point[] }

export type PinchEvent = {
  type: 'press' | 'release'
  hand: Hand
  finger: Finger
  /** True when this press is the second finger of a double press. */
  joins: boolean
  /** Time of the video frame, ms. */
  time: number
  /** Ratios on that frame, or null when the hand was lost. */
  ratios: Ratios | null
}

export type PinchConfig = {
  press: number
  release: number
  /** Let a second finger join a pinch. When off, only one finger per hand can be active. */
  doubles: boolean
  /** Threshold for that second finger. Looser, because the thumb rests between the two fingertips. */
  second: number
  /** Average the last 3 frames. Adds delay, so off by default. */
  smoothing: boolean
}

export const DEFAULT_CONFIG: PinchConfig = {
  press: 0.25,
  release: 0.35,
  doubles: true,
  second: 0.3,
  smoothing: false,
}

/** Two fingers rarely land on the same frame. The second has this long to join. */
export const JOIN_WINDOW_MS = 100

const THUMB_TIP = 4
const FINGERTIPS: Record<Finger, number> = { index: 8, middle: 12, ring: 16, pinky: 20 }
const SMOOTHING_FRAMES = 3

/** Thumb-to-fingertip distances divided by hand size, or null if the landmarks are unusable. */
export function pinchRatios(landmarks: readonly Point[], aspect: number): Ratios | null {
  if (landmarks.length < 21) return null
  const distance = (a: number, b: number) =>
    Math.hypot(
      (landmarks[a]!.x - landmarks[b]!.x) * aspect,
      landmarks[a]!.y - landmarks[b]!.y,
    )
  const handSize = Math.max(distance(5, 17), distance(0, 9))
  if (!(handSize > 0)) return null
  const ratio = (finger: Finger) => distance(THUMB_TIP, FINGERTIPS[finger]) / handSize
  return { index: ratio('index'), middle: ratio('middle'), ring: ratio('ring'), pinky: ratio('pinky') }
}

type HandState = {
  active: Finger[]
  /** Frame time until which a second finger may join, or null when none may. */
  joinUntil: number | null
  history: Ratios[]
  ratios: Ratios | null
}
const newHand = (): HandState => ({ active: [], joinUntil: null, history: [], ratios: null })

export class PinchDetector {
  config: PinchConfig
  private readonly hands: Record<Hand, HandState> = { left: newHand(), right: newHand() }

  constructor(config: PinchConfig = DEFAULT_CONFIG) {
    this.config = { ...config }
  }

  active(hand: Hand): readonly Finger[] {
    return this.hands[hand].active
  }

  /** Ratios from the latest frame, or null if the hand is not visible. */
  ratios(hand: Hand): Ratios | null {
    return this.hands[hand].ratios
  }

  /** @param aspect video width / height */
  update(detected: readonly HandLandmarks[], aspect: number, time: number): PinchEvent[] {
    const events: PinchEvent[] = []
    for (const hand of HANDS) {
      const state = this.hands[hand]
      const found = detected.find((d) => d.hand === hand)
      const raw = found ? pinchRatios(found.landmarks, aspect) : null

      if (!raw) {
        for (const finger of state.active) {
          events.push({ type: 'release', hand, finger, joins: false, time, ratios: null })
        }
        this.hands[hand] = newHand()
        continue
      }

      state.history = [...state.history, raw].slice(-SMOOTHING_FRAMES)
      const ratios = this.config.smoothing ? average(state.history) : raw
      state.ratios = ratios

      for (const finger of state.active.filter((f) => ratios[f] > this.config.release)) {
        events.push({ type: 'release', hand, finger, joins: false, time, ratios })
        state.active = state.active.filter((f) => f !== finger)
      }
      // An active finger keeps the hand until it opens, so a neighbour cannot steal a held pinch.
      if (state.active.length === 0) {
        state.joinUntil = null
        const closest = FINGERS.reduce((a, b) => (ratios[b] < ratios[a] ? b : a))
        if (ratios[closest] < this.config.press) {
          state.active = [closest]
          state.joinUntil = time + JOIN_WINDOW_MS
          events.push({ type: 'press', hand, finger: closest, joins: false, time, ratios })
        }
      }
      // The first finger has already fired, so waiting for a partner delays nothing.
      const [first] = state.active
      if (this.config.doubles && first && state.joinUntil !== null && time <= state.joinUntil) {
        const partner = partnerOf(first)
        if (partner && ratios[partner] < this.config.second) {
          state.active = [first, partner]
          state.joinUntil = null
          events.push({ type: 'press', hand, finger: partner, joins: true, time, ratios })
        }
      }
    }
    return events
  }
}

function partnerOf(finger: Finger): Finger | undefined {
  const pair = DOUBLES.find((d) => (d as readonly Finger[]).includes(finger))
  return pair?.find((f) => f !== finger)
}

function average(history: readonly Ratios[]): Ratios {
  const mean = (finger: Finger) => history.reduce((sum, r) => sum + r[finger], 0) / history.length
  return { index: mean('index'), middle: mean('middle'), ring: mean('ring'), pinky: mean('pinky') }
}
