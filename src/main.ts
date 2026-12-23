import { createTargets, fingersOf, NOTES, PROMPT_INTERVAL_MS, recordPress, scoreAccuracy, type Press, type Prompt, type Target } from './accuracy'
import { CameraError, listCameras, openCamera } from './camera'
import { assignHands } from './hands'
import { Metrics, watchDisplay } from './metrics'
import { Metronome } from './metronome'
import { DEFAULT_CONFIG, FINGERS, HANDS, PinchDetector, type Finger, type Hand, type HandLandmarks, type PinchEvent } from './pinch'
import { capitalize, el, formatMs, noteLabel, renderRun, runHeadline, runTitle, type HandChoice, type PromptChoice, type RatioSample, type Run } from './results'
import { BEAT_MS, BEATS, COUNT_IN_BEATS, scoreTiming } from './timing'
import { createTracker, HAND_CONNECTIONS, MEDIAPIPE_VERSION, type Tracker } from './tracker'

/** The first frames include shader compilation, so they would distort the statistics. */
const WARM_UP_FRAMES = 30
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

const detector = new PinchDetector()
const live = new Metrics(LIVE_WINDOW_FRAMES)
const runs: Run[] = []
let unexported = false
let tracker: Tracker | null = null
let trackerError = ''
let stream: MediaStream | null = null
let warmUp = WARM_UP_FRAMES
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
      lights[hand][finger].box.classList.toggle('target', target?.hand === hand && fingersOf(target.note).includes(finger))
    }
  }
}

// ---- Frame loop ----

function onFrame(now: number, metadata: VideoFrameCallbackMetadata): void {
  // Registered before the blocking work. The browser then hands over the newest frame, never a backlog.
  video.requestVideoFrameCallback(onFrame)
  if (!tracker || !video.videoWidth) return

  const captureTime = validCaptureTime(metadata.captureTime, now)
  const frameTime = captureTime ?? now

  const modelStart = performance.now()
  const detections = tracker.detect(video, now)
  const modelMs = performance.now() - modelStart

  const hands = assignHands(detections, swap.checked)
  const wasVisible = HANDS.map((hand) => detector.ratios(hand) !== null)
  const events = detector.update(hands, video.videoWidth / video.videoHeight, frameTime)
  for (const event of events) {
    lights[event.hand][event.finger].box.classList.toggle('on', event.type === 'press')
    if (event.type === 'press') session?.onPress(event)
  }
  const frameToResultMs = performance.now() - frameTime

  if (warmUp > 0) {
    warmUp--
  } else {
    const sample = {
      now,
      presentedFrames: metadata.presentedFrames,
      captureToCallbackMs: captureTime === null ? null : now - captureTime,
      modelMs,
      frameToResultMs,
    }
    live.addFrame(sample)
    session?.metrics.addFrame(sample)
  }

  HANDS.forEach((hand, i) => {
    const ratios = detector.ratios(hand)
    for (const finger of FINGERS) lights[hand][finger].ratio.textContent = ratios ? ratios[finger].toFixed(2) : '-'
    if (!session) return
    if (ratios) {
      const [index, middle, ring, pinky] = FINGERS.map((f) => round(ratios[f], 3)) as [number, number, number, number]
      session.trace.push([round(frameTime, 1), hand, index, middle, ring, pinky])
    } else if (wasVisible[i]) {
      session.handLosses++
    }
  })
  if (hands.length > 0) lastHandSeen = now
  hint.hidden = now - lastHandSeen < NO_HAND_HINT_MS
  hint.textContent = 'No hand visible. Hold your palm up to the camera.'
  drawHands(hands)
}

/** Capture times on another clock would corrupt every measurement, so implausible ones are rejected. */
function validCaptureTime(captureTime: number | undefined, now: number): number | null {
  if (captureTime === undefined || !Number.isFinite(captureTime)) return null
  const age = now - captureTime
  return age > -50 && age < 1000 ? captureTime : null
}

