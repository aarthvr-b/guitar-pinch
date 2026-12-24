import { el } from './dom'
import { fingersOf } from './fingering'
import { HandFigure, placeJoints } from './hand-figure'
import { HandInput, type HandFrame, type HandInputStatus } from './hand-input'
import { showInputStatus } from './input-status'
import { FINGERS, type Finger, type Hand, type Point } from './pinch'
import { Game, type GameEvent } from './game-rules'
import { drawLanes, type Mark } from './lanes'
import { LEAD_TIME } from './note-position'
import { soundAllowed } from './sound-permission'
import { loadSong, SongError, SongPlayer, type Song } from './song-player'

const PLAYING_HAND: Hand = 'right'
/** How long the hand may be out of view before the page asks for it. */
const NO_HAND_MS = 1000
/** The finger that presses the button on screen, so the player need not reach for the mouse. */
const BUTTON_FINGER: Finger = 'index'
/** How long a panel ignores pinches. After playing, one meant for the last note must not press its button. */
const BUTTON_DELAY_MS = { ready: 0, paused: 1000, finished: 1000 }
/** If the camera falls silent this long, the song clock decides which notes are missed. */
const NO_FRAMES_MS = 500
const DIFFICULTY = 'easy'
const SONG_URL = `${import.meta.env.BASE_URL}songs/ode-to-joy.json`

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const message = $('message')
const overlays = { ready: $('ready'), paused: $('paused'), finished: $('finished') }
const buttons = { ready: $('start'), paused: $('resume'), finished: $('again') }
const songPanel = $('song')
const progress = $<HTMLProgressElement>('progress')
const time = $('time')
const lanesCanvas = $<HTMLCanvasElement>('lanes')
const lanesContext = lanesCanvas.getContext('2d')!
const speedField = $('speed-field')
const speed = $<HTMLInputElement>('speed')
const handPanel = $('hand-panel')
const showHand = $('show-hand')
const handCanvas = $<HTMLCanvasElement>('hand')
const handContext = handCanvas.getContext('2d')!

const handFigure = new HandFigure()
const pinched = new Set<Finger>()
let hand: { joints: readonly Point[]; aspect: number } | null = null
let handLastSeen = 0
let inputStatus: HandInputStatus = { state: 'starting-camera' }

let song: Song | null = null
let songError: SongError | null = null
let player: SongPlayer | null = null
/** The song being played, or the last one that was. */
let game: Game | null = null
let marks: Mark[] = []
let lastFrameAt = 0
/** What the player is doing. "ready" waits for the start button. */
let phase: 'ready' | 'playing' | 'paused' | 'finished' = 'ready'
/** The panel with a button that is on screen, and since when. */
let panel: { name: keyof typeof buttons; since: number } | null = null
let canStartByPinch = false

const input = new HandInput($<HTMLVideoElement>('video'), { onFrame, onStatus, onReset })

function onFrame({ time, now, events, hands, aspect }: HandFrame): void {
  lastFrameAt = performance.now()
  // Null while the song stands still, so pinches made during a pause are not judged.
  const songTime = player?.toInputTime(time) ?? null
  for (const event of events) {
    if (event.hand !== PLAYING_HAND) continue
    if (event.type === 'press') {
      pinched.add(event.finger)
      if (songTime !== null) onGameEvents(game!.press(event.finger, songTime))
      if (event.finger === BUTTON_FINGER) pressPanelButton(event.time)
    } else {
      pinched.delete(event.finger)
    }
  }
  if (songTime !== null) onGameEvents(game!.completeUntil(songTime))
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
  inputStatus = status
  if (status.state === 'ready') handLastSeen = performance.now()
  showPhase()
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
  if (!hand) return handFigure.reset()
  const [w, h] = [width / scale, height / scale]
  handContext.setTransform(scale, 0, 0, scale, 0, 0)
  handFigure.draw(handContext, placeJoints(hand.joints, hand.aspect, w, h), [...pinched], w, h)
}

// ---- Song ----

/** Shows the one panel that matters now. Problems come first, then loading, then the song. */
function showPhase(): void {
  const inputReady = inputStatus.state === 'ready'
  if (songError) showSongError(songError)
  else if (inputReady && !song) message.replaceChildren(el('p', {}, 'Preparing the song.'))
  else showInputStatus(message, inputStatus)

  const name = inputReady && song && phase !== 'playing' ? phase : null
  for (const [key, overlay] of Object.entries(overlays)) overlay.hidden = key !== name
  if (name !== (panel?.name ?? null)) panel = name && { name, since: performance.now() }
  if ((name === 'ready' || name === 'finished') && speedField.parentElement !== overlays[name]) overlays[name].append(speedField)
  lanesCanvas.hidden = songPanel.hidden = phase !== 'playing' && phase !== 'paused'
  handPanel.hidden = !inputReady
  $<HTMLButtonElement>('pause').disabled = phase !== 'playing'
}

/** A pinch presses the button on screen, as a click would. */
function pressPanelButton(time: number): void {
  if (panel && canStartByPinch && time >= panel.since + BUTTON_DELAY_MS[panel.name]) buttons[panel.name].click()
}

function setCanStartByPinch(allowed: boolean): void {
  canStartByPinch = allowed
  for (const hint of document.querySelectorAll<HTMLElement>('.pinch-hint')) hint.hidden = !allowed
  $('sound-hint').hidden = allowed
}

/** From the first click on, the browser lets the page make sound whenever it likes. */
function onFirstClick(): void {
  if (navigator.userActivation?.hasBeenActive ?? true) setCanStartByPinch(true)
}

