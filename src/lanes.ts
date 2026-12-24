// Draws the four lanes, the hit line and the falling notes.
import type { ChartNote } from './chart'
import { fingersOf } from './fingering'
import { LANE_COLORS } from './lane-colors'
import { notePosition } from './note-position'
import { FINGERS, type Finger } from './pinch'

const LINE = '#30353f'
const HIT_LINE = '#6b7484'
const LABEL = '#a3abb8'
const TARGET = '#14161b'
const LABEL_FONT = '13px system-ui, sans-serif'
/** From the hit line to the bottom, in pixels: room for the finger names. */
const BELOW_HIT_LINE = 72
const NOTE_HEIGHT = 26

export type LanesView = {
  notes: readonly ChartNote[]
  songTime: number
  leadMs: number
  /** Fingers that are down. */
  pinched: ReadonlySet<Finger>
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

  for (const note of view.notes) {
    const y = noteY(note, view, hitY)
    if (y < -NOTE_HEIGHT || y > height + NOTE_HEIGHT) continue
    for (const finger of fingersOf(note.fingering)) {
      pill(g, FINGERS.indexOf(finger) * lane, lane, y)
      g.fillStyle = LANE_COLORS[finger]
      g.fill()
      g.strokeStyle = '#fff'
      g.lineWidth = 2
      g.stroke()
    }
  }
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

/** Starts the outline of a note in the lane at x, centred on y. */
function pill(g: CanvasRenderingContext2D, x: number, laneWidth: number, y: number): void {
  const width = laneWidth * 0.72
  g.beginPath()
  g.roundRect(x + (laneWidth - width) / 2, y - NOTE_HEIGHT / 2, width, NOTE_HEIGHT, NOTE_HEIGHT / 2)
}
