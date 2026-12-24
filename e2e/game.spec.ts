import { expect, test, type Page } from '@playwright/test'
import { useFakeHand } from './fake-hand'

const COLORS = { index: [34, 197, 94], middle: [239, 68, 68], ring: [250, 204, 21], pinky: [59, 130, 246] } as const

/** How many pixels of the hand figure have exactly this colour, or are painted at all. */
function pixels(page: Page, color: readonly number[] | 'any'): Promise<number> {
  return page.locator('#hand').evaluate((element, wanted) => {
    const canvas = element as HTMLCanvasElement
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
    let count = 0
    for (let i = 0; i < data.length; i += 4) {
      if (wanted === 'any' ? data[i + 3]! > 128 : wanted.every((value, n) => data[i + n] === value)) count++
    }
    return count
  }, color)
}
const lit = async (page: Page) => {
  const found: string[] = []
  for (const [finger, color] of Object.entries(COLORS)) if ((await pixels(page, color)) > 20) found.push(finger)
  return found.join('+')
}

async function openGame(page: Page, hand: 'left' | 'right' = 'right'): Promise<void> {
  await useFakeHand(page)
  await page.addInitScript((mirror) => { window.fakeMirror = mirror }, hand === 'right')
  await page.goto('/game.html')
  await expect(page.locator('#ready')).toBeVisible({ timeout: 30_000 })
}

test('the hand figure follows the hand, and each pinch lights its fingertips', async ({ page }) => {
  await openGame(page)
  await expect.poll(() => pixels(page, 'any')).toBeGreaterThan(1000)
  await page.screenshot({ path: 'test-results/game-open-hand.png' })
  for (const pinch of ['index', 'middle', 'ring', 'pinky', 'index+middle', 'ring+pinky'] as const) {
    await page.evaluate((p) => { window.fakePinch = p }, pinch)
    await expect.poll(() => lit(page)).toBe(pinch)
    await page.waitForTimeout(150) // let the drawn hand settle for the picture
    await page.locator('.hand').screenshot({ path: `test-results/game-hand-${pinch}.png` })
    await page.evaluate(() => { window.fakePinch = 'none' })
    await expect.poll(() => lit(page)).toBe('')
  }

  await page.evaluate(() => { window.fakePinch = null })
  await expect(page.locator('#show-hand')).toHaveText('Show your hand')
  await expect(page.locator('#show-hand')).toBeVisible()
  expect(await pixels(page, 'any')).toBe(0)
  await page.screenshot({ path: 'test-results/game-no-hand.png' })
  await page.evaluate(() => { window.fakePinch = 'none' })
  await expect(page.locator('#show-hand')).toBeHidden()
  await expect.poll(() => pixels(page, 'any')).toBeGreaterThan(1000)

  for (const [width, height] of [[1024, 640], [1920, 1080], [600, 800]] as const) {
    await page.setViewportSize({ width, height })
    await expect.poll(() => pixels(page, 'any')).toBeGreaterThan(500)
    await page.screenshot({ path: `test-results/game-${width}x${height}.png` })
  }
})

test('a left hand is not used', async ({ page }) => {
  await openGame(page, 'left')
  await expect(page.locator('#show-hand')).toHaveText('Show your right hand')
  await page.evaluate(() => { window.fakePinch = 'index' })
  await page.waitForTimeout(500)
  expect(await lit(page)).toBe('')
  await expect(page.locator('#ready')).toBeVisible()
})

const pinchIndex = async (page: Page) => {
  await page.evaluate(() => { window.fakePinch = 'index' })
  await expect.poll(() => lit(page)).toBe('index')
  await page.evaluate(() => { window.fakePinch = 'none' })
  await expect.poll(() => lit(page)).toBe('')
}