function showSongError({ message: text, details }: SongError): void {
  message.replaceChildren(
    el('p', {}, text),
    ...(details.length > 0 ? [el('ul', {}, ...details.map(({ where, problem }) => el('li', {}, `${where}: ${problem}`)))] : []),
    el('button', { type: 'button', onclick: () => void prepareSong() }, 'Try again'),
  )
}

async function prepareSong(): Promise<void> {
  songError = null
  showPhase()
  try {
    song = await loadSong(SONG_URL)
    $('ready-title').textContent = $('song-title').textContent = song.chart.title
  } catch (error) {
    songError = error instanceof SongError ? error : new SongError(`The song could not be prepared: ${errorText(error)}`)
  }
  showPhase()
}

async function startSong(): Promise<void> {
  if (!song || phase === 'playing') return
  const next = new SongPlayer(song.audio)
  player = next
  game = new Game(song.chart.difficulties[DIFFICULTY]!)
  marks = []
  showScore()
  phase = 'playing'
  progress.max = next.durationMs / 1000
  showPosition(next)
  showPhase()
  try {
    await next.start()
  } catch (error) {
    finishSong('ready')
    songError = new SongError(`The sound could not start: ${errorText(error)}`)
    showPhase()
  }
}

function setPaused(paused: boolean): void {
  if (!player || phase !== (paused ? 'playing' : 'paused')) return
  phase = paused ? 'paused' : 'playing'
  void (paused ? player.pause() : player.resume())
  showPosition(player)
  showPhase()
}

function finishSong(next: 'ready' | 'finished'): void {
  player?.stop()
  player = null
  phase = next
  showPhase()
}

function onGameEvents(events: readonly GameEvent[]): void {
  if (events.length === 0) return
  const at = performance.now()
  for (const event of events) {
    // A missed note turns grey, which needs no mark.
    if (event.type === 'hit') for (const finger of fingersOf(event.note.fingering)) marks.push({ type: 'hit', finger, at })
    else if (event.type === 'stray') marks.push({ type: 'stray', finger: event.finger, at })
  }
  marks = marks.slice(-FINGERS.length)
  showScore()
}

function showScore(): void {
  if (!game) return
  setText($('score'), game.score.toLocaleString('en'))
  setText($('combo'), String(game.combo))
  setText($('multiplier'), `${game.multiplier}x`)
  $('multiplier').classList.toggle('raised', game.multiplier > 1)
}

function showResults({ score, notesHit, notes, longestCombo }: Game): void {
  $('final-score').textContent = score.toLocaleString('en')
  $('final-hits').textContent = `${notesHit} of ${notes.length}`
  $('final-combo').textContent = String(longestCombo)
}

function showPosition(playing: SongPlayer): void {
  const position = Math.min(Math.max(playing.toSongTime(performance.now()), 0), playing.durationMs) / 1000
  progress.value = position
  setText(time, `${clockText(position)} / ${clockText(progress.max)}`)
}

/** Sizes a canvas to its place on the page, sharp on every display. */
function fitCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = Math.round(canvas.clientWidth * devicePixelRatio)
  canvas.height = Math.round(canvas.clientHeight * devicePixelRatio)
}

function drawSong(): void {
  if (!game || !player) return
  const now = performance.now()
  const scale = devicePixelRatio
  lanesContext.setTransform(scale, 0, 0, scale, 0, 0)
  drawLanes(
    lanesContext,
    { game, songTime: player.toSongTime(now), leadMs: speed.valueAsNumber * 1000, pinched, marks, now },
    lanesCanvas.width / scale,
    lanesCanvas.height / scale,
  )
}

function showSpeed(): void {
  const seconds = speed.valueAsNumber.toFixed(1)
  $('speed-value').textContent = `${seconds} s`
  speed.setAttribute('aria-valuetext', `Notes are visible for ${seconds} seconds`)
}

function clockText(seconds: number): string {
  const whole = Math.floor(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

function tick(): void {
  requestAnimationFrame(tick)
  if (!player) return
  player.sampleClock()
  showPosition(player)
  const now = performance.now()
  if (game && phase === 'playing' && now - lastFrameAt >= NO_FRAMES_MS) onGameEvents(game.completeUntil(player.toSongTime(now)))
  drawSong()
  if (game && player.toSongTime(now) >= player.durationMs) {
    game.completeUntil(Infinity)
    showResults(game)
    finishSong('finished')
  }
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** Avoids repeating an announcement to screen readers on every frame. */
function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text
}

new ResizeObserver(() => {
  fitCanvas(handCanvas)
  drawHand()
}).observe(handCanvas)
new ResizeObserver(() => {
  fitCanvas(lanesCanvas)
  drawSong()
}).observe(lanesCanvas)

Object.assign(speed, { min: LEAD_TIME.min, max: LEAD_TIME.max, step: 0.1, value: LEAD_TIME.default })
speed.addEventListener('input', showSpeed)
showSpeed()

$('start').addEventListener('click', () => void startSong())
$('again').addEventListener('click', () => void startSong())
$('pause').addEventListener('click', () => setPaused(true))
$('resume').addEventListener('click', () => setPaused(false))

for (const type of ['click', 'keyup']) document.addEventListener(type, onFirstClick)
// A click may come before the answer, so a "no" must not overrule it.
void soundAllowed().then((allowed) => setCanStartByPinch(allowed || canStartByPinch))

requestAnimationFrame(tick)
input.start()
void prepareSong()
