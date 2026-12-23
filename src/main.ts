import { createTargets, PROMPT_INTERVAL_MS, recordPress, scoreAccuracy, type Press, type Prompt, type Target } from './accuracy'
import { FINGERINGS, fingersOf } from './fingering'
import { HandInput, WARM_UP_FRAMES, type CameraChoice, type HandFrame, type HandInputStatus } from './hand-input'
import { HAND_CONNECTIONS } from './hands'
import { Metrics, watchDisplay } from './metrics'
import { Metronome } from './metronome'
import { DEFAULT_CONFIG, FINGERS, HANDS, type Finger, type Hand, type HandLandmarks, type PinchEvent } from './pinch'
import { capitalize, el, fingeringLabel, formatMs, renderRun, runHeadline, runTitle, type HandChoice, type PromptChoice, type RatioSample, type Run } from './results'
import { BEAT_MS, BEATS, COUNT_IN_BEATS, scoreTiming } from './timing'
import { MEDIAPIPE_VERSION } from './tracker'

const LIVE_WINDOW_FRAMES = 300
const COUNTDOWN_MS = 3000
/** Time after a test for the last frames to come through the camera and model. */
const GRACE_MS = 500
const NO_HAND_HINT_MS = 1000

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const video = $<HTMLVideoElement>('video')
const overlay = $<HTMLCanvasElement>('overlay')
const canvas = overlay.getContext('2d')!
const promptBox = $('prompt')
const message = $('message')
const hint = $('hint')
const handsSelect = $<HTMLSelectElement>('hands')
const promptsSelect = $<HTMLSelectElement>('prompts')
const timingInput = $<HTMLSelectElement>('timing-input')
const cameraSelect = $<HTMLSelectElement>('camera')
const resolutionSelect = $<HTMLSelectElement>('resolution')
const pressSlider = $<HTMLInputElement>('press')
const releaseSlider = $<HTMLInputElement>('release')
const secondSlider = $<HTMLInputElement>('second')
const doubles = $<HTMLInputElement>('doubles')
const smoothing = $<HTMLInputElement>('smoothing')
const swap = $<HTMLInputElement>('swap')
const buttons = {
  freePlay: $<HTMLButtonElement>('free-play'),
  accuracy: $<HTMLButtonElement>('accuracy'),
  timing: $<HTMLButtonElement>('timing'),
  export: $<HTMLButtonElement>('export'),
}

const input = new HandInput(video, { onFrame, onStatus, onReset })
const live = new Metrics(LIVE_WINDOW_FRAMES)
const runs: Run[] = []
let unexported = false
let inputState: HandInputStatus['state'] = 'starting-camera'
/** The camera shown as chosen in the device list. */
let listedTrack: MediaStreamTrack | null = null
let lastHandSeen = 0

/** The test in progress. Null means free play. */
type Session = {
  metrics: Metrics
  trace: RatioSample[]
  handLosses: number
  onPress(event: PinchEvent): void
  tick(now: number): void
  stop(): void
}
let session: Session | null = null

// ---- Lights ----

const lights = {} as Record<Hand, Record<Finger, { box: HTMLElement; ratio: HTMLElement }>>
for (const hand of HANDS) {
  lights[hand] = {} as (typeof lights)[Hand]
  const row = el('div', { className: 'hand-lights' })
  // Same order as the fingers in the mirrored picture, palms facing the camera.
  for (const finger of hand === 'left' ? [...FINGERS].reverse() : FINGERS) {
    const ratio = el('small', {}, '-')
    const box = el('div', { className: 'light', id: `light-${hand}-${finger}` }, capitalize(finger), ratio)
    lights[hand][finger] = { box, ratio }
    row.append(box)
  }
  $('lights').append(el('div', {}, el('div', { className: 'hand-title' }, `${capitalize(hand)} hand`), row))
}

function showTarget(target: Target | null): void {
  for (const hand of HANDS) {
    for (const finger of FINGERS) {
      lights[hand][finger].box.classList.toggle('target', target?.hand === hand && fingersOf(target.fingering).includes(finger))
    }
  }
}

// ---- Frame loop ----

function onFrame({ time, now, events, hands, ratios, lost, sample }: HandFrame): void {
  for (const event of events) {
    lights[event.hand][event.finger].box.classList.toggle('on', event.type === 'press')
    if (event.type === 'press') session?.onPress(event)
  }
  if (sample) {
    live.addFrame(sample)
    session?.metrics.addFrame(sample)
  }
  for (const hand of HANDS) {
    const own = ratios[hand]
    for (const finger of FINGERS) lights[hand][finger].ratio.textContent = own ? own[finger].toFixed(2) : '-'
    if (!session || !own) continue
    const [index, middle, ring, pinky] = FINGERS.map((f) => round(own[f], 3)) as [number, number, number, number]
    session.trace.push([round(time, 1), hand, index, middle, ring, pinky])
  }
  if (session) session.handLosses += lost.length

  if (hands.length > 0) lastHandSeen = now
  hint.hidden = now - lastHandSeen < NO_HAND_HINT_MS
  hint.textContent = 'No hand visible. Hold your palm up to the camera.'
  drawHands(hands)
}

