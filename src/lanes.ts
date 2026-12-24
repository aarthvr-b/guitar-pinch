// Draws the four lanes, the hit line, the falling notes and what became of them.
import type { ChartNote } from './chart'
import { fingersOf } from './fingering'
import type { Game } from './game-rules'
import { LANE_COLORS } from './lane-colors'
import { notePosition } from './note-position'
import { FINGERS, type Finger } from './pinch'

const LINE = '#30353f'
const HIT_LINE = '#6b7484'
const LABEL = '#a3abb8'
const TARGET = '#14161b'
const MISSED = '#5b6371'
const LABEL_FONT = '13px system-ui, sans-serif'
/** From the hit line to the bottom, in pixels: room for the finger names. */
const BELOW_HIT_LINE = 72
const NOTE_HEIGHT = 26
const MARK_MS = 350

/** Shown for a moment on a finger's target: a burst for a hit, a cross for a stray stroke. */
export type Mark = { type: 'hit' | 'stray'; finger: Finger; at: number }

export type LanesView = {
  game: Game
  songTime: number
  leadMs: number
  /** Fingers that are down. */
  pinched: ReadonlySet<Finger>
  marks: readonly Mark[]
  /** The time that marks are measured against. */
  now: number
}

export function drawLanes(g: CanvasRenderingContext2D, view: LanesView, width: number, height: number): void {
  const lane = width / FINGERS.length
  const hitY = height - BELOW_HIT_LINE
  g.clearRect(0, 0, width, height)

  FINGERS.forEach((finger, i) => {
    if (view.pinched.has(finger)) lightLane(g, i * lane, lane, hitY, LANE_COLORS[finger])
  })
  g.fillStyle = LINE
  for (let i = 1; i < FINGERS.length; i++) g.fillRect(Math.round(i * lane), 0, 1, height)
  g.fillStyle = HIT_LINE
  g.fillRect(0, hitY - 1, width, 2)

  g.font = LABEL_FONT
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  FINGERS.forEach((finger, i) => {
    const down = view.pinched.has(finger)
    // Where a note is exactly on time, it covers its target.
    pill(g, i * lane, lane, hitY)
    g.fillStyle = TARGET
    g.fill()
    if (down) {
      g.fillStyle = `${LANE_COLORS[finger]}80`
      g.fill()
    }
    g.strokeStyle = down ? '#fff' : LANE_COLORS[finger]
    g.lineWidth = 2
    g.stroke()
    g.fillStyle = down ? '#fff' : LABEL
    g.fillText(finger[0]!.toUpperCase() + finger.slice(1), (i + 0.5) * lane, hitY + BELOW_HIT_LINE / 2 + 6)
  })

  view.game.notes.forEach((note, i) => {
    const state = view.game.stateOf(i)
    const y = noteY(note, view, hitY)
    if (state === 'hit' || y < -NOTE_HEIGHT || y > height + NOTE_HEIGHT) return
    const missed = state === 'missed'
    for (const finger of fingersOf(note.fingering)) {
      pill(g, FINGERS.indexOf(finger) * lane, lane, y)
      g.fillStyle = missed ? TARGET : LANE_COLORS[finger]
      g.fill()
      g.strokeStyle = missed ? MISSED : '#fff'
      g.lineWidth = 2
      g.stroke()
    }
  })

  for (const { type, finger, at } of view.marks) {
    const age = (view.now - at) / MARK_MS
    if (age < 0 || age >= 1) continue
    const x = FINGERS.indexOf(finger) * lane
    if (type === 'hit') drawBurst(g, x, lane, hitY, LANE_COLORS[finger], age)
    else drawCross(g, x + lane / 2, hitY, age)
  }
}

/** The note flashes where it was hit, and a ring spreads out from it. */
function drawBurst(g: CanvasRenderingContext2D, x: number, lane: number, y: number, color: string, age: number): void {
  const spread = 1 - (1 - age) ** 3
  g.save()
  g.globalAlpha = 1 - age
  pill(g, x, lane, y)
  g.fillStyle = '#fff'
  g.fill()
  pill(g, x, lane, y, spread * lane * 0.13)
  g.strokeStyle = color
  g.lineWidth = 6 * (1 - age) + 1
  g.stroke()
  g.restore()
}

function drawCross(g: CanvasRenderingContext2D, x: number, y: number, age: number): void {
  const arm = NOTE_HEIGHT * 0.26
  g.save()
  g.globalAlpha = Math.min(1, 2 * (1 - age))
  g.beginPath()
  g.moveTo(x - arm, y - arm)
  g.lineTo(x + arm, y + arm)
  g.moveTo(x + arm, y - arm)
  g.lineTo(x - arm, y + arm)
  g.strokeStyle = '#fff'
  g.lineWidth = 3.5
  g.lineCap = 'round'
  g.stroke()
  g.restore()
}

/** Notes start just above the top edge, so that they are visible for exactly the lead time. */
function noteY(note: ChartNote, { songTime, leadMs }: LanesView, hitY: number): number {
  const top = -NOTE_HEIGHT / 2
  return top + notePosition(note.time, songTime, leadMs) * (hitY - top)
}

function lightLane(g: CanvasRenderingContext2D, x: number, width: number, hitY: number, color: string): void {
  const light = g.createLinearGradient(0, 0, 0, hitY)
  light.addColorStop(0, `${color}00`)
  light.addColorStop(1, `${color}59`)
  g.fillStyle = light
  g.fillRect(x, 0, width, hitY)
}

/** Starts the outline of a note in the lane at x, centred on y, and larger by grow on every side. */
function pill(g: CanvasRenderingContext2D, x: number, laneWidth: number, y: number, grow = 0): void {
  const width = laneWidth * 0.72 + 2 * grow
  const height = NOTE_HEIGHT + 2 * grow
  g.beginPath()
  g.roundRect(x + (laneWidth - width) / 2, y - height / 2, width, height, height / 2)
}