test('an index pinch presses the button on screen, once the page may make sound', async ({ page }) => {
  await openGame(page)
  // The browser would keep the song silent, so the page says what to do instead.
  await expect(page.getByText('Click anywhere once')).toBeVisible()
  await page.screenshot({ path: 'test-results/game-sound-hint.png' })
  await pinchIndex(page)
  await expect(page.locator('#ready')).toBeVisible()

  await page.getByRole('heading', { name: 'Pinch Game' }).click()
  await expect(page.locator('#ready').getByText('or pinch your right index finger')).toBeVisible()
  await expect(page.getByText('Click anywhere once')).toBeHidden()
  await page.screenshot({ path: 'test-results/game-ready.png' })
  await pinchIndex(page)
  await expect(page.locator('#ready')).toBeHidden()
  await expect.poll(() => progress(page)).toBeGreaterThan(0.2)

  await page.getByRole('button', { name: 'Pause' }).click()
  await expect(page.getByText('Paused')).toBeVisible()
  await page.waitForTimeout(1000)
  await pinchIndex(page)
  await expect(page.getByText('Paused')).toBeHidden()
})

/** Heights at which a lane has a note, from the note's white border on both sides of its middle. In fractions of the canvas. */
const noteHeights = (page: Page) => page.locator('#lanes').evaluate((element) => {
  const canvas = element as HTMLCanvasElement
  const { width, height } = canvas
  const found: number[] = []
  for (let lane = 0; lane < 4; lane++) {
    const { data } = canvas.getContext('2d')!.getImageData(Math.round((lane + 0.5) * width / 4), 0, 1, Math.round(height * 0.8))
    const white: number[] = []
    for (let y = 0; y < data.length / 4; y++) if (data[y * 4]! > 250 && data[y * 4 + 1]! > 250 && data[y * 4 + 2]! > 250) white.push(y / height)
    if (white.length > 0) found.push(white.reduce((a, b) => a + b) / white.length)
  }
  return found
})

test('notes fall at the chosen speed, stop while paused, and lanes light up', async ({ page }) => {
  await openGame(page)
  const speed = page.getByRole('slider', { name: 'Note speed' })
  await expect(speed).toHaveValue('1.5')
  await speed.focus()
  await page.keyboard.press('ArrowRight')
  await expect(speed).toHaveValue('1.4')
  await speed.fill('2.5')
  await expect(page.locator('#speed-value')).toHaveText('2.5 s')
  await page.getByRole('button', { name: 'Start' }).click()

  // The first note is due at 2.4 s. With 2.5 s of lead time it is about halfway at 1.2 s.
  await expect.poll(() => progress(page), { intervals: [30] }).toBeGreaterThan(1.1)
  await page.evaluate(() => document.getElementById('pause')!.click())
  const at = await progress(page)
  await page.waitForTimeout(100)
  const heights = await noteHeights(page)
  expect(heights.length).toBeGreaterThan(0)
  const { height } = (await page.locator('#lanes').boundingBox())!
  expect(Math.abs(heights[0]! * height - ((1 - (2.4 - at) / 2.5) * (height - 72 + 13) - 13))).toBeLessThan(3)
  await page.waitForTimeout(500)
  expect(await noteHeights(page)).toEqual(heights)
  await page.screenshot({ path: 'test-results/lanes-paused.png' })
  await page.evaluate(() => document.getElementById('resume')!.click())

  const lane = (i: number) => page.locator('#lanes').evaluate((element, i) => {
    const canvas = element as HTMLCanvasElement
    return canvas.getContext('2d')!.getImageData((i + 0.05) * canvas.width / 4, canvas.height * 0.7, 1, 1).data[3]!
  }, i)
  for (const [i, finger] of (['index', 'middle', 'ring', 'pinky'] as const).entries()) {
    expect(await lane(i)).toBe(0)
    await page.evaluate((f) => { window.fakePinch = f }, finger)
    await expect.poll(() => lane(i)).toBeGreaterThan(20)
    await page.screenshot({ path: `test-results/lanes-${finger}.png` })
    await page.evaluate(() => { window.fakePinch = 'none' })
    await expect.poll(() => lane(i)).toBe(0)
  }
  for (const [width, height] of [[1024, 640], [1920, 1080], [600, 800]] as const) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(200)
    await page.screenshot({ path: `test-results/lanes-${width}x${height}.png` })
  }
})