function drawHands(hands: readonly HandLandmarks[]): void {
  const { videoWidth: width, videoHeight: height } = video
  if (overlay.width !== width || overlay.height !== height) Object.assign(overlay, { width, height })
  canvas.clearRect(0, 0, width, height)
  canvas.lineWidth = height / 200
  for (const { hand, landmarks } of hands) {
    canvas.strokeStyle = canvas.fillStyle = hand === 'left' ? '#38bdf8' : '#fb923c'
    canvas.beginPath()
    for (const [start, end] of HAND_CONNECTIONS) {
      canvas.moveTo(landmarks[start]!.x * width, landmarks[start]!.y * height)
      canvas.lineTo(landmarks[end]!.x * width, landmarks[end]!.y * height)
    }
    canvas.stroke()
    for (const point of landmarks) {
      canvas.beginPath()
      canvas.arc(point.x * width, point.y * height, height / 120, 0, 2 * Math.PI)
      canvas.fill()
    }
  }
}

// ---- Tests ----

function testedHands(): Hand[] {
  const choice = handsSelect.value as HandChoice
  return choice === 'both' ? [...HANDS] : [choice]
}

function startAccuracy(): void {
  const startedAt = new Date().toISOString()
  const promptChoice = promptsSelect.value as PromptChoice
  const targets = createTargets(testedHands(), promptChoice === 'mixed' ? FINGERINGS : FINGERS)
  const firstPrompt = performance.now() + COUNTDOWN_MS
  const prompts: Prompt[] = []
  const presses: Press[] = []

  begin(buttons.accuracy, {
    onPress: (event) => recordPress(presses, event),
    tick(now) {
      if (now < firstPrompt) {
        showPrompt(String(Math.ceil((firstPrompt - now) / 1000)), 'Hands open, get ready')
        return
      }
      const next = targets[prompts.length]
      if (next && now >= firstPrompt + prompts.length * PROMPT_INTERVAL_MS) {
        prompts.push({ ...next, time: now })
        showTarget(next)
        showPrompt(`${capitalize(next.hand)} ${fingeringLabel(next.fingering)}`, `${prompts.length} of ${targets.length}`)
      } else if (!next && now >= prompts.at(-1)!.time + PROMPT_INTERVAL_MS + GRACE_MS) {
        finish({ ...runBase(startedAt), test: 'accuracy', prompts: promptChoice, result: scoreAccuracy(prompts, presses) })
      }
    },
    stop() {},
  })
}

async function startTiming(): Promise<void> {
  const startedAt = new Date().toISOString()
  const timedInput = timingInput.value as 'pinch' | 'space'
  const hands = testedHands()
  const metronome = new Metronome()
  const hits: number[] = []
  const onKey = (event: KeyboardEvent) => {
    if (event.code !== 'Space') return
    event.preventDefault()
    if (!event.repeat && timedInput === 'space') hits.push(event.timeStamp)
  }
  let ready = false
  window.addEventListener('keydown', onKey)

  const current = begin(buttons.timing, {
    onPress(press) {
      if (timedInput === 'pinch' && press.finger === 'index' && hands.includes(press.hand)) hits.push(press.time)
    },
    tick(now) {
      if (!ready) return
      metronome.sampleClock()
      const firstBeat = metronome.firstBeatTime()
      const beat = Math.floor((now - firstBeat) / BEAT_MS)
      const action = timedInput === 'space' ? 'Press space' : 'Pinch index to thumb'
      if (beat < 0) showPrompt(String(Math.max(1, COUNT_IN_BEATS + beat + 1)), `Count-in. ${action} on each low click`)
      else showPrompt(action, `Beat ${Math.min(beat + 1, BEATS)} of ${BEATS}`)
      if (now >= firstBeat + (BEATS - 0.5) * BEAT_MS + GRACE_MS) {
        finish({
          ...runBase(startedAt),
          test: 'timing',
          input: timedInput,
          audioOutputLatencyMs: metronome.outputLatencyMs(),
          result: scoreTiming(firstBeat, hits),
        })
      }
    },
    stop() {
      window.removeEventListener('keydown', onKey)
      metronome.stop()
    },
  })
  try {
    await metronome.start()
    ready = true
  } catch (error) {
    if (session !== current) return // cancelled while starting
    end()
    $('results').replaceChildren(el('p', { className: 'fail' }, `Audio could not start: ${errorText(error)}`))
  }
}

