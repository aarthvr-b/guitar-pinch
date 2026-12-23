import { readFile } from 'node:fs/promises'
import { chromium, expect, test, type Page } from '@playwright/test'
import { useFakeHand } from './fake-hand'

const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const

async function openWithHand(page: Page, hand: 'left' | 'right'): Promise<void> {
  await useFakeHand(page)
  await page.addInitScript((mirror) => { window.fakeMirror = mirror }, hand === 'right')
  await page.goto('/')
  await expect(page.locator(`#light-${hand}-index small`)).not.toHaveText('-', { timeout: 30_000 })
  await expect(page.locator('#message')).toBeEmpty()
}

async function exportJson(page: Page) {
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export results' }).click()
  return JSON.parse(await readFile(await (await download).path(), 'utf8'))
}

for (const hand of ['left', 'right'] as const) {
  test(`lights follow every finger of the ${hand} hand`, async ({ page }) => {
    await openWithHand(page, hand)
    for (const finger of FINGERS) {
      await page.evaluate((f) => { window.fakePinch = f }, finger)
      await expect(page.locator(`#light-${hand}-${finger}`)).toHaveClass(/\bon\b/)
      await expect(page.locator('.light.on')).toHaveCount(1)
      await page.evaluate(() => { window.fakePinch = 'none' })
      await expect(page.locator('.light.on')).toHaveCount(0)
    }
    for (const double of ['index+middle', 'ring+pinky'] as const) {
      await page.evaluate((d) => { window.fakePinch = d }, double)
      for (const finger of double.split('+')) await expect(page.locator(`#light-${hand}-${finger}`)).toHaveClass(/\bon\b/)
      await expect(page.locator('.light.on')).toHaveCount(2)
      await page.screenshot({ path: `test-results/double-${hand}-${double}.png` })
      await page.evaluate(() => { window.fakePinch = 'none' })
      await expect(page.locator('.light.on')).toHaveCount(0)
    }
    await page.evaluate(() => { window.fakePinch = null })
    await expect(page.locator('#hint')).toBeVisible()
  })
}

for (const [mode, count, title] of [['singles', 40, 'Accuracy, right hand'], ['mixed', 60, 'Accuracy with doubles, right hand']] as const) {
  test(`accuracy test (${mode}) scores a player who follows the prompts, and nothing leaves the machine`, async ({ page }) => {
    const external: string[] = []
    // Also sees requests from workers. Stopped here, so a failing test does not send anything either.
    await page.context().route((url) => /^https?:$/.test(url.protocol) && url.hostname !== 'localhost', (route) => {
      external.push(route.request().url())
      return route.abort()
    })
    await openWithHand(page, 'right')
    await page.locator('#prompts').selectOption(mode)
    await page.evaluate(() => {
      let seen = ''
      setInterval(() => {
        const prompt = document.getElementById('prompt')!.textContent!
        const target = [...document.querySelectorAll('.light.target')].map((e) => e.id.split('-')[2]).join('+') as typeof window.fakePinch
        if (!target || prompt === seen) return
        seen = prompt
        window.fakePinch = target
        setTimeout(() => { window.fakePinch = 'none' }, 700)
      }, 20)
    })
    await page.getByRole('button', { name: 'Accuracy test' }).click()
    await expect(page.locator('.light.target')).not.toHaveCount(0, { timeout: 10_000 })
    await page.screenshot({ path: `test-results/accuracy-${mode}-running.png` })
    await expect(page.locator('#results h3')).toHaveText(title, { timeout: count * 1500 + 20_000 })
    await page.screenshot({ path: `test-results/accuracy-${mode}-done.png`, fullPage: true })

    const data = await exportJson(page)
    const [run] = data.runs
    console.log('accuracy', mode, JSON.stringify(run.result.scores), JSON.stringify(run.performance))
    expect(run.result.prompts).toHaveLength(count)
    expect(run.result.prompts.filter((p: { outcome: string }) => p.outcome === 'correct').length).toBeGreaterThanOrEqual(count - 2)
    expect(data.schemaVersion).toBe(3)
    expect(run.result.prompts[0]).toHaveProperty('fingering')
    expect(run.ratioTrace.length).toBeGreaterThan(1000)
    expect(external).toEqual([])
  })
}

