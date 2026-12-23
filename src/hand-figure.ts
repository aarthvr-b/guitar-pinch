// Draws the player's hand as an illustration around its tracked joints.
import { LANE_COLORS } from './lane-colors'
import type { Finger, Point } from './pinch'

const SKIN = '#f2c3a2'
const LINE = '#7a4632'
const CREASE = '#d99f7d'
const SLEEVE = '#4b5563'
const SLEEVE_LINE = '#252b35'

type Limb = { joints: readonly [number, number, number, number]; base: number; tip: number }
/** Joints from knuckle to tip, with the radius at both ends as a share of hand size. */
const FINGER_LIMBS: Record<Finger, Limb> = {
  pinky: { joints: [17, 18, 19, 20], base: 0.11, tip: 0.085 },
  ring: { joints: [13, 14, 15, 16], base: 0.125, tip: 0.1 },
  middle: { joints: [9, 10, 11, 12], base: 0.13, tip: 0.105 },
  index: { joints: [5, 6, 7, 8], base: 0.13, tip: 0.102 },
}
const THUMB: Limb = { joints: [1, 2, 3, 4], base: 0.165, tip: 0.115 }
/** From the outer finger inwards, so the fingers nearest the thumb lie on top. */
const DRAW_ORDER: readonly Finger[] = ['pinky', 'ring', 'middle', 'index']

/** Places joints in a box of the given size: mirrored, undistorted and centred. */
export function placeJoints(joints: readonly Point[], aspect: number, width: number, height: number): Point[] {
  const w = Math.min(width, height * aspect)
  const h = w / aspect
  return joints.map(({ x, y }) => ({ x: (width - w) / 2 + (1 - x) * w, y: (height - h) / 2 + y * h }))
}

export function drawHandFigure(g: CanvasRenderingContext2D, p: readonly Point[], pinched: readonly Finger[]): void {
  const at = (i: number) => p[i]!
  const size = Math.max(distance(at(5), at(17)), distance(at(0), at(9)))
  if (!(size > 0)) return
  const line = Math.max(1.25, size * 0.03)
  g.lineJoin = g.lineCap = 'round'

  const arm = armBands(g, at(0), at(9), size, line)
  const palm = palmPath(p)
  const palmWidth = size * 0.17
  arm.outline()
  // The base of the thumb belongs under the palm, its tip on top of the fingers.
  outline(g, limbPath(THUMB, p, size), line, LINE)
  g.lineWidth = palmWidth + line * 2
  g.strokeStyle = LINE
  g.stroke(palm)
  g.lineWidth = palmWidth
  g.strokeStyle = g.fillStyle = SKIN
  g.stroke(palm)
  g.fill(palm)
  arm.fill()

  drawCreases(g, p, size, line)
  for (const finger of DRAW_ORDER) drawLimb(g, FINGER_LIMBS[finger], p, size, line)
  drawLimb(g, THUMB, p, size, line)

  for (const finger of pinched) {
    const tip = at(FINGER_LIMBS[finger].joints[3])
    g.fillStyle = `${LANE_COLORS[finger]}59`
    fillCircle(g, tip, size * 0.24)
    g.fillStyle = LANE_COLORS[finger]
    fillCircle(g, tip, size * 0.135)
    g.lineWidth = line
    g.strokeStyle = '#fff'
    g.stroke()
  }
}

/** The outline fades in from the root, so the limb grows out of the palm without a seam. */
function drawLimb(g: CanvasRenderingContext2D, limb: Limb, p: readonly Point[], size: number, line: number): void {
  const [root, next] = [p[limb.joints[0]]!, p[limb.joints[1]]!]
  const fade = g.createLinearGradient(root.x, root.y, next.x, next.y)
  fade.addColorStop(0.1, `${LINE}00`)
  fade.addColorStop(0.5, LINE)
  outline(g, limbPath(limb, p, size), line, fade)
}

function outline(g: CanvasRenderingContext2D, path: Path2D, line: number, color: string | CanvasGradient): void {
  g.lineWidth = line * 2
  g.strokeStyle = color
  g.stroke(path)
  g.fillStyle = SKIN
  g.fill(path)
}

