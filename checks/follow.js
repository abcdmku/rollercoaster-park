import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({
    viewport: { width: 850, height: 540 },
    reducedMotion: 'no-preference',
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  const start = Date.UTC(2026, 0, 1)
  await page.clock.install({ time: start })
  await page.clock.pauseAt(start + 1000)
  const step = (ms) => page.clock.fastForward(ms)
  const click = (locator) => locator.first().evaluate((el) => el.click())
  const act = (name) => click(page.locator('[data-act="' + name + '"]'))
  const shot = async (name, ms) => {
    await step(ms)
    const frame = await page.screenshot({ path: 'checks/follow-' + name + '.png' })
    assert.deepEqual(errors, [])
    console.log(name, frame.length)
    return frame
  }
  const select = async () => {
    await act('guests')
    await click(page.locator('[data-act^="person:"]'))
    await step(32)
  }
  const watch = () => click(page.locator('.panel [data-act^="watch:"]'))
  await page.goto(pathToFileURL(process.cwd() + '/dist/Rollercoaster-Park.html').href)
  await act('speed:0')
  await select()
  await shot('park', 32)
  await act('follow')
  const mapStart = await shot('map-start', 32)
  const mapMid = await shot('map-pan', 310)
  const mapEnd = await shot('map-lock', 360)
  assert(!mapStart.equals(mapMid) && !mapMid.equals(mapEnd))
  await act('follow')
  await watch()
  const first = await shot('start', 32)
  await shot('high', 280)
  const middle = await shot('mid', 320)
  await shot('low', 280)
  await shot('near', 170)
  const end = await shot('eyes', 180)
  assert(!first.equals(middle) && !end.equals(middle))
  assert(end.equals(await shot('settled', 200)), 'camera must come to rest while paused')
  await page.keyboard.press('f')
  await step(32)
  await page.keyboard.press('x')
  await step(32)
  await page.keyboard.press('x')
  await step(32)
  await page.keyboard.press('f')
  const close = await shot('nearby', 32)
  assert(!close.equals(await shot('turn', 240)))
  await page.keyboard.press('Escape')
  const stopped = await shot('cancel', 32)
  assert(stopped.equals(await shot('after-cancel', 1700)))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await act('speed:0')
  await select()
  await watch()
  const reduced = await shot('reduced', 32)
  assert(reduced.equals(await shot('skip', 650)))
  console.log('Map, first-person descent, nearby guest, cancel and reduced motion OK')
} finally {
  await browser.close()
}