function drawHands(hands: readonly HandLandmarks[]): void {
  const { videoWidth: width, videoHeight: height } = video
  if (overlay.width !== width || overlay.height !== height) Object.assign(overlay, { width, height })
  canvas.clearRect(0, 0, width, height)
  canvas.lineWidth = height / 200
  for (const { hand, landmarks } of hands) {
    canvas.strokeStyle = canvas.fillStyle = hand === 'left' ? '#38bdf8' : '#fb923c'
    canvas.beginPath()
    for (const { start, end } of HAND_CONNECTIONS) {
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
  const targets = createTargets(testedHands(), promptChoice === 'mixed' ? NOTES : FINGERS)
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
        showPrompt(`${capitalize(next.hand)} ${noteLabel(next.note)}`, `${prompts.length} of ${targets.length}`)
      } else if (!next && now >= prompts.at(-1)!.time + PROMPT_INTERVAL_MS + GRACE_MS) {
        finish({ ...runBase(startedAt), test: 'accuracy', prompts: promptChoice, result: scoreAccuracy(prompts, presses) })
      }
    },
    stop() {},
  })
}

async function startTiming(): Promise<void> {
  const startedAt = new Date().toISOString()
  const input = timingInput.value as 'pinch' | 'space'
  const hands = testedHands()
  const metronome = new Metronome()
  const hits: number[] = []
  const onKey = (event: KeyboardEvent) => {
    if (event.code !== 'Space') return
    event.preventDefault()
    if (!event.repeat && input === 'space') hits.push(event.timeStamp)
  }
  let ready = false
  window.addEventListener('keydown', onKey)

  const current = begin(buttons.timing, {
    onPress(press) {
      if (input === 'pinch' && press.finger === 'index' && hands.includes(press.hand)) hits.push(press.time)
    },
    tick(now) {
      if (!ready) return
      metronome.sampleClock()
      const firstBeat = metronome.firstBeatTime()
      const beat = Math.floor((now - firstBeat) / BEAT_MS)
      const action = input === 'space' ? 'Press space' : 'Pinch index to thumb'
      if (beat < 0) showPrompt(String(Math.max(1, COUNT_IN_BEATS + beat + 1)), `Count-in. ${action} on each low click`)
      else showPrompt(action, `Beat ${Math.min(beat + 1, BEATS)} of ${BEATS}`)
      if (now >= firstBeat + (BEATS - 0.5) * BEAT_MS + GRACE_MS) {
        finish({
          ...runBase(startedAt),
          test: 'timing',
          input,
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
  updateControls(button)
  window.scrollTo({ top: 0 })
  return session
}

function end(): void {
  session?.stop()
  session = null
  promptBox.hidden = true
  showTarget(null)
  updateControls(buttons.freePlay)
}

function runBase(startedAt: string) {
  const track = stream?.getVideoTracks()[0]
  return {
    startedAt,
    hands: handsSelect.value as HandChoice,
    detection: { ...detector.config, swapHands: swap.checked },
    camera: track ? { label: track.label, settings: track.getSettings() } : null,
    delegate: tracker?.delegate ?? null,
    performance: session!.metrics.summary(),
    handLosses: session!.handLosses,
    ratioTrace: session!.trace,
  }
}

function finish(run: Run): void {
  end()
  runs.push(run)
  unexported = true
  updateControls(buttons.freePlay)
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
    schemaVersion: 2,
    app: 'pinch-test-browser',
    exportedAt: new Date().toISOString(),
    userAgent: navigator.userAgent,
    model: { library: '@mediapipe/tasks-vision', version: MEDIAPIPE_VERSION, warmUpFramesExcluded: WARM_UP_FRAMES },
    ratioTraceColumns: ['frameTimeMs', 'hand', ...FINGERS],
    runs,
  }
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  el('a', { href: url, download: `pinch-test-${data.exportedAt.replace(/[:.]/g, '-')}.json` }).click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  unexported = false
}

// ---- Controls and stats ----

function updateControls(activeButton: HTMLButtonElement): void {
  for (const button of [buttons.freePlay, buttons.accuracy, buttons.timing]) {
    button.setAttribute('aria-pressed', String(button === activeButton))
  }
  const running = session !== null
  const cameraReady = tracker !== null && stream !== null
  buttons.accuracy.disabled = running || !cameraReady
  // The space bar baseline needs no camera.
  buttons.timing.disabled = running || (timingInput.value === 'pinch' && !cameraReady)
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
  detector.config = {
    press: pressSlider.valueAsNumber,
    release: releaseSlider.valueAsNumber,
    doubles: doubles.checked,
    second: secondSlider.valueAsNumber,
    smoothing: smoothing.checked,
  }
  $('press-value').textContent = detector.config.press.toFixed(2)
  $('second-value').textContent = detector.config.second.toFixed(2)
  $('release-value').textContent = detector.config.release.toFixed(2)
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
  const settings = stream?.getVideoTracks()[0]?.getSettings()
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
  set('Model runs on', tracker?.delegate ?? '-')
}

// ---- Start-up ----

function showMessage(text: string, retry?: () => void): void {
  message.replaceChildren()
  if (!text) return
  message.append(el('p', {}, text))
  if (retry) message.append(el('button', { type: 'button', onclick: retry }, 'Try again'))
}

function clearHands(): void {
  const events = detector.update([], 1, performance.now())
  for (const { hand, finger } of events) lights[hand][finger].box.classList.remove('on')
  for (const hand of HANDS) for (const finger of FINGERS) lights[hand][finger].ratio.textContent = '-'
  canvas.clearRect(0, 0, overlay.width, overlay.height)
  hint.hidden = true
}

async function startCamera(): Promise<void> {
  stream?.getTracks().forEach((track) => track.stop())
  stream = null
  clearHands()
  updateControls(buttons.freePlay)
  showMessage('Starting the camera. Allow access if the browser asks.')
  try {
    const [width, height] = resolutionSelect.value.split('x').map(Number) as [number, number]
    const opened = await openCamera(cameraSelect.value, { width, height })
    const track = opened.getVideoTracks()[0]!
    track.addEventListener('ended', () => {
      end()
      stream = null
      clearHands()
      updateControls(buttons.freePlay)
      showMessage('The camera was disconnected.', () => void startCamera())
    })
    video.srcObject = opened
    await video.play()
    stream = opened
    lastHandSeen = performance.now()
    const cameras = await listCameras()
    cameraSelect.replaceChildren(...cameras.map((c, i) => el('option', { value: c.deviceId }, c.label || `Camera ${i + 1}`)))
    cameraSelect.value = track.getSettings().deviceId ?? ''
    showTrackerStatus()
  } catch (error) {
    // Forget the choice, so retrying can fall back to any working camera.
    cameraSelect.replaceChildren()
    showMessage(error instanceof CameraError ? error.message : `The camera could not start: ${errorText(error)}`, () => void startCamera())
  }
  updateControls(buttons.freePlay)
}

async function loadTracker(): Promise<void> {
  try {
    tracker = await createTracker()
    lastHandSeen = performance.now()
    updateControls(buttons.freePlay)
  } catch (error) {
    trackerError = `The hand model could not load: ${errorText(error)}`
  }
  if (stream) showTrackerStatus()
}

/** Shown once the camera works. Until then, camera messages take priority. */
function showTrackerStatus(): void {
  if (trackerError) showMessage(trackerError, () => location.reload())
  else showMessage(tracker ? '' : 'Loading the hand model.')
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error))
const round = (value: number, digits: number) => Number(value.toFixed(digits))

buttons.freePlay.addEventListener('click', end)
buttons.accuracy.addEventListener('click', startAccuracy)
buttons.timing.addEventListener('click', () => void startTiming())
buttons.export.addEventListener('click', exportResults)
timingInput.addEventListener('change', () => updateControls(buttons.freePlay))
cameraSelect.addEventListener('change', () => void startCamera())
resolutionSelect.addEventListener('change', () => void startCamera())
for (const input of [pressSlider, releaseSlider, secondSlider, doubles, smoothing]) input.addEventListener('input', () => updateDetection(input))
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
updateControls(buttons.freePlay)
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
if ('requestVideoFrameCallback' in video) {
  video.requestVideoFrameCallback(onFrame)
  void Promise.all([startCamera(), loadTracker()])
} else {
  showMessage('This browser is too old for the test. Use a current version of Chrome or Safari.')
}
