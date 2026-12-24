// The outline of a hand around its tracked joints. Pure logic.
//
// Every part of the hand is a distance field on a coarse grid: negative inside, positive outside.
// Neighbouring parts melt together in the field, and the result is traced into lines. That leaves
// no seams at the finger roots or the wrist, whatever the pose.
import { FINGERS, type Finger, type Point } from './pinch'

/** A joint in the picture. z is in the same pixels as x and y, and grows towards the viewer. */
export type Joint = Point & { z: number }
export type Part = Finger | 'thumb'
export type Line = { points: Point[]; closed: boolean }
export type Layer = {
  part: Part | 'body'
  outline: Line[]
  /** The outline from where the finger leaves the palm. */
  own: Line[]
  /** The stretches of the outline that run in front of the rest of the hand. */
  inner: Line[]
}
/** Which parts lie behind which. Passed on from frame to frame, so noisy depth does not make them flicker. */
export type Stacking = { order: readonly Part[]; behindPalm: readonly Part[] }

type Field = Float32Array
type Node = Joint & {
  radius: number
  /** 0 at the knuckle, 3 at the tip. */
  position: number
}
type Box = { x0: number; x1: number; y0: number; y1: number }

const PARTS: readonly Part[] = ['pinky', 'ring', 'middle', 'index', 'thumb']
const JOINTS: Record<Part, readonly [number, number, number, number]> = {
  thumb: [1, 2, 3, 4],
  index: [5, 6, 7, 8],
  middle: [9, 10, 11, 12],
  ring: [13, 14, 15, 16],
  pinky: [17, 18, 19, 20],
}
/** Radius at each joint, as a share of palm length. */
const RADII: Record<Part, readonly [number, number, number, number]> = {
  thumb: [0.18, 0.14, 0.12, 0.092],
  index: [0.13, 0.113, 0.101, 0.086],
  middle: [0.132, 0.115, 0.103, 0.088],
  ring: [0.125, 0.11, 0.098, 0.084],
  pinky: [0.11, 0.095, 0.085, 0.073],
}
/** Grid cells per palm length. Fine enough for smooth lines, coarse enough to redraw on every camera frame. */
const RESOLUTION = 32
/** Lengths below are shares of palm length. */
const ARM_LENGTH = 0.9
const FINGER_BLEND = 0.1
const THUMB_BLEND = 0.16
/** How far from a part its distances are still exact. Must exceed every blend. */
const REACH = 0.2
const MARGIN = 0.36
/** How much nearer a part must be before it moves in front. */
const DEPTH_MARGIN = 0.08
const OUTSIDE = 1e6

export class HandShape {
  /** Palm length in pixels, also when the hand is turned sideways. */
  readonly size: number
  private readonly wrist: Joint
  /** Unit vector from the knuckles down the arm. */
  private readonly down: Point
  private readonly cell: number
  private readonly left: number
  private readonly top: number
  private readonly cols: number
  private readonly rows: number
  private readonly spines: Record<Part, Node[]>
  private readonly body: Field
  private readonly parts: Record<Part, Field>
  private readonly whole: Field