function begin(button: HTMLButtonElement, test: Pick<Session, 'onPress' | 'tick' | 'stop'>): Session {
  end()
  $('results').replaceChildren()
  session = { ...test, metrics: new Metrics(), trace: [], handLosses: 0 }
  button.blur() // so the space bar cannot click it
  activeButton = button
  updateControls()
  window.scrollTo({ top: 0 })
  return session
}

function end(): void {
  session?.stop()
  session = null
  promptBox.hidden = true
  showTarget(null)
  activeButton = buttons.freePlay
  updateControls()
}

function runBase(startedAt: string) {
  const { track } = input
  return {
    startedAt,
    hands: handsSelect.value as HandChoice,
    detection: { ...input.config, swapHands: input.swapHands },
    camera: track ? { label: track.label, settings: track.getSettings() } : null,
    delegate: input.delegate,
    performance: session!.metrics.summary(),
    handLosses: session!.handLosses,
    ratioTrace: session!.trace,
  }
}

function finish(run: Run): void {
  end()
  runs.push(run)
  unexported = true
  updateControls()
  $('runs').append(el('li', {}, runTitle(run), el('br'), runHeadline(run)))
  $('results').replaceChildren(renderRun(run, runs))
  $('results').scrollIntoView({ block: 'nearest' })
}

function showPrompt(title: string, detail: string): void {
  const key = `${title}|${detail}`
  if (promptBox.hidden || promptBox.dataset.key !== key) {
    promptBox.dataset.key = key
    promptBox.replaceChildren(el('strong', {}, title), el('span', {}, detail))
    promptBox.hidden = false
  }
}

