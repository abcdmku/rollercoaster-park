// A repeatable, hardware-backed desktop test of the built game. Compare on the same GPU.
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu'] })
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const path = process.argv.slice(2).find((arg) => !arg.startsWith('--')) || 'dist/Rollercoaster-Park.html'
try {
  await page.addInitScript(() => {
    const frame = window.requestAnimationFrame.bind(window)
    let sample
    const gl = WebGL2RenderingContext.prototype
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const draw = gl[name]
      gl[name] = function (...args) {
        if (sample) {
          sample.calls++
          if (args[0] === this.TRIANGLES)
            sample.triangles +=
              (args[name.includes('Elements') ? 1 : 2] / 3) *
              (name.endsWith('Instanced') ? args.at(-1) : 1)
        }
        return draw.apply(this, args)
      }
    }
    window.samples = []
    window.requestAnimationFrame = (fn) =>
      frame((time) => {
        const start = performance.now()
        sample = { start, calls: 0, triangles: 0 }
        fn(time)
        if (sample.calls) window.samples.push({ ...sample, cpu: performance.now() - start })
        sample = null
      })
  })
  if (process.argv.includes('--low-power')) {
    await page.addInitScript(() => localStorage.setItem('rollercoaster-park-performance-mode', 'on'))
  }
  await page.goto(pathToFileURL(resolve(path)).href)
  await page.waitForFunction(() => window.samples.length > 0)
  console.log(
    path,
    await page.evaluate(() => {
      const ctx = document.querySelector('#park').getContext('webgl2')
      const ext = ctx.getExtension('WEBGL_debug_renderer_info')
      return { renderer: ext && ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL), first: samples[0] }
    }),
  )
  for (const mode of ['park', 'pan', 'walk']) {
    if (mode === 'pan') await page.keyboard.down('d')
    if (mode === 'walk') {
      await page.keyboard.up('d')
      await page.keyboard.press('Home')
      await page.locator('[data-act="walk"]:visible').first().click()
      await page.locator('.walk-hud').waitFor()
    }
    const result = await page.evaluate(async () => {
      const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
      await delay(800)
      window.samples = []
      await delay(3200)
      const frames = window.samples
      if (frames.length < 2) throw new Error('Too few WebGL frames to measure')
      const times = frames.slice(1).map((s, i) => s.start - frames[i].start)
      const avg = (numbers) => numbers.reduce((a, b) => a + b, 0) / numbers.length
      const quantile = (numbers, q) => numbers.sort((a, b) => a - b)[Math.floor(numbers.length * q)]
      const p = document.querySelector('#park')
      return {
        size: [p.width, p.height],
        fps: +(1000 / avg(times)).toFixed(1),
        meanMs: +avg(times).toFixed(2),
        p95Ms: +quantile(times, 0.95).toFixed(2),
        mainMs: +avg(frames.map((s) => s.cpu)).toFixed(2),
        calls: Math.round(avg(frames.map((s) => s.calls))),
        triangles: Math.round(avg(frames.map((s) => s.triangles))),
      }
    })
    console.log(mode, JSON.stringify(result))
  }
  if (errors.length) throw Error(errors.join('\n'))
} finally {
  await browser.close()
}