for (const [name, text] of [
  ['NotAllowedError', 'Camera access is blocked'],
  ['NotFoundError', 'No camera found'],
  ['NotReadableError', 'The camera could not start'],
] as const) {
  test(`the game explains ${name}, and can try again`, async ({ page }) => {
    await useFakeHand(page)
    await page.addInitScript((errorName) => {
      const open = navigator.mediaDevices.getUserMedia
      let attempts = 0
      navigator.mediaDevices.getUserMedia = (constraints) =>
        ++attempts === 1 ? Promise.reject(new DOMException('', errorName)) : open(constraints)
    }, name)
    await page.goto('/game.html')
    await expect(page.locator('#message')).toContainText(text)
    await expect(page.locator('#ready')).toBeHidden()
    await page.screenshot({ path: `test-results/game-${name}.png` })
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(page.locator('#ready')).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('#message')).toBeEmpty()
  })
}

test('neither the game nor its worker can reach the internet', async ({ page }) => {
  const external: string[] = []
  await page.context().route((url) => /^https?:$/.test(url.protocol) && url.hostname !== 'localhost', (route) => {
    external.push(route.request().url())
    return route.abort()
  })
  await openGame(page)
  const reach = () => fetch('https://example.com/', { mode: 'no-cors' }).then(() => 'sent', () => 'blocked')
  expect(page.workers()).toHaveLength(1)
  expect(await page.workers()[0]!.evaluate(reach)).toBe('blocked')
  expect(await page.evaluate(reach)).toBe('blocked')
  expect(external).toEqual([])
})

test('the game and the test page link to each other', async ({ page }) => {
  await useFakeHand(page)
  await page.goto('/game.html')
  await page.getByRole('link', { name: 'Pinch test' }).click()
  await expect(page.getByRole('heading', { name: 'Pinch Test' })).toBeVisible()
  await page.getByRole('link', { name: 'Play the game' }).click()
  await expect(page.getByRole('heading', { name: 'Pinch Game' })).toBeVisible()
})

declare global {
  interface Window {
    /** Where the song really is, read straight from the audio hardware clock, in seconds. */
    audiblePosition(): number
    /** False while the audio device is still waking up. */
    isAudible(): boolean
  }
}

/** The drawn hand needs about this long to close, so it has to start before the note is due. */
const CLOSING_MS = 115

/** Plays the rest of the song by watching the progress bar, as a player listens to the music. */
const playSong = (page: Page) => page.evaluate(async (closingMs) => {
  const chart = await (await fetch('/songs/ode-to-joy.json')).json()
  const notes = chart.difficulties.easy.map((note: { beat: number; fingering: string }) => ({
    time: chart.offsetMs + (note.beat * 60_000) / chart.tempos[0].bpm,
    fingering: note.fingering,
  }))
  const bar = document.getElementById('progress') as HTMLProgressElement
  const play = () => {
    const now = bar.value * 1000 + closingMs
    window.fakePinch = notes.find(({ time }: { time: number }) => now >= time && now < time + 250)?.fingering ?? 'none'
    if (document.getElementById('finished')!.hidden) setTimeout(play, 5)
    else window.fakePinch = 'none'
  }
  play()
}, CLOSING_MS)

const progress = (page: Page) => page.locator('#progress').evaluate((bar) => (bar as HTMLProgressElement).value)

