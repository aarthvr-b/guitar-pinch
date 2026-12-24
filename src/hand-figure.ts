// Draws the player's hand as a neon sign: one unbroken glowing tube, in which a pinched finger lights up in its lane's colour.
import { cut, HandShape, type Joint, type Line, type Stacking } from './hand-shape'
import { LANE_COLORS } from './lane-colors'
import type { Finger, Point } from './pinch'

const TUBE = '#b794ff'
const TUBE_CORE = '#f6f0ff'
/** Lines inside the hand are thinner and dimmer than the tube around it. */
const INNER_LINE = '#a585ee'
const GLASS = '#2b2150'
const GLASS_LOW = '#231c3d'
const BACKGROUND = '#1a1d23'
/** The tube ends just below the wrist, open like a real sign. In palm lengths. */
const TUBE_END = 0.5
/** Width in tube widths and opacity of each pass, from faint and wide to bright and narrow. Much cheaper than a blur. */
const GLOW: readonly (readonly [number, number])[] = [
  [12, 0.018], [10.5, 0.022], [9, 0.027], [7.6, 0.033], [6.3, 0.042], [5.1, 0.055], [4, 0.075], [3, 0.11], [2.2, 0.15],
]

/** Places joints in a box of the given size: mirrored, undistorted and centred. */
export function placeJoints(joints: readonly Point[], aspect: number, width: number, height: number): Joint[] {
  const w = Math.min(width, height * aspect)
  const h = w / aspect
  return joints.map(({ x, y, z = 0 }) => ({ x: (width - w) / 2 + (1 - x) * w, y: (height - h) / 2 + y * h, z: -z * w }))
}

export class HandFigure {
  private stacking: Stacking | null = null

  /** Forgets the last hand, so that a new one starts afresh. */
  reset(): void {
    this.stacking = null
  }

  draw(g: CanvasRenderingContext2D, joints: readonly Joint[], pinched: readonly Finger[], width: number, height: number): void {
    const shape = new HandShape(joints, width, height)
    this.stacking = shape.stacking(this.stacking)
    const layers = shape.layers(this.stacking)
    const outline = shape.outline()
    const tube = Math.min(4, Math.max(1.7, shape.size * 0.026))
    const isPinched = (part: string) => (pinched as readonly string[]).includes(part)
    g.save()
    g.lineCap = g.lineJoin = 'round'

    const [from, to] = [shape.alongArm(-1.6), shape.alongArm(TUBE_END)]
    const glass = g.createLinearGradient(from.x, from.y, to.x, to.y)
    glass.addColorStop(0, GLASS)
    glass.addColorStop(0.6, GLASS_LOW)
    glass.addColorStop(1, `${GLASS_LOW}00`)
    g.fillStyle = glass
    g.fill(toPath(outline))

    for (const { part, outline: around, own, inner } of layers) {
      if (inner.length > 0) {
        g.fillStyle = glass
        g.fill(toPath(around))
      }
      if (isPinched(part)) {
        g.fillStyle = `${LANE_COLORS[part as Finger]}70`
        g.fill(toPath(own))
      } else {
        g.strokeStyle = INNER_LINE
        g.lineWidth = tube * 0.8
        g.stroke(toPath(inner))
      }
    }

    lightTube(g, toPath(cut(outline, (p) => shape.armPosition(p) < TUBE_END)), tube, TUBE, TUBE_CORE)
    for (const { part, own } of layers) {
      if (!isPinched(part)) continue
      const path = toPath(own)
      // Switches off the violet tube underneath.
      g.strokeStyle = BACKGROUND
      g.lineWidth = tube * 2.2
      g.stroke(path)
      lightTube(g, path, tube, LANE_COLORS[part as Finger], '#fff')
    }

    const radius = Math.max(6, shape.size * 0.1)
    const tips = shape.tips(pinched, radius * 2.1)
    for (const tip of tips) drawGlow(g, tip, radius * 3.2, LANE_COLORS[tip.finger])
    for (const tip of tips) {
      g.beginPath()
      g.arc(tip.x, tip.y, radius, 0, 2 * Math.PI)
      g.fillStyle = LANE_COLORS[tip.finger]
      g.fill()
      g.strokeStyle = '#fff'
      g.lineWidth = tube * 0.7
      g.stroke()
    }
    g.restore()
  }
}

function lightTube(g: CanvasRenderingContext2D, path: Path2D, tube: number, color: string, core: string): void {
  g.strokeStyle = color
  for (const [width, opacity] of GLOW) {
    g.globalAlpha = opacity
    g.lineWidth = tube * width
    g.stroke(path)
  }
  g.globalAlpha = 1
  g.lineWidth = tube * 1.35
  g.stroke(path)
  g.strokeStyle = core
  g.lineWidth = tube * 0.6
  g.stroke(path)
}

function drawGlow(g: CanvasRenderingContext2D, { x, y }: Point, radius: number, color: string): void {
  const light = g.createRadialGradient(x, y, 0, x, y, radius)
  light.addColorStop(0, `${color}ad`)
  light.addColorStop(0.35, `${color}52`)
  light.addColorStop(1, `${color}00`)
  g.globalCompositeOperation = 'lighter'
  g.fillStyle = light
  g.beginPath()
  g.arc(x, y, radius, 0, 2 * Math.PI)
  g.fill()
  g.globalCompositeOperation = 'source-over'
}

/** Curves through the middle of every step, so the lines show no corners. */
function toPath(lines: readonly Line[]): Path2D {
  const path = new Path2D()
  for (const { points, closed } of lines) {
    const last = points.at(-1)!
    const start = closed ? middle(last, points[0]!) : points[0]!
    path.moveTo(start.x, start.y)
    points.forEach((p, i) => {
      const next = points[i + 1] ?? (closed ? points[0]! : last)
      const end = middle(p, next)
      path.quadraticCurveTo(p.x, p.y, end.x, end.y)
    })
    if (closed) path.closePath()
  }
  return path
}

const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
