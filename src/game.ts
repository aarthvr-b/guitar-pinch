import { drawHandFigure, placeJoints } from './hand-figure'
import { HandInput, type HandFrame, type HandInputStatus } from './hand-input'
import { showInputStatus } from './input-status'
import type { Finger, Hand, Point } from './pinch'

const PLAYING_HAND: Hand = 'right'
/** How long the hand may be out of view before the page asks for it. */
const NO_HAND_MS = 1000

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const message = $('message')
const ready = $('ready')
const handPanel = $('hand-panel')
const showHand = $('show-hand')
const handCanvas = $<HTMLCanvasElement>('hand')
const handContext = handCanvas.getContext('2d')!

const pinched = new Set<Finger>()
let hand: { joints: readonly Point[]; aspect: number } | null = null
let handLastSeen = 0

const input = new HandInput($<HTMLVideoElement>('video'), { onFrame, onStatus, onReset })

function onFrame({ now, events, hands, aspect }: HandFrame): void {
  for (const event of events) {
    if (event.hand !== PLAYING_HAND) continue
    if (event.type === 'press') pinched.add(event.finger)
    else pinched.delete(event.finger)
  }
  const own = hands.find((h) => h.hand === PLAYING_HAND)
  if (own) {
    hand = { joints: own.landmarks, aspect }
    handLastSeen = now
  }
  // A briefly lost hand stays where it was, so the figure does not flicker.
  const missing = now - handLastSeen >= NO_HAND_MS
  if (missing) hand = null
  showHand.hidden = !missing
  if (missing) setText(showHand, hands.length > 0 ? 'Show your right hand' : 'Show your hand')
  drawHand()
}

function onStatus(status: HandInputStatus): void {
  showInputStatus(message, status)
  ready.hidden = handPanel.hidden = status.state !== 'ready'
  if (status.state === 'ready') handLastSeen = performance.now()
}

function onReset(): void {
  pinched.clear()
  hand = null
  showHand.hidden = true
  drawHand()
}

function drawHand(): void {
  const { width, height } = handCanvas
  const scale = devicePixelRatio
  handContext.setTransform(1, 0, 0, 1, 0, 0)
  handContext.clearRect(0, 0, width, height)
  if (!hand) return
  handContext.setTransform(scale, 0, 0, scale, 0, 0)
  drawHandFigure(handContext, placeJoints(hand.joints, hand.aspect, width / scale, height / scale), [...pinched])
}

/** Avoids repeating an announcement to screen readers on every frame. */
function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text
}

new ResizeObserver(() => {
  handCanvas.width = Math.round(handCanvas.clientWidth * devicePixelRatio)
  handCanvas.height = Math.round(handCanvas.clientHeight * devicePixelRatio)
  drawHand()
}).observe(handCanvas)

input.start()
