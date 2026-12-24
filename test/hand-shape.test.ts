import { describe, expect, it } from 'vitest'
import { HandShape, type Joint, type Stacking } from '../src/hand-shape'

const [WIDTH, HEIGHT] = [320, 240]
/** An open right hand, 100 pixels from wrist to middle knuckle, seen in a mirror. */
const OPEN: Joint[] = [
  [160, 220], [125, 200], [98, 172], [78, 150], [62, 132],
  [128, 128], [120, 92], [116, 70], [113, 50],
  [152, 120], [150, 80], [149, 55], [148, 34],
  [175, 126], [178, 90], [180, 66], [182, 46],
  [197, 140], [208, 114], [214, 97], [219, 82],
].map(([x, y]) => ({ x: x!, y: y!, z: 0 }))
const change = (joints: Joint[], changes: Record<number, Partial<Joint>>) => joints.map((joint, i) => ({ ...joint, ...changes[i] }))
const FIST = change(OPEN, {
  6: { y: 105, z: 20 }, 7: { x: 124, y: 130, z: 35 }, 8: { x: 128, y: 150, z: 30 },
  10: { y: 98, z: 20 }, 11: { x: 150, y: 128, z: 35 }, 12: { x: 152, y: 150, z: 30 },
  14: { y: 104, z: 20 }, 15: { x: 174, y: 132, z: 35 }, 16: { x: 172, y: 154, z: 30 },
  18: { y: 120, z: 20 }, 19: { x: 196, y: 145, z: 35 }, 20: { x: 190, y: 164, z: 30 },
})
const lengthOf = (lines: { points: { x: number; y: number }[] }[]) => lines.flatMap((line) => line.points).length
const innerParts = (shape: HandShape, stacking: Stacking | null = null) =>
  shape.layers(shape.stacking(stacking)).filter((layer) => layer.inner.length > 0).map((layer) => layer.part)

describe('HandShape', () => {
  it('surrounds an open hand with one closed line, without seams', () => {
    const shape = new HandShape(OPEN, WIDTH, HEIGHT)
    const outline = shape.outline()
    expect(outline).toHaveLength(1)
    expect(outline[0]!.closed).toBe(true)
    expect(innerParts(shape)).toEqual([])
    const top = Math.min(...outline[0]!.points.map((p) => p.y))
    expect(top).toBeGreaterThan(34 - 12)
    expect(top).toBeLessThan(34 - 5)
  })

  it('draws folded fingers in front of the palm', () => {
    expect(innerParts(new HandShape(FIST, WIDTH, HEIGHT))).toEqual(expect.arrayContaining(['index', 'middle', 'ring', 'pinky']))
  })

  it('puts fingers folded away from the viewer behind the palm', () => {
    const away = FIST.map((joint) => ({ ...joint, z: -joint.z }))
    const { behindPalm } = new HandShape(away, WIDTH, HEIGHT).stacking(null)
    expect(behindPalm).toEqual(expect.arrayContaining(['index', 'middle', 'ring', 'pinky']))
  })

  it('keeps crossing fingers in order until the depth clearly changes', () => {
    const withIndexAt = (z: number) => new HandShape(change(OPEN, { 6: { z }, 7: { z }, 8: { z } }), WIDTH, HEIGHT)
    const isIndexInFront = ({ order }: Stacking) => order.indexOf('index') > order.indexOf('middle')
    let stacking = withIndexAt(0).stacking(null)
    expect(isIndexInFront(stacking)).toBe(true)
    // Noise around the point where they would swap.
    for (const z of [-7, -5, -9, -6, -8]) stacking = withIndexAt(z).stacking(stacking)
    expect(isIndexInFront(stacking)).toBe(true)
    stacking = withIndexAt(-40).stacking(stacking)
    expect(isIndexInFront(stacking)).toBe(false)
    for (const z of [-7, -5, -9]) stacking = withIndexAt(z).stacking(stacking)
    expect(isIndexInFront(stacking)).toBe(false)
  })

  it('moves the two lights of a double apart without swapping them', () => {
    const together = new HandShape(change(OPEN, { 8: { x: 130, y: 100 }, 12: { x: 129, y: 100 } }), WIDTH, HEIGHT)
    const [index, middle] = together.tips(['middle', 'index'], 20)
    expect([index!.finger, middle!.finger]).toEqual(['index', 'middle'])
    expect(middle!.x).toBeGreaterThan(index!.x)
    expect(Math.hypot(index!.x - middle!.x, index!.y - middle!.y)).toBeGreaterThan(18)
  })

  it('survives any pose the model can report', () => {
    const turned = (angle: number) => OPEN.map(({ x, y, z }) => {
      const [dx, dy] = [x - 160, y - 130]
      return { x: 160 + dx * Math.cos(angle) - dy * Math.sin(angle), y: 130 + dx * Math.sin(angle) + dy * Math.cos(angle), z }
    })
    const poses = {
      tilted: turned(0.8),
      upsideDown: turned(Math.PI),
      edgeOn: OPEN.map((joint) => ({ ...joint, x: 160 + (joint.x - 160) * 0.05 })),
      tiny: OPEN.map((joint) => ({ ...joint, x: 160 + (joint.x - 160) * 0.1, y: 120 + (joint.y - 120) * 0.1 })),
      huge: OPEN.map((joint) => ({ ...joint, x: 160 + (joint.x - 160) * 4, y: 120 + (joint.y - 120) * 4 })),
      onePoint: OPEN.map(() => ({ x: 160, y: 120, z: 0 })),
    }
    for (const [name, joints] of Object.entries(poses)) {
      const shape = new HandShape(joints, WIDTH, HEIGHT)
      const lines = [...shape.outline(), ...shape.layers(shape.stacking(null)).flatMap((layer) => layer.own)]
      // Nothing is left to draw of a hand that has shrunk to a point.
      if (name !== 'onePoint') expect(lengthOf(shape.outline()), name).toBeGreaterThan(5)
      expect(lines.every((line) => line.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))), name).toBe(true)
    }
    expect(() => new HandShape(OPEN.map((joint) => ({ ...joint, x: joint.x + 5000 })), WIDTH, HEIGHT).outline()).not.toThrow()
  })
})
