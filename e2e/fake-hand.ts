import type { Page } from '@playwright/test'

declare global {
  interface Window {
    /** What the drawn hand pinches. 'none' is an open hand, null removes the hand. */
    fakePinch: 'index' | 'middle' | 'ring' | 'pinky' | 'index+middle' | 'ring+pinky' | 'none' | null
    /** The drawn hand is a left hand. Mirroring turns it into a right hand. */
    fakeMirror: boolean
  }
}

/** Replaces the camera with a drawn, animated hand, so the real model and app run end to end. */
export async function useFakeHand(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.fakePinch = 'none'
    window.fakeMirror = false
    type P = [number, number]
    const names = ['index', 'middle', 'ring', 'pinky'] as const
    // Open hand, palm towards the viewer, in a 640 x 480 picture.
    const base: Record<string, P[]> = {
      index: [[275, 250], [262, 190], [256, 150], [252, 115]],
      middle: [[310, 242], [308, 175], [307, 130], [306, 92]],
      ring: [[345, 250], [354, 188], [359, 148], [363, 113]],
      pinky: [[376, 270], [396, 222], [408, 192], [418, 164]],
    }
    const thumbOpen: P[] = [[285, 375], [240, 335], [205, 300], [178, 268]]
    const meet: Record<string, P> = { index: [238, 215], middle: [270, 212], ring: [305, 222], pinky: [335, 245] }
    const meetDouble: Record<string, P> = { index: [244, 212], middle: [268, 210], ring: [306, 226], pinky: [330, 236] }
    const amount: Record<string, number> = { index: 0, middle: 0, ring: 0, pinky: 0 }
    const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas')
      canvas.width = 640
      canvas.height = 480
      const g = canvas.getContext('2d')!
      const limb = (points: P[], width: number) => {
        for (const [w, color] of [[width + 4, '#a86f52'], [width, '#e3a987']] as const) {
          g.lineWidth = w
          g.strokeStyle = color
          g.beginPath()
          points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
          g.stroke()
        }
        const [x, y] = points.at(-1)!
        g.fillStyle = '#eebba0'
        g.beginPath()
        g.arc(x, y, width * 0.32, 0, 7)
        g.fill()
      }
      const draw = () => {
        g.setTransform(1, 0, 0, 1, 0, 0)
        g.filter = 'none'
        g.fillStyle = '#56636e'
        g.fillRect(0, 0, 640, 480)
        if (window.fakePinch === null) return
        // Slightly soft and not filling the frame, like a real camera picture. The model needs both.
        const scale = 0.75
        const side = window.fakeMirror ? -scale : scale
        g.setTransform(side, 0, 0, scale, 320 - side * 320, 470 - scale * 470)
        g.filter = 'blur(1.5px)'
        g.lineCap = g.lineJoin = 'round'
        for (const n of names) {
          const goal = window.fakePinch!.split('+').includes(n) ? 1 : 0
          amount[n]! += Math.sign(goal - amount[n]!) * Math.min(0.34, Math.abs(goal - amount[n]!))
        }
        limb([[325, 600], [325, 400]], 90)
        g.fillStyle = '#e3a987'
        g.strokeStyle = '#a86f52'
        g.lineWidth = 3
        g.beginPath()
        g.moveTo(258, 245)
        g.quadraticCurveTo(325, 215, 395, 262)
        g.quadraticCurveTo(400, 350, 368, 420)
        g.lineTo(282, 420)
        g.quadraticCurveTo(258, 340, 258, 245)
        g.fill()
        g.stroke()
        let thumb = thumbOpen
        const pinching = names.filter((n) => amount[n]! > 0)
        const double = window.fakePinch!.includes('+')
        const place = double ? meetDouble : meet
        const center = (axis: 0 | 1) => pinching.reduce((sum, n) => sum + place[n]![axis], 0) / pinching.length
        for (const n of names) {
          const a = amount[n]!
          const f = base[n]!
          const m = place[n]!
          const bent: P[] = [f[0]!, [f[0]![0] - 14, f[0]![1] - 50], [(f[0]![0] + m[0]) / 2 - 18, f[0]![1] - 52], m]
          limb(f.map((p, i) => mix(p, bent[i]!, a)), 28)
          if (a > 0) {
            const t: P[] = [thumbOpen[0]!, [248, 325], mix([248, 325], [center(0), center(1)], 0.55), [center(0) - 2, center(1) + 8]]
            thumb = thumbOpen.map((p, i) => mix(p, t[i]!, a))
          }
        }
        limb(thumb, 32)
      }
      setInterval(draw, 1000 / 30)
      draw()
      return canvas.captureStream(30)
    }
  })
}
