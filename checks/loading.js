import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const dist = resolve(process.argv[2] || 'dist')
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    const context = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (...args) {
      if (this.id === 'park' && !window.setup) {
        window.setup = {
          painted: performance.getEntriesByName('first-contentful-paint', 'paint').length > 0,
          drawn: false,
        }
      }
      return context.apply(this, args)
    }
    for (const method of ['drawArrays', 'drawElements', 'drawElementsInstanced']) {
      const proto = WebGL2RenderingContext.prototype
      const draw = proto[method]
      proto[method] = function (...args) {
        const result = draw.apply(this, args)
        if (this.canvas.id === 'park' && document.querySelector('#opening')) window.setup.drawn = true
        return result
      }
    }
  })

  // Hold the hosted JS response until the shell has painted by itself.
  const url = 'https://example.test/rollercoaster-park/'
  const pending = Promise.withResolvers()
  let missing = false
  await page.route(url + '**', async (route) => {
    const filename = route.request().url().slice(url.length) || 'index.html'
    if (filename === 'index.html') return route.fulfill({ path: resolve(dist, filename) })
    if (!/^assets\/[\w-]+\.js$/.test(filename) || missing) return route.fulfill({ status: 404 })
    await pending.promise
    return route.fulfill({ path: resolve(dist, filename) })
  })
  const opening = page.locator('#opening')
  await page.goto(url, { waitUntil: 'commit' })
  await opening.waitFor()
  await page.evaluate(() => document.fonts.ready)
  const illustration = async (name) => {
    await page.waitForFunction((wide) => {
      const img = document.querySelector('#opening picture img')
      return img.naturalHeight > 0 && img.naturalWidth / img.naturalHeight > 2 === wide
    }, name === 'desktop')
    const rect = await opening.locator('picture img').boundingBox()
    const screen = page.viewportSize()
    assert.ok(
      rect.width >= screen.width && rect.height === screen.height,
      'artwork must fill the screen',
    )
    await page.screenshot({ path: 'checks/loading-' + name + '.png' })
  }
  await illustration('desktop')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await illustration('mobile')
  assert.equal(await opening.evaluate((el) => el.getAnimations({ subtree: true }).length), 0)
  assert.equal(await page.evaluate(() => window.setup), undefined)
  pending.resolve()
  await opening.waitFor({ state: 'detached' })
  assert.deepEqual(await page.evaluate(() => window.setup), { painted: true, drawn: true })
  missing = true
  await page.reload()
  await opening.getByText('Try again').waitFor()

  // A local copy can finish parsing before its first paint. Hold the first
  // game frame and check the opening stays on top through initialization.
  const start = Date.UTC(2026, 0, 1)
  await page.clock.install({ time: start })
  await page.clock.pauseAt(start + 1000)
  await page.goto(pathToFileURL(resolve(dist, 'Rollercoaster-Park.html')).href)
  await page.locator('[data-act="menu"]').first().waitFor()
  assert.ok(await opening.isVisible())
  await page.clock.fastForward(32)
  await opening.waitFor({ state: 'detached' })
  assert.ok(await page.evaluate(() => window.setup.drawn))
  assert.deepEqual(errors, [])
  console.log('Hosted, portrait, reduced motion, missing bundle and offline first frame OK')
} finally {
  await browser.close()
}
