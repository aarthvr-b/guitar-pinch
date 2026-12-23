import { expect, test, type Page } from '@playwright/test'
import { useFakeHand } from './fake-hand'

const COLORS = { index: [34, 197, 94], middle: [239, 68, 68], ring: [250, 204, 21], pinky: [59, 130, 246] } as const
const SKIN = [242, 195, 162] as const

/** How many pixels of the hand figure have exactly this colour. */
function pixels(page: Page, color: readonly number[]): Promise<number> {
  return page.locator('#hand').evaluate((element, [r, g, b]) => {
    const canvas = element as HTMLCanvasElement
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
    let count = 0
    for (let i = 0; i < data.length; i += 4) if (data[i] === r && data[i + 1] === g && data[i + 2] === b) count++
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
  await expect.poll(() => pixels(page, SKIN)).toBeGreaterThan(1000)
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
  expect(await pixels(page, SKIN)).toBe(0)
  await page.screenshot({ path: 'test-results/game-no-hand.png' })
  await page.evaluate(() => { window.fakePinch = 'none' })
  await expect(page.locator('#show-hand')).toBeHidden()
  await expect.poll(() => pixels(page, SKIN)).toBeGreaterThan(1000)

  for (const [width, height] of [[1024, 640], [1920, 1080], [600, 800]] as const) {
    await page.setViewportSize({ width, height })
    await expect.poll(() => pixels(page, SKIN)).toBeGreaterThan(500)
    await page.screenshot({ path: `test-results/game-${width}x${height}.png` })
  }
})

test('a left hand is not used', async ({ page }) => {
  await openGame(page, 'left')
  await expect(page.locator('#show-hand')).toHaveText('Show your right hand')
  await page.evaluate(() => { window.fakePinch = 'index' })
  await page.waitForTimeout(500)
  expect(await lit(page)).toBe('')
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