for (const input of ['pinch', 'space'] as const) {
  test(`timing test with ${input}`, async ({ page }) => {
    await openWithHand(page, 'right')
    await page.locator('#timing-input').selectOption(input)
    await page.evaluate((mode) => {
      let seen = ''
      setInterval(() => {
        const beat = document.querySelector('#prompt span')?.textContent ?? ''
        if (!beat.startsWith('Beat') || beat === seen) return
        seen = beat
        if (mode === 'space') {
          window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', cancelable: true }))
        } else {
          window.fakePinch = 'index'
          setTimeout(() => { window.fakePinch = 'none' }, 250)
        }
      }, 5)
    }, input)
    await page.getByRole('button', { name: 'Timing test' }).click()
    await expect(page.locator('#results h3')).toHaveText(/^Timing/, { timeout: 40_000 })
    await page.screenshot({ path: `test-results/timing-${input}.png`, fullPage: true })
    const [run] = (await exportJson(page)).runs
    const { hits, ...summary } = run.result
    console.log('timing', input, JSON.stringify(summary), 'latency', run.audioOutputLatencyMs, JSON.stringify(run.performance))
    expect(hits.length).toBeGreaterThanOrEqual(38)
    expect(run.result.matchedBeats).toBeGreaterThanOrEqual(38)
    expect(run.result.medianOffsetMs).toBeGreaterThan(-20)
    expect(run.result.medianOffsetMs).toBeLessThan(input === 'space' ? 50 : 250)
  })
}

test('thresholds stay ordered, and free play cancels a test', async ({ page }) => {
  await openWithHand(page, 'left')
  await page.locator('#press').fill('0.5')
  await expect(page.locator('#release-value')).toHaveText('0.52')
  await page.locator('#release').fill('0.3')
  await expect(page.locator('#press-value')).toHaveText('0.28')
  await page.getByRole('button', { name: 'Accuracy test' }).click()
  await expect(page.locator('#press')).toBeDisabled()
  await page.getByRole('button', { name: 'Free play' }).click()
  await expect(page.locator('#prompt')).toBeHidden()
  await expect(page.locator('#press')).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Export results' })).toBeDisabled()
})

for (const [name, text] of [['NotAllowedError', 'Camera access is blocked'], ['NotFoundError', 'No camera found']] as const) {
  test(`explains ${name}`, async ({ page }) => {
    await page.addInitScript((errorName) => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', errorName))
    }, name)
    await page.goto('/')
    await expect(page.locator('#message')).toContainText(text)
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Accuracy test' })).toBeDisabled()
    await page.screenshot({ path: `test-results/${name}.png` })
  })
}

test('explains a hand model that cannot load', async ({ page }) => {
  await useFakeHand(page)
  await page.route(/tracker\.worker/, (route) => route.abort())
  await page.goto('/')
  await expect(page.locator('#message')).toContainText('The hand model could not load')
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Accuracy test' })).toBeDisabled()
})

test('recovers from a camera that fails, then disconnects during a test', async ({ page }) => {
  await useFakeHand(page)
  await page.addInitScript(() => {
    const open = navigator.mediaDevices.getUserMedia
    let attempts = 0
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      if (++attempts === 1) throw new DOMException('', 'NotReadableError')
      const stream = await open(constraints)
      window.addEventListener('unplug', () => stream.getVideoTracks()[0]!.dispatchEvent(new Event('ended')), { once: true })
      return stream
    }
  })
  await page.goto('/')
  await expect(page.locator('#message')).toContainText('The camera could not start')
  const ratio = page.locator('.light small').filter({ hasText: /\d/ })

  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(ratio).toHaveCount(4, { timeout: 30_000 })
  await expect(page.locator('#message')).toBeEmpty()

  await page.getByRole('button', { name: 'Accuracy test' }).click()
  await page.evaluate(() => { window.fakePinch = 'index' })
  await expect(page.locator('.light.on')).toHaveCount(1)
  await page.evaluate(() => window.dispatchEvent(new Event('unplug')))
  await expect(page.locator('#message')).toContainText('The camera was disconnected')
  await expect(page.locator('#prompt')).toBeHidden()
  await expect(page.locator('.light.on')).toHaveCount(0)
  await expect(ratio).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Accuracy test' })).toBeDisabled()

  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(ratio).toHaveCount(4, { timeout: 30_000 })
  await expect(page.locator('.light.on')).toHaveCount(1)
})

test("works with Chrome's own capture pipeline and shows the no-hand hint", async ({ baseURL }) => {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  })
  try {
    const page = await browser.newPage({ baseURL })
    await page.goto('/')
    await expect(page.locator('#hint')).toBeVisible({ timeout: 30_000 })
    await expect(page.locator('#stats')).toContainText('capture time', { timeout: 20_000 })
    await page.locator('#resolution').selectOption('1280x720')
    await expect(page.locator('#stats')).toContainText('1280 x 720')
    console.log('capture', (await page.locator('#stats').innerText()).replace(/\n/g, ' '))
  } finally {
    await browser.close()
  }
})