test('the demo song plays, pauses, resumes and ends, in step with its sound', async ({ page }) => {
  const external: string[] = []
  await page.context().route((url) => /^https?:$/.test(url.protocol) && url.hostname !== 'localhost', (route) => {
    external.push(route.request().url())
    return route.abort()
  })
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (when = 0, ...rest) {
      const { context } = this
      if (context instanceof AudioContext) {
        window.audiblePosition = () => context.currentTime - context.outputLatency - when
        window.isAudible = () => context.state === 'running' && context.outputLatency > 0
      }
      start.call(this, when, ...rest)
    }
  })
  await openGame(page)
  await page.getByRole('button', { name: 'Start' }).click()
  const drift = () => page.evaluate(() => {
    const bar = document.getElementById('progress') as HTMLProgressElement
    return Math.abs(bar.value - window.audiblePosition())
  })
  /** Presses the buttons, then returns the largest drift in any display frame of the next 1.5 seconds. */
  const driftAfter = (...buttons: string[]) => page.evaluate(async (ids) => {
    for (const id of ids) document.getElementById(id)!.click()
    const bar = document.getElementById('progress') as HTMLProgressElement
    const until = performance.now() + 1500
    let [largest, frames] = [0, 0]
    while (performance.now() < until) {
      await new Promise(requestAnimationFrame)
      if (!window.isAudible()) continue
      frames++
      largest = Math.max(largest, Math.abs(bar.value - window.audiblePosition()))
    }
    return frames > 10 ? largest : NaN
  }, buttons)
  await expect.poll(() => progress(page)).toBeGreaterThan(2)
  expect(await drift()).toBeLessThan(0.06)
  await page.screenshot({ path: 'test-results/game-playing.png' })

  await page.getByRole('button', { name: 'Pause' }).click()
  await expect(page.getByText('Paused')).toBeVisible()
  const paused = await progress(page)
  await page.screenshot({ path: 'test-results/game-paused.png' })
  await page.waitForTimeout(3000)
  expect(await progress(page)).toBe(paused)

  expect(await driftAfter('resume')).toBeLessThan(0.06)
  expect(await progress(page)).toBeGreaterThan(paused)
  expect(await progress(page)).toBeLessThan(paused + 1.6)

  // Faster than the sound can follow.
  expect(await driftAfter('pause', 'resume', 'pause', 'resume')).toBeLessThan(0.06)
  await page.evaluate(() => { for (const id of ['pause', 'resume', 'pause']) document.getElementById(id)!.click() })
  const pausedAgain = await progress(page)
  await page.waitForTimeout(1000)
  expect(await progress(page)).toBe(pausedAgain)
  expect(await driftAfter('resume')).toBeLessThan(0.06)

  await page.setViewportSize({ width: 600, height: 800 })
  await page.screenshot({ path: 'test-results/game-playing-600x800.png' })
  await page.setViewportSize({ width: 1440, height: 800 })

  await playSong(page)
  await page.waitForTimeout(12_000)
  await expect(page.locator('#score')).not.toHaveText('0')
  await page.screenshot({ path: 'test-results/game-score.png' })
  await expect.poll(() => progress(page), { timeout: 70_000, intervals: [1000] }).toBeGreaterThan(58)
  expect(await drift()).toBeLessThan(0.06)

  await expect(page.getByText('Song finished')).toBeVisible({ timeout: 10_000 })
  const [hits, notes] = (await page.locator('#final-hits').textContent())!.split(' of ').map(Number)
  const score = Number((await page.locator('#final-score').textContent())!.replace(',', ''))
  const longest = Number(await page.locator('#final-combo').textContent())
  console.log(`hit ${hits} of ${notes}, score ${score}, longest combo ${longest}`)
  expect(notes).toBe(73)
  expect(hits).toBeGreaterThan(notes! / 2)
  expect(score).toBeGreaterThanOrEqual(hits! * 50)
  expect(longest).toBeLessThanOrEqual(hits!)
  await page.screenshot({ path: 'test-results/game-finished.png' })
  await page.setViewportSize({ width: 600, height: 800 })
  await page.screenshot({ path: 'test-results/game-finished-600x800.png' })
  await page.getByRole('button', { name: 'Play again' }).click()
  await expect.poll(() => progress(page)).toBeGreaterThan(0.2)
  expect(await progress(page)).toBeLessThan(3)
  await expect(page.locator('#score')).toHaveText('0')
  // More than a minute has passed, which is when MediaPipe would report its usage.
  expect(external).toEqual([])
})

test('a broken chart is explained, and can be tried again', async ({ page }) => {
  let broken = true
  await page.route('**/songs/ode-to-joy.json', (route) =>
    broken
      ? route.fulfill({ json: { title: 'Broken', audio: 'generated:ode-to-joy', offsetMs: 0, tempos: [{ beat: 0, bpm: 0 }], difficulties: { easy: [{ beat: 0, fingering: 'thumb', length: 0 }] } } })
      : route.continue(),
  )
  await useFakeHand(page)
  await page.goto('/game.html')
  await expect(page.locator('#message')).toContainText('its chart has mistakes')
  await expect(page.locator('#message li')).toHaveText([/^tempo 1: bpm must be above 0/, /^easy, note 1: "thumb" is not a fingering/])
  await page.screenshot({ path: 'test-results/game-broken-chart.png' })
  broken = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible({ timeout: 30_000 })
})
