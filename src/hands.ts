import type { Hand, HandLandmarks, Point } from './pinch'

export type LabelledHand = { label: string; score: number; landmarks: readonly Point[] }

/** Two detections whose wrists are closer than this (fraction of the frame) are the same hand. */
const SAME_HAND_DISTANCE = 0.05

/**
 * Turns MediaPipe labels into at most one left and one right hand.
 * If both detections carry the same label, the less certain one is either a duplicate
 * (dropped) or mislabelled (given the other side).
 */
export function assignHands(detections: readonly LabelledHand[], swap: boolean): HandLandmarks[] {
  const [first, second] = [...detections].sort((a, b) => b.score - a.score)
  if (!first) return []
  const firstHand = toHand(first.label, swap)
  const result: HandLandmarks[] = [{ hand: firstHand, landmarks: first.landmarks }]
  if (!second) return result

  if (toHand(second.label, swap) === firstHand) {
    const a = first.landmarks[0]
    const b = second.landmarks[0]
    if (!a || !b || Math.hypot(a.x - b.x, a.y - b.y) < SAME_HAND_DISTANCE) return result
  }
  result.push({ hand: firstHand === 'left' ? 'right' : 'left', landmarks: second.landmarks })
  return result
}

function toHand(label: string, swap: boolean): Hand {
  return (label === 'Left') !== swap ? 'left' : 'right'
}
