// How far a note has fallen. Pure logic.

/** How long a note is visible before it reaches the hit line, in seconds. */
export const LEAD_TIME = { min: 0.6, max: 2.5, default: 1.5 }

/** 0 when the note appears, 1 on the hit line, and above 1 past it. */
export function notePosition(noteTime: number, songTime: number, leadMs: number): number {
  return 1 - (noteTime - songTime) / leadMs
}
