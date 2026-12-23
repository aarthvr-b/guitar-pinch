import type { Finger } from './pinch'

/** Clone Hero's colours, from index to pinky. */
export const LANE_COLORS: Readonly<Record<Finger, string>> = {
  index: '#22c55e',
  middle: '#ef4444',
  ring: '#facc15',
  pinky: '#3b82f6',
}
