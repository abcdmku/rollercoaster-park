import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 672 } })
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || /GL_INVALID|feedback loop/i.test(m.text())) errors.push(m.text())
  })
  await page.goto(pathToFileURL(process.cwd() + '/dist/Rollercoaster-Park.html').href)
  const click = (action) =>
    page
      .locator('[data-act="' + action + '"]')
      .first()
      .evaluate((b) => b.click())
  async function capture(name) {
    await page.evaluate(
      () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))),
    )
    const data = await page.screenshot({
      path: 'checks/' + name + '.png',
      clip: { x: 0, y: 53, width: 1080, height: 552 },
    })
    if (errors.length) throw Error(errors.join('\n').slice(0, 2000))
    console.log(name, data.length)
    return data
  }
  await click('speed:0')
  await click('views')
  for (const id of ['artstyle:fine', 'detail:auto'])
    assert(await page.locator('[data-act="' + id + '"]').evaluate((b) => b.classList.contains('on')))
  await click('detail:full')
  await page.setViewportSize({ width: 1920, height: 1080 })
  const finePixels = () =>
    page.waitForFunction(() => {
      const canvas = document.querySelector('#park')
      return canvas.width === 960 && canvas.height === 540 && canvas.style.imageRendering === 'pixelated'
    })
  await finePixels()
  await click('close')
  await page.keyboard.press('x')
  await page.locator('.walk-hud').waitFor()
  await finePixels()
  await page.keyboard.press('x')
  await page.setViewportSize({ width: 1080, height: 672 })
  await click('views')
  await click('artstyle:smooth')
  await click('close')
  const smooth = await capture('smooth-day')
  await click('views')
  await click('artstyle:classic')
  await click('close')
  const day = await capture('day')
  assert(!smooth.equals(day))
  await page.keyboard.press('l')
  const sun = await capture('sunset')
  await page.keyboard.press('l')
  const night = await capture('night')
  assert(!day.equals(sun) && !sun.equals(night))
  await click('views')
  assert(await page.locator('[data-act="lighting:2"]').evaluate((e) => e.classList.contains('on')))
  await click('reflections')
  await click('close')
  const simple = await capture('no-mirror')
  assert(!night.equals(simple))
  await click('views')
  await click('reflections')
  await click('close')
  await click('menu')
  await click('new')
  await click('start:junction')
  await click('speed:0')
  await capture('bay-night')
  await page.keyboard.press('l')
  await capture('bay-day')
  await page.keyboard.press('l')
  const flat = await capture('bay-sunset')
  await page.keyboard.press('v')
  const orbit = await capture('bay-orbit')
  assert(!flat.equals(orbit))
  assert(await page.locator('.optics [data-act=camera]').evaluate((b) => b.classList.contains('on')))
  await page.mouse.move(420, 360)
  await page.mouse.down({ button: 'middle' })
  await page.mouse.move(440, 313)
  await page.mouse.up({ button: 'middle' })
  const low = await capture('bay-vista')
  assert(!low.equals(orbit))
  await page.keyboard.press('v')
  await page.keyboard.press('u')
  await capture('bay-cutaway')
  await page.keyboard.press('u')
  await click('attractions')
  await page
    .locator('[data-act^="find:"]')
    .filter({ hasText: 'Sky Wheel' })
    .first()
    .evaluate((e) => e.click())
  await click('ride')
  await click('speed:0')
  const eveningView = await capture('sky-sunset')
  await page.keyboard.press('l')
  const darkView = await capture('sky-night')
  await page.keyboard.press('l')
  const noonView = await capture('sky-day')
  assert(!eveningView.equals(darkView) && !darkView.equals(noonView))
  await page.keyboard.press('Escape')
  await click('camera')
  await click('lighting')
  await click('views')
  for (const id of ['camera:true', 'lighting:1'])
    assert(await page.locator('[data-act="' + id + '"]').evaluate((b) => b.classList.contains('on')))
  await capture('quality-panel')
  await page.setViewportSize({ width: 1600, height: 900 })
  const expectSize = async (width, height) => {
    await page.waitForFunction(
      ([w, h]) => {
        const canvas = document.querySelector('#park')
        return (
          canvas.width === w && canvas.height === h && getComputedStyle(canvas).imageRendering === 'auto'
        )
      },
      [width, height],
    )
  }
  await expectSize(1600, 900)
  await click('detail:fast')
  const limit = await page.evaluate(() => {
    const gl = document.querySelector('#park').getContext('webgl2')
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    return info &&
      /swiftshader|llvmpipe|software rasterizer|microsoft basic render/i.test(
        gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
      )
      ? [768, 432]
      : [1280, 720]
  })
  await expectSize(...limit)
  await capture('performance')
  await page.reload()
  await expectSize(...limit)
  await click('views')
  await click('detail:full')
  await expectSize(1600, 900)
  assert(await page.locator('[data-act=reflections]').evaluate((b) => b.classList.contains('on')))
  await click('artstyle:smooth')
  await click('close')
  await click('walk')
  await expectSize(1600, 900)
  await capture('smooth-walk')
  if (errors.length) throw Error(errors.join('\n').slice(0, 2000))
} finally {
  await browser.close()
}