/** A rounded tube along a smooth curve through the joints, narrowing towards the tip. */
function limbPath({ joints, base, tip }: Limb, p: readonly Point[], size: number): Path2D {
  const curve = smooth(joints.map((i) => p[i]!))
  const path = new Path2D()
  curve.forEach((b, i) => {
    const radius = (n: number) => size * (base + (tip - base) * (n / (curve.length - 1)))
    path.moveTo(b.x + radius(i), b.y)
    path.arc(b.x, b.y, radius(i), 0, 2 * Math.PI)
    const a = curve[i - 1]
    if (!a) return
    const length = distance(a, b)
    if (length === 0) return
    const nx = -(b.y - a.y) / length
    const ny = (b.x - a.x) / length
    const [ra, rb] = [radius(i - 1), radius(i)]
    // Same direction as the circles, so overlaps add up instead of cutting holes.
    path.moveTo(a.x - nx * ra, a.y - ny * ra)
    path.lineTo(b.x - nx * rb, b.y - ny * rb)
    path.lineTo(b.x + nx * rb, b.y + ny * rb)
    path.lineTo(a.x + nx * ra, a.y + ny * ra)
    path.closePath()
  })
  return path
}

function palmPath(p: readonly Point[]): Path2D {
  const [wrist, thumb, index, middle, ring, pinky] = [0, 1, 5, 9, 13, 17].map((i) => p[i]!) as [Point, Point, Point, Point, Point, Point]
  // The tracked wrist is a single point. The heel of the hand under the pinky is wider than that.
  const heel = mix(wrist, { x: wrist.x + pinky.x - index.x, y: wrist.y + pinky.y - index.y }, 0.38)
  const path = new Path2D()
  path.moveTo(wrist.x, wrist.y)
  for (const point of [mix(wrist, thumb, 0.8), index, middle, ring, pinky, mix(pinky, heel, 0.6), heel]) path.lineTo(point.x, point.y)
  path.closePath()
  return path
}

function drawCreases(g: CanvasRenderingContext2D, p: readonly Point[], size: number, line: number): void {
  const inPalm = (i: number, depth: number) => mix(p[i]!, p[0]!, depth)
  g.strokeStyle = CREASE
  g.lineWidth = line
  g.beginPath()
  const [a, b, c] = [inPalm(17, 0.26), inPalm(13, 0.36), inPalm(9, 0.2)]
  g.moveTo(a.x, a.y)
  g.quadraticCurveTo(b.x, b.y, c.x, c.y)
  const [d, e, f] = [inPalm(5, 0.24), inPalm(9, 0.5), inPalm(0, 0)]
  g.moveTo(d.x, d.y)
  g.quadraticCurveTo(e.x, e.y, f.x + (e.x - f.x) * 0.25, f.y - size * 0.12)
  g.stroke()
}

/** Wrist and sleeve. The outline goes under the palm and the fill over it, which hides the seam between them. */
function armBands(g: CanvasRenderingContext2D, wrist: Point, middle: Point, size: number, line: number) {
  const length = distance(wrist, middle) || 1
  const along = (amount: number): Point => ({
    x: wrist.x + ((wrist.x - middle.x) / length) * size * amount,
    y: wrist.y + ((wrist.y - middle.y) / length) * size * amount,
  })
  const band = (from: number, to: number, width: number, color: string) => {
    const [a, b] = [along(from), along(to)]
    g.save()
    g.lineCap = 'butt'
    g.strokeStyle = color
    g.lineWidth = size * width
    g.beginPath()
    g.moveTo(a.x, a.y)
    g.lineTo(b.x, b.y)
    g.stroke()
    g.restore()
  }
  const edge = line / size
  return {
    outline: () => band(-0.15, 0.4, 0.5 + edge * 2, LINE),
    fill() {
      band(-0.15, 0.4, 0.5, SKIN)
      // Long enough to leave the picture.
      band(0.32, 6, 0.68 + edge * 2, SLEEVE_LINE)
      band(0.32 + edge, 6, 0.68, SLEEVE)
    },
  }
}

/** Points along a Catmull-Rom curve. */
function smooth(points: readonly Point[]): Point[] {
  const steps = 6
  const result: Point[] = [points[0]!]
  for (let i = 0; i < points.length - 1; i++) {
    const [b, c] = [points[i]!, points[i + 1]!]
    const [a, d] = [points[i - 1] ?? b, points[i + 2] ?? c]
    for (let s = 1; s <= steps; s++) {
      const t = s / steps
      const axis = (k: 'x' | 'y') =>
        0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t ** 2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)
      result.push({ x: axis('x'), y: axis('y') })
    }
  }
  return result
}

function fillCircle(g: CanvasRenderingContext2D, { x, y }: Point, radius: number): void {
  g.beginPath()
  g.arc(x, y, radius, 0, 2 * Math.PI)
  g.fill()
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const mix = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
