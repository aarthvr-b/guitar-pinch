// Judging and scoring: which presses hit which notes, and what they are worth. Pure logic.
// All times are song times in milliseconds.
import type { ChartNote } from './chart'
import type { Finger } from './pinch'

/** How far a press may be from its note, either side. The edges still count. */
export const HIT_WINDOW_MS = 70
export const POINTS_PER_NOTE = 50
/** The multiplier rises by one each time the combo grows by this much. */
export const COMBO_STEP = 10
export const MAX_MULTIPLIER = 4

export type NoteState = 'waiting' | 'hit' | 'missed'
export type GameEvent =
  | { type: 'hit' | 'miss'; note: ChartNote }
  /** A press that hit no note. */
  | { type: 'stray'; finger: Finger }

/** One play of a chart. Report input in the order it happened. */
export class Game {
  score = 0
  combo = 0
  longestCombo = 0
  notesHit = 0
  private readonly states: NoteState[]
  /** Every note before this one has been judged. */
  private next = 0

  /** @param calibrationMs how late the player's presses arrive, which is taken off every input time */
  constructor(
    readonly notes: readonly ChartNote[],
    private readonly calibrationMs = 0,
  ) {
    this.states = notes.map(() => 'waiting')
  }

  get multiplier(): number {
    return Math.min(1 + Math.floor(this.combo / COMBO_STEP), MAX_MULTIPLIER)
  }

  stateOf(index: number): NoteState {
    return this.states[index]!
  }

  press(finger: Finger, inputTime: number): GameEvent[] {
    const events = this.completeUntil(inputTime)
    const time = inputTime - this.calibrationMs
    let match = this.next
    while (match < this.notes.length && !(this.notes[match]!.fingering === finger && time >= this.notes[match]!.time - HIT_WINDOW_MS)) match++
    // Notes whose window has passed are judged already, so only the start of the window needs checking.
    if (match === this.notes.length) {
      this.combo = 0
      return [...events, { type: 'stray', finger }]
    }
    // The player skipped these.
    while (this.next < match) events.push(this.miss())
    this.states[match] = 'hit'
    this.next++
    this.notesHit++
    this.combo++
    this.longestCombo = Math.max(this.longestCombo, this.combo)
    this.score += POINTS_PER_NOTE * this.multiplier
    return [...events, { type: 'hit', note: this.notes[match]! }]
  }

  /** Says that every press up to this time has been reported, so notes that can no longer be hit are missed. */
  completeUntil(inputTime: number): GameEvent[] {
    const events: GameEvent[] = []
    while (this.next < this.notes.length && this.notes[this.next]!.time + HIT_WINDOW_MS < inputTime - this.calibrationMs) events.push(this.miss())
    return events
  }

  private miss(): GameEvent {
    const note = this.notes[this.next]!
    this.states[this.next++] = 'missed'
    this.combo = 0
    return { type: 'miss', note }
  }
}