function exportResults(): void {
  const data = {
    schemaVersion: 3,
    app: 'pinch-test-browser',
    exportedAt: new Date().toISOString(),
    userAgent: navigator.userAgent,
    model: { library: '@mediapipe/tasks-vision', version: MEDIAPIPE_VERSION, thread: 'worker', warmUpFramesExcluded: WARM_UP_FRAMES },
    ratioTraceColumns: ['frameTimeMs', 'hand', ...FINGERS],
    runs,
  }
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  el('a', { href: url, download: `pinch-test-${data.exportedAt.replace(/[:.]/g, '-')}.json` }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  unexported = false
}

// ---- Controls and stats ----

/** The button of what is running now. */
let activeButton = buttons.freePlay

function updateControls(): void {
  for (const button of [buttons.freePlay, buttons.accuracy, buttons.timing]) {
    button.setAttribute('aria-pressed', String(button === activeButton))
  }
  const running = session !== null
  buttons.accuracy.disabled = running || !input.ready
  // The space bar baseline needs no camera.
  buttons.timing.disabled = running || (timingInput.value === 'pinch' && !input.ready)
  buttons.export.disabled = running || runs.length === 0
  // Settings must stay constant within a run.
  for (const control of [handsSelect, promptsSelect, timingInput, cameraSelect, resolutionSelect, pressSlider, releaseSlider, doubles, smoothing, swap]) {
    control.disabled = running
  }
  secondSlider.disabled = running || !doubles.checked
}

function updateDetection(changed?: HTMLInputElement): void {
  const gap = 0.02
  // Releasing must always take a wider opening than pressing.
  for (const slider of [pressSlider, secondSlider]) {
    if (releaseSlider.valueAsNumber >= slider.valueAsNumber + gap) continue
    if (changed === releaseSlider) slider.valueAsNumber = releaseSlider.valueAsNumber - gap
    else releaseSlider.valueAsNumber = slider.valueAsNumber + gap
  }
  secondSlider.disabled = !doubles.checked
  input.config = {
    press: pressSlider.valueAsNumber,
    release: releaseSlider.valueAsNumber,
    doubles: doubles.checked,
    second: secondSlider.valueAsNumber,
    smoothing: smoothing.checked,
  }
  $('press-value').textContent = input.config.press.toFixed(2)
  $('second-value').textContent = input.config.second.toFixed(2)
  $('release-value').textContent = input.config.release.toFixed(2)
}

const statCells = Object.fromEntries(
  ['Camera fps', 'Camera mode', 'Model time median', 'Model time p95', 'Frame to result median', 'Frame to result p95',
    'Dropped camera frames', 'Dropped display frames', 'Frame time source', 'Model runs on'].map((name) => {
    const cell = el('dd', {}, '-')
    $('stats').append(el('div', {}, el('dt', {}, name), cell))
    return [name, cell]
  }),
)

function updateStats(): void {
  const s = live.summary()
  const settings = input.track?.getSettings()
  const set = (name: string, value: string) => (statCells[name]!.textContent = value)
  set('Camera fps', s.cameraFps?.toFixed(1) ?? '-')
  set('Camera mode', settings ? `${settings.width} x ${settings.height} @ ${Math.round(settings.frameRate ?? 0)}` : '-')
  set('Model time median', formatMs(s.modelMs.median, 1))
  set('Model time p95', formatMs(s.modelMs.p95, 1))
  set('Frame to result median', formatMs(s.frameToResultMs.median, 1))
  set('Frame to result p95', formatMs(s.frameToResultMs.p95, 1))
  set('Dropped camera frames', String(s.droppedCameraFrames))
  set('Dropped display frames', String(s.droppedDisplayFrames))
  set('Frame time source', { captureTime: 'capture time', callbackNow: 'callback', mixed: 'mixed' }[s.timestampSource ?? 'mixed'])
  if (s.timestampSource === null) set('Frame time source', '-')
  set('Model runs on', input.delegate ? `${input.delegate}, in a worker` : '-')
}

// ---- Start-up ----

function showMessage(text: string, retry?: () => void): void {
  message.replaceChildren()
  if (!text) return
  message.append(el('p', {}, text))
  if (retry) message.append(el('button', { type: 'button', onclick: retry }, 'Try again'))
}

function onReset(releases: readonly PinchEvent[]): void {
  for (const { hand, finger } of releases) lights[hand][finger].box.classList.remove('on')
  for (const hand of HANDS) for (const finger of FINGERS) lights[hand][finger].ratio.textContent = '-'
  canvas.clearRect(0, 0, overlay.width, overlay.height)
  hint.hidden = true
}

function onStatus(status: HandInputStatus): void {
  const cameraWasOpen = inputState === 'ready' || inputState === 'loading-model'
  inputState = status.state
  if (status.state === 'error') {
    if (cameraWasOpen) end()
    // The listed devices may be gone, so the next start picks any working camera.
    if (!input.track) cameraSelect.replaceChildren()
    showMessage(status.message, status.retry)
  } else {
    showMessage({
      'starting-camera': 'Starting the camera. Allow access if the browser asks.',
      'loading-model': 'Loading the hand model.',
      ready: '',
    }[status.state])
  }
  if (status.state === 'ready') lastHandSeen = performance.now()
  listCameraDevices()
  updateControls()
}

function listCameraDevices(): void {
  if (input.track === listedTrack) return
  listedTrack = input.track
  if (!listedTrack) return
  cameraSelect.replaceChildren(...input.cameras.map((c, i) => el('option', { value: c.deviceId }, c.label || `Camera ${i + 1}`)))
  cameraSelect.value = listedTrack.getSettings().deviceId ?? ''
}

function chosenCamera(): CameraChoice {
  const [width, height] = resolutionSelect.value.split('x').map(Number) as [number, number]
  return { deviceId: cameraSelect.value, size: { width, height } }
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error))
const round = (value: number, digits: number) => Number(value.toFixed(digits))

buttons.freePlay.addEventListener('click', end)
buttons.accuracy.addEventListener('click', startAccuracy)
buttons.timing.addEventListener('click', () => void startTiming())
buttons.export.addEventListener('click', exportResults)
timingInput.addEventListener('change', () => updateControls())
cameraSelect.addEventListener('change', () => void input.useCamera(chosenCamera()))
resolutionSelect.addEventListener('change', () => void input.useCamera(chosenCamera()))
for (const control of [pressSlider, releaseSlider, secondSlider, doubles, smoothing]) control.addEventListener('input', () => updateDetection(control))
swap.addEventListener('input', () => { input.swapHands = swap.checked })
document.addEventListener('visibilitychange', () => {
  if (!document.hidden || !session) return
  end()
  $('results').replaceChildren(el('p', {}, 'Test cancelled because the page was hidden. Keep this tab in front and start again.'))
})
window.addEventListener('beforeunload', (event) => {
  if (unexported) event.preventDefault()
})

pressSlider.valueAsNumber = DEFAULT_CONFIG.press
secondSlider.valueAsNumber = DEFAULT_CONFIG.second
doubles.checked = DEFAULT_CONFIG.doubles
releaseSlider.valueAsNumber = DEFAULT_CONFIG.release
updateDetection()
updateControls()
updateStats()
setInterval(updateStats, 500)
watchDisplay((count) => {
  live.addDroppedDisplayFrames(count)
  session?.metrics.addDroppedDisplayFrames(count)
})
const tick = (now: number) => {
  session?.tick(now)
  requestAnimationFrame(tick)
}
requestAnimationFrame(tick)
input.swapHands = swap.checked
input.start(chosenCamera())