  /** @param width of the picture. Whatever lies outside it is not traced. */
  constructor(private readonly joints: readonly Joint[], width: number, height: number) {
    const at = (i: number) => joints[i]!
    const wrist = (this.wrist = at(0))
    const size = (this.size = Math.max(distance(at(5), at(17)) * 1.5, distance(wrist, at(9)), 1))
    const knuckles = mix(mix(at(5), at(17), 0.5), at(9), 0.5)
    const length = distance(wrist, knuckles)
    this.down = length > 0 ? { x: (wrist.x - knuckles.x) / length, y: (wrist.y - knuckles.y) / length } : { x: 0, y: 1 }
    const armEnd = { ...this.alongArm(ARM_LENGTH), z: 0 }

    const xs = [...joints.map((p) => p.x), armEnd.x]
    const ys = [...joints.map((p) => p.y), armEnd.y]
    const margin = size * MARGIN
    this.cell = Math.max(size / RESOLUTION, 0.75)
    this.left = Math.max(Math.min(...xs) - margin, -12)
    this.top = Math.max(Math.min(...ys) - margin, -12)
    this.cols = Math.max(2, Math.ceil((Math.min(Math.max(...xs) + margin, width + 12) - this.left) / this.cell) + 1)
    this.rows = Math.max(2, Math.ceil((Math.min(Math.max(...ys) + margin, height + 12) - this.top) / this.cell) + 1)

    const across = { x: at(17).x - at(5).x, y: at(17).y - at(5).y }
    const shift = (p: Point, amount: number) => ({ x: p.x + across.x * amount, y: p.y + across.y * amount })
    const palm = this.polygon(
      [
        shift(wrist, -0.17), mix(at(5), at(6), 0.1), mix(at(9), at(10), 0.12), mix(at(13), at(14), 0.12), mix(at(17), at(18), 0.1),
        shift(mix(wrist, at(17), 0.45), 0.1), shift(wrist, 0.24),
      ],
      size * 0.1275,
    )
    const thumbBase = this.tube([node(wrist, size * 0.17), node(at(1), size * 0.17), node({ ...mix(at(1), at(2), 0.7), z: 0 }, size * 0.15)])
    const forearm = this.tube([node(wrist, size * 0.2), node(armEnd, size * 0.23)])
    this.body = blend(blend(palm, thumbBase, size * 0.14), forearm, size * 0.16)

    this.spines = byPart((part) => spine(JOINTS[part].map((i, n) => node(at(i), RADII[part][n]! * size, n))))
    this.parts = byPart((part) => this.tube(this.spines[part]))
    this.whole = this.body.slice()
    for (const part of PARTS) {
      // Each part melts into the palm but not into its neighbours, so closed fingers stay apart.
      const joined = blend(this.body, this.parts[part], size * (part === 'thumb' ? THUMB_BLEND : FINGER_BLEND))
      for (let i = 0; i < joined.length; i++) if (joined[i]! < this.whole[i]!) this.whole[i] = joined[i]!
    }
  }

  /** The line around the whole hand and arm. Gaps too small to see through are left out. */
  outline(): Line[] {
    return this.trace(this.whole).filter((line) => lengthOf(line) > this.size * 0.3)
  }

  /** A point down the arm from the wrist, in palm lengths. Negative is towards the fingers. */
  alongArm(amount: number): Point {
    return { x: this.wrist.x + this.down.x * amount * this.size, y: this.wrist.y + this.down.y * amount * this.size }
  }

  /** How far down the arm a point is, in palm lengths. */
  armPosition(p: Point): number {
    return ((p.x - this.wrist.x) * this.down.x + (p.y - this.wrist.y) * this.down.y) / this.size
  }

  stacking(previous: Stacking | null): Stacking {
    const { joints, size } = this
    const depth = byPart((part) => {
      const [, b, c, tip] = JOINTS[part].map((i) => joints[i]!.z) as [number, number, number, number]
      // Without a clear difference, parts nearer the thumb are in front.
      return (b + c + tip * 2) / 4 + PARTS.indexOf(part) * size * 0.06
    })
    const order = [...(previous?.order ?? PARTS)]
    for (let end = order.length - 1; end > 0; end--) {
      for (let i = 0; i < end; i++) {
        if (depth[order[i]!] > depth[order[i + 1]!] + size * DEPTH_MARGIN) [order[i], order[i + 1]] = [order[i + 1]!, order[i]!]
      }
    }
    const palmDepth = (joints[0]!.z + joints[5]!.z + joints[17]!.z) / 3
    const behindPalm = order.filter((part) => {
      const tip = joints[JOINTS[part][3]]!
      const needed = previous?.behindPalm.includes(part) ? 0 : size * DEPTH_MARGIN
      return tip.z < palmDepth - needed && this.valueAt(this.body, tip) < 0
    })
    return { order, behindPalm }
  }

