// Compare builds on the same GPU, or use --software to test the CPU fallback.
// node checks/performance.js [path] [--motion] [--modes=pan,drag,step] [--samples=64]
// --modes=entry,zoom,orbit measures the first 12 guest frames before other routes.
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const args = process.argv.slice(2)
const option = (name) => args.find((arg) => arg.startsWith(name + '='))?.slice(name.length + 1)
const path = args.find((arg) => !arg.startsWith('--')) || 'dist/Rollercoaster-Park.html'
const software = args.includes('--software')
const routes = ['park', 'pan', 'drag', 'zoom', 'orbit', 'walk', 'turn', 'step']
const modes =
  option('--modes')?.split(',') || (args.includes('--motion') ? routes : ['park', 'pan', 'walk', 'turn'])
const samples = option('--samples')
const count = samples == null ? (software ? 48 : 0) : Number(samples)
if (modes.some((mode) => mode !== 'entry' && !routes.includes(mode)))
  throw Error('Available modes: entry,' + routes.join(','))
if (modes.lastIndexOf('entry') > 0) throw Error('Use entry only once, as the first mode of a fresh page')
if (samples != null && (!Number.isSafeInteger(count) || count < 4))
  throw Error('Use --samples=N with at least four frames')

const browser = await chromium.launch(
  software
    ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }
    : { channel: 'chromium', args: ['--enable-gpu'] },
)
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
try {
  await page.addInitScript(
    ({ sync, count }) => {
      const pixel = new Uint8Array(4)
      const frame = window.requestAnimationFrame.bind(window)
      let sample, test, render
      const gl = WebGL2RenderingContext.prototype
      for (const name of [
        'drawElements',
        'drawArrays',
        'drawElementsInstanced',
        'drawArraysInstanced',
      ]) {
        const draw = gl[name]
        const index = name.includes('Elements') ? 1 : 2
        const instanced = name.endsWith('Instanced')
        gl[name] = function (...args) {
          if (sample) {
            sample.calls++
            if (args[0] === this.TRIANGLES)
              sample.triangles += (args[index] / 3) * (instanced ? args.at(-1) : 1)
          }
          return draw.apply(this, args)
        }
      }

      const key = (type, key) =>
        document
          .querySelector('#park')
          .dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true }))
      function move(t, time) {
        if (t.mode === 'park' || t.mode === 'walk' || time === t.last) return
        t.last = time
        // Reverse along the starting promenade before reaching the end of the path.
        if (t.mode === 'step') {
          const next = Math.floor((time - t.start) / 800) % 2 ? 's' : 'w'
          if (next !== t.key) {
            if (t.key) key('keyup', t.key)
            key('keydown', next)
            t.key = next
          }
          return
        }
        // Fixed-frame tests trace the same path even if a slow device takes longer.
        // Time-based tests traverse a full cycle in the 3.2s measurement window.
        const phase = count ? (t.index * Math.PI) / 16 : ((time - t.start) * Math.PI) / 1600
        const wave = Math.sin(phase)
        const canvas = document.querySelector('#park')
        if (t.mode === 'zoom') {
          const deltaY = 280 * (t.wave - wave)
          canvas.dispatchEvent(
            new WheelEvent('wheel', {
              clientX: 960,
              clientY: 540,
              deltaY,
              bubbles: true,
              cancelable: true,
            }),
          )
          t.wave = wave
          return
        }
        const orbit = t.mode === 'orbit'
        const width = orbit ? 125 : t.mode === 'turn' ? 70 : 230
        const height = orbit ? 29 : t.mode === 'drag' ? 125 : 0
        canvas.dispatchEvent(
          new PointerEvent('pointermove', {
            pointerId: 1,
            pointerType: 'mouse',
            clientX: 960 + width * wave,
            clientY: 540 + height * wave,
            buttons: orbit ? 4 : 1,
            bubbles: true,
          }),
        )
      }
      window.measure = async (mode) => {
        let timer
        try {
          return await new Promise((done, reject) => {
            test = { mode, start: performance.now(), index: 0, wave: 0, frames: [], done }
            // A failed render loop must not leave the benchmark hanging.
            let previous = 0
            timer = setInterval(() => {
              if (test.index === previous) reject(Error('No WebGL frames in ' + mode))
              previous = test.index
            }, 15000)
          })
        } finally {
          clearInterval(timer)
          if (test.key) key('keyup', test.key)
          test = null
        }
      }
      window.requestAnimationFrame = (fn) =>
        frame((time) => {
          if (!test && window.first) return fn(time)
          const entry = test?.mode === 'entry'
          if (entry && fn !== render) return fn(time)
          const start = performance.now()
          sample = { start, calls: 0, triangles: 0 }
          // Deliver X inside the browser immediately before the first guest
          // frame. Include the event handler, exclude any Playwright latency.
          const entering = entry && test.primed && !test.frames.length
          if (entering) {
            key('keydown', 'x')
            key('keyup', 'x')
          } else if (test && !entry) move(test, time)
          fn(time)
          const result = sample
          sample = null
          if (!result.calls) return
          render ??= fn
          result.cpu = performance.now() - start
          // Drain queued map work on the last overview frame. Read one pixel
          // on entry so firstReadyMs includes GPU work on both renderers.
          const prime = entry && !test.primed && test.index >= 11 && start - test.start >= 800
          if (sync || prime || entering) {
            const ctx = document.querySelector('#park').getContext('webgl2')
            ctx.readPixels(2, 2, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, pixel)
            if (entering) result.ready = performance.now() - start
          }
          window.first ??= result
          if (!test) return
          test.index++
          if (entry) {
            if (!test.primed) {
              test.primed = prime
              return
            }
          } else if (count ? test.index <= 12 : start - test.start < 800) return
          const { frames } = test
          frames.push(result)
          const limit = entry ? 12 : count
          if (limit ? frames.length <= limit : start - frames[0].start < 3200) return
          const canvas = document.querySelector('#park')
          test.done({ frames, size: [canvas.width, canvas.height] })
        })
    },
    { sync: software, count },
  )
  if (args.includes('--low-power')) {
    await page.addInitScript(() => localStorage.setItem('rollercoaster-park-performance-mode', 'on'))
  }
  await page.goto(pathToFileURL(resolve(path)).href)
  await page.waitForFunction(() => window.first)
  console.log(
    path,
    await page.evaluate(() => {
      const ctx = document.querySelector('#park').getContext('webgl2')
      const ext = ctx.getExtension('WEBGL_debug_renderer_info')
      return { renderer: ext && ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL), first: window.first }
    }),
  )
  for (const mode of modes) {
    const button = mode === 'orbit' ? 'middle' : 'left'
    const moving = ['pan', 'drag', 'orbit', 'turn'].includes(mode)
    const walking = ['walk', 'turn', 'step'].includes(mode)
    // A cold entry must include the very first user gesture. Home would
    // otherwise open the audio device before we started the timer.
    if (mode !== 'entry') await page.keyboard.press('Home')
    if (walking) {
      await page.keyboard.press('x')
      await page.locator('.walk-hud').waitFor()
    }
    if (moving) {
      await page.mouse.move(960, 540)
      await page.mouse.down({ button })
    }
    const { frames, size } = await page.evaluate((mode) => window.measure(mode), mode)
    if (moving) await page.mouse.up({ button })
    if (mode === 'entry' && !(await page.locator('.walk-hud').isVisible()))
      throw Error('X did not enter the first-person view')
    if (walking || mode === 'entry') await page.keyboard.press('x')
    if (errors.length) throw Error(errors.join('\n'))
    // Charge the measured interval to the frame which initiated its work.
    const times = frames.slice(1).map((s, i) => s.start - frames[i].start)
    frames.pop()
    const avg = (numbers) => numbers.reduce((a, b) => a + b, 0) / numbers.length
    const quantile = (numbers, q) =>
      numbers.slice().sort((a, b) => a - b)[Math.floor(numbers.length * q)]
    const triangles = frames.map((s) => s.triangles)
    const calls = frames.map((s) => s.calls)
    console.log(
      mode,
      JSON.stringify({
        size,
        frames: frames.length,
        ...(mode === 'entry' && {
          firstReadyMs: +frames[0].ready.toFixed(2),
          firstMainMs: +frames[0].cpu.toFixed(2),
          first12Ms: +(avg(times) * times.length).toFixed(2),
          intervalsMs: times.map((t) => +t.toFixed(2)),
        }),
        fps: +(1000 / avg(times)).toFixed(1),
        meanMs: +avg(times).toFixed(2),
        medianMs: +quantile(times, 0.5).toFixed(2),
        p95Ms: +quantile(times, 0.95).toFixed(2),
        p99Ms: +quantile(times, 0.99).toFixed(2),
        maxMs: +Math.max(...times).toFixed(2),
        over50Ms: times.filter((t) => t > 50).length,
        mainMs: +avg(frames.map((s) => s.cpu)).toFixed(2),
        calls: Math.round(avg(calls)),
        triangles: Math.round(avg(triangles)),
        medianCalls: quantile(calls, 0.5),
        p95Calls: quantile(calls, 0.95),
        medianTriangles: quantile(triangles, 0.5),
        p95Triangles: quantile(triangles, 0.95),
      }),
    )
  }
} finally {
  await browser.close()
}