  /** The parts of the hand, from back to front. */
  layers({ order, behindPalm }: Stacking): Layer[] {
    const { size } = this
    const isOverlap = (part: Part | 'body', p: Point) =>
      this.valueAt(this.whole, p) < -size * 0.004 &&
      ((part !== 'body' && this.valueAt(this.body, p) < -size * 0.002) || PARTS.some((other) => other !== part && this.valueAt(this.parts[other], p) < -size * 0.002))
    // Shorter bits are where parts only just touch. They would look like scratches.
    const inFront = (part: Part | 'body', lines: Line[]) => cut(lines, (p) => isOverlap(part, p)).filter((line) => lengthOf(line) > size * 0.2)

    const finger = (part: Part): Layer => {
      const outline = this.trace(this.parts[part])
      const start = part === 'thumb' ? 0.95 : 0.42
      const own = cut(outline, (p) => this.positionOn(part, p) >= start)
      return { part, outline, own, inner: inFront(part, own) }
    }
    const body = behindPalm.length > 0 ? this.trace(this.body) : []
    return [
      ...behindPalm.map(finger),
      { part: 'body', outline: body, own: body, inner: inFront('body', body) },
      ...order.filter((part) => !behindPalm.includes(part)).map(finger),
    ]
  }

  /** The given fingertips. Two that nearly coincide are moved apart, so that both can be seen. */
  tips(fingers: readonly Finger[], gap: number): (Point & { finger: Finger })[] {
    const joint = (finger: Finger, n: 0 | 3) => this.joints[JOINTS[finger][n]]!
    const tips = FINGERS.filter((finger) => fingers.includes(finger)).map((finger) => ({ finger, x: joint(finger, 3).x, y: joint(finger, 3).y }))
    const [a, b] = tips
    if (!a || !b || distance(a, b) >= gap) return tips
    const [from, to] = [joint(a.finger, 0), joint(b.finger, 0)]
    const length = distance(from, to)
    if (length === 0) return tips
    // Along the knuckles, so that the two never swap sides.
    const direction = { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
    const apart = Math.max(0, (b.x - a.x) * direction.x + (b.y - a.y) * direction.y)
    const push = (gap - apart) / 2
    return [
      { ...a, x: a.x - direction.x * push, y: a.y - direction.y * push },
      { ...b, x: b.x + direction.x * push, y: b.y + direction.y * push },
      ...tips.slice(2),
    ]
  }

  /** The nearest place on a finger: 0 at the knuckle, 3 at the tip. */
  private positionOn(part: Part, p: Point): number {
    const nodes = this.spines[part]
    let nearest = Infinity
    let position = 0
    for (let i = 1; i < nodes.length; i++) {
      const [a, b] = [nodes[i - 1]!, nodes[i]!]
      const t = project(p, a, b)
      const d = distance(p, mix(a, b, t)) - between(a.radius, b.radius, t)
      if (d < nearest) [nearest, position] = [d, between(a.position, b.position, t)]
    }
    return position
  }

  private valueAt(field: Field, p: Point): number {
    const [x, y] = [(p.x - this.left) / this.cell, (p.y - this.top) / this.cell]
    const [col, row] = [Math.floor(x), Math.floor(y)]
    if (!(col >= 0 && row >= 0 && col < this.cols - 1 && row < this.rows - 1)) return OUTSIDE
    const i = row * this.cols + col
    const [u, v] = [x - col, y - row]
    return between(between(field[i]!, field[i + 1]!, u), between(field[i + this.cols]!, field[i + this.cols + 1]!, u), v)
  }

  /** The grid cells within a distance of some points. */
  private boxAround(points: readonly Point[], reach: number): Box {
    const xs = points.map((p) => (p.x - this.left) / this.cell)
    const ys = points.map((p) => (p.y - this.top) / this.cell)
    const cells = reach / this.cell
    return {
      x0: Math.max(0, Math.floor(Math.min(...xs) - cells)),
      x1: Math.min(this.cols - 1, Math.ceil(Math.max(...xs) + cells)),
      y0: Math.max(0, Math.floor(Math.min(...ys) - cells)),
      y1: Math.min(this.rows - 1, Math.ceil(Math.max(...ys) + cells)),
    }
  }

  /** A round tube through the nodes, as wide as each of them. */
  private tube(nodes: readonly Node[]): Field {
    const { cols, cell, left, top } = this
    const field = this.emptyField()
    for (let n = 1; n < nodes.length; n++) {
      const [a, b] = [nodes[n - 1]!, nodes[n]!]
      const { x0, x1, y0, y1 } = this.boxAround([a, b], Math.max(a.radius, b.radius) + this.size * REACH)
      const [dx, dy, dr] = [b.x - a.x, b.y - a.y, b.radius - a.radius]
      const squared = dx * dx + dy * dy || 1
      // Plain arithmetic instead of the helpers: this runs tens of thousands of times per camera frame.
      for (let row = y0; row <= y1; row++) {
        const py = top + row * cell - a.y
        for (let col = x0; col <= x1; col++) {
          const px = left + col * cell - a.x
          const t = Math.min(1, Math.max(0, (px * dx + py * dy) / squared))
          const [ex, ey] = [px - dx * t, py - dy * t]
          const d = Math.sqrt(ex * ex + ey * ey) - a.radius - dr * t
          const i = row * cols + col
          if (d < field[i]!) field[i] = d
        }
      }
    }
    return field
  }

  /** A filled polygon, grown by a radius so that its corners are round. */
  private polygon(points: readonly Point[], radius: number): Field {
    const { cols, cell, left, top } = this
    const field = this.emptyField()
    const edges = points.map((a, i) => {
      const b = points[(i + 1) % points.length]!
      const [dx, dy] = [b.x - a.x, b.y - a.y]
      return { ax: a.x, ay: a.y, by: b.y, dx, dy, squared: dx * dx + dy * dy || 1 }
    })
    const { x0, x1, y0, y1 } = this.boxAround(points, radius + this.size * REACH)
    for (let row = y0; row <= y1; row++) {
      const y = top + row * cell
      for (let col = x0; col <= x1; col++) {
        const x = left + col * cell
        let nearest = Infinity
        let winding = 0
        for (const { ax, ay, by, dx, dy, squared } of edges) {
          const [px, py] = [x - ax, y - ay]
          const t = Math.min(1, Math.max(0, (px * dx + py * dy) / squared))
          const [ex, ey] = [px - dx * t, py - dy * t]
          nearest = Math.min(nearest, ex * ex + ey * ey)
          const side = dx * py - dy * px
          if (ay <= y && by > y && side > 0) winding++
          else if (ay > y && by <= y && side < 0) winding--
        }
        const d = Math.sqrt(nearest)
        field[row * cols + col] = (winding === 0 ? d : -d) - radius
      }
    }
    return field
  }

  private emptyField(): Field {
    return new Float32Array(this.cols * this.rows).fill(OUTSIDE)
  }

  /** Marching squares: joins the places where the field crosses zero into closed lines. */
  private trace(field: Field): Line[] {
    const { cols, rows, cell, left, top } = this
    const value = (x: number, y: number) => (x === 0 || y === 0 || x === cols - 1 || y === rows - 1 ? cell / 2 : field[y * cols + x]!)
    const next = new Map<number, number>()
    const points = new Map<number, Point>()
    /** The crossing on a cell's edge. Edges are numbered by corner: even ones run right, odd ones down. */
    const crossing = (x: number, y: number, isDown: 0 | 1): number => {
      const id = (y * cols + x) * 2 + isDown
      if (!points.has(id)) {
        const a = value(x, y)
        const t = a / (a - (isDown ? value(x, y + 1) : value(x + 1, y)))
        points.set(id, { x: left + (x + (isDown ? 0 : t)) * cell, y: top + (y + (isDown ? t : 0)) * cell })
      }
      return id
    }
    for (let y = 0; y < rows - 1; y++) {
      for (let x = 0; x < cols - 1; x++) {
        const corners = (value(x, y) < 0 ? 1 : 0) | (value(x + 1, y) < 0 ? 2 : 0) | (value(x + 1, y + 1) < 0 ? 4 : 0) | (value(x, y + 1) < 0 ? 8 : 0)
        for (const [from, to] of CROSSINGS[corners]!) {
          const edge = (side: Side) =>
            side === 'top' ? crossing(x, y, 0) : side === 'bottom' ? crossing(x, y + 1, 0) : side === 'left' ? crossing(x, y, 1) : crossing(x + 1, y, 1)
          next.set(edge(from), edge(to))
        }
      }
    }
    const lines: Line[] = []
    while (next.size > 0) {
      const line: Point[] = []
      let id = next.keys().next().value
      while (id !== undefined && next.has(id)) {
        line.push(points.get(id)!)
        const to: number = next.get(id)!
        next.delete(id)
        id = to
      }
      if (line.length > 5) lines.push({ points: relax(line), closed: true })
    }
    return lines
  }
}

type Side = 'top' | 'right' | 'bottom' | 'left'
/** Per combination of corners that are inside: which sides the line joins, always with the inside on the same hand. */
const CROSSINGS: readonly (readonly (readonly [Side, Side])[])[] = [
  [],
  [['left', 'top']],
  [['top', 'right']],
  [['left', 'right']],
  [['right', 'bottom']],
  [['left', 'top'], ['right', 'bottom']],
  [['top', 'bottom']],
  [['left', 'bottom']],
  [['bottom', 'left']],
  [['bottom', 'top']],
  [['top', 'right'], ['bottom', 'left']],
  [['bottom', 'right']],
  [['right', 'left']],
  [['right', 'top']],
  [['top', 'left']],
  [],
]

/** Keeps the stretches of the lines where the condition holds. */
export function cut(lines: readonly Line[], keep: (p: Point) => boolean): Line[] {
  return lines.flatMap(({ points }) => {
    const kept = points.map(keep)
    const start = kept.findIndex((isKept, i) => isKept && !kept.at(i - 1))
    if (start < 0) return kept[0] ? [{ points, closed: true }] : []
    const result: Line[] = []
    let run: Point[] = []
    for (let i = 0; i <= points.length; i++) {
      const n = (start + i) % points.length
      if (kept[n] && i < points.length) {
        run.push(points[n]!)
      } else {
        if (run.length > 3) result.push({ points: run, closed: false })
        run = []
      }
    }
    return result
  })
}

/** Evens out the uneven spacing that the grid leaves. */
function relax(points: readonly Point[]): Point[] {
  return points.map((p, i) => mix(p, mix(points.at(i - 1)!, points[(i + 1) % points.length]!, 0.5), 0.5))
}

/** Smooth minimum: parts closer to each other than k melt together. */
function blend(a: Field, b: Field, k: number): Field {
  return a.map((x, i) => {
    const y = b[i]!
    const overlap = Math.max(k - Math.abs(x - y), 0)
    return Math.min(x, y) - (overlap * overlap) / (4 * k)
  })
}

/** Rounds the bends of a finger a little, so that it looks like flesh and not like a folding ruler. */
function spine(nodes: readonly Node[]): Node[] {
  const steps = 4
  const roundness = 0.6
  const result = [nodes[0]!]
  for (let i = 0; i < nodes.length - 1; i++) {
    const [b, c] = [nodes[i]!, nodes[i + 1]!]
    const [a, d] = [nodes[i - 1] ?? b, nodes[i + 2] ?? c]
    for (let step = 1; step <= steps; step++) {
      const t = step / steps
      // A Catmull-Rom curve, mixed with the straight line.
      const curve = (k: 'x' | 'y') =>
        0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t ** 2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)
      result.push({
        x: between(between(b.x, c.x, t), curve('x'), roundness),
        y: between(between(b.y, c.y, t), curve('y'), roundness),
        z: between(b.z, c.z, t),
        radius: between(b.radius, c.radius, t),
        position: between(b.position, c.position, t),
      })
    }
  }
  return result
}

/** How far along a line segment the nearest place to a point is, from 0 to 1. */
function project(p: Point, a: Point, b: Point): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  return Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
}

const byPart = <T>(make: (part: Part) => T) => Object.fromEntries(PARTS.map((part) => [part, make(part)])) as Record<Part, T>
const node = (joint: Joint, radius: number, position = 0): Node => ({ ...joint, radius, position })
const lengthOf = ({ points }: Line) => points.reduce((sum, p, i) => (i > 0 ? sum + distance(p, points[i - 1]!) : sum), 0)
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const between = (a: number, b: number, t: number) => a + (b - a) * t
const mix = (a: Point, b: Point, t: number): Point => ({ x: between(a.x, b.x, t), y: between(a.y, b.y, t) })
