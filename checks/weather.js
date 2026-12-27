import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { gameName, gameId } from '../src/identity.js'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 640 } })
  const errors = []
  page.setDefaultTimeout(50000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300))
  })
  // Exercise the browser's real decoder and keep a count of voices started.
  await page.addInitScript(() => {
    const Native = window.AudioContext
    const audio = (window.audioCheck = { decoded: 0, sources: [] })
    window.AudioContext = class extends Native {
      async decodeAudioData(...args) {
        const result = await super.decodeAudioData(...args)
        if (result.duration > 0) audio.decoded++
        return result
      }
      createBufferSource() {
        const source = super.createBufferSource()
        source.addEventListener('ended', () => { source.done = true })
        audio.sources.push(source)
        return source
      }
    }
  })
  const act = (name) =>
    page
      .locator('[data-act="' + name + '"]:visible')
      .first()
      .click()
  const url = process.argv[2] || pathToFileURL(process.cwd() + '/dist/Rollercoaster-Park.html').href
  const response = await page.goto(url)
  if (url.startsWith('https:')) assert.equal(response.status(), 200)
  await page.locator('.brand').waitFor()
  assert.equal(await page.title(), gameName)
  await page.evaluate(() => document.fonts.ready)
  assert.equal(await page.locator('.brand').textContent(), gameName)
  assert.equal(await page.locator('.brand img').count(), 0)
  assert.ok(await page.locator('#name').evaluate((name) => name.scrollWidth <= name.clientWidth))
  await page.waitForFunction(() => audioCheck.decoded === 32)
  assert.equal(await page.evaluate(() => audioCheck.sources.length), 0, 'silent until first gesture')
  if (url.startsWith('file:')) {
    // Decode the bundled machinery at a fixed sample rate. The old clicks
    // were short bursts of high-frequency noise, even well away from seams.
    const effects = await page.evaluate(async () => {
      const clips = JSON.parse(document.getElementById('park-audio').textContent)
      const ctx = new OfflineAudioContext(1, 1, 48000)
      const results = []
      for (const id of ['motor', 'gears', 'winch', 'chain', 'coaster', 'flyby', 'creak', 'brakes', 'release']) {
        const bytes = await (await fetch(clips[id])).arrayBuffer()
        const x = (await ctx.decodeAudioData(bytes)).getChannelData(0)
        let total = 0, burst = 0, peak = 0
        for (let i = 1; i < x.length; i++) {
          total += x[i] ** 2
          burst += (x[i] - x[i - 1]) ** 2
          if (i % 96 === 0) {
            peak = Math.max(peak, burst / 96)
            burst = 0
          }
        }
        results.push({ id, peak, mean: total / x.length, seam: Math.abs(x[0] - x.at(-1)) })
      }
      return results
    })
    for (const { id, peak, mean, seam } of effects) {
      assert(peak < mean, id + ' has a sharp 2 ms transient')
      assert(seam < 0.03, id + ' has an abrupt boundary')
    }
  }
  await page.keyboard.press('Control+s')
  await page.waitForFunction(() => audioCheck.sources.filter((s) => s.loop && s.buffer.duration < 30).length === 14)
  const playing = (seconds) => page.waitForFunction((seconds) =>
    audioCheck.sources.some((s) => s.loop && !s.done && Math.abs(s.buffer.duration - seconds) < 0.1),
    seconds)
  await playing(48)
  // The starter park runs several rides within earshot of the overview.
  // Check actual one-shot playback and the pause fade, not just decoding.
  await page.evaluate(() => {
    audioCheck.activeRideEffects = () => audioCheck.sources.filter((source) =>
      !source.loop && !source.done && [1.1, 1.8, 2.8].some((duration) =>
        Math.abs(source.buffer.duration - duration) < 0.01))
  })
  await page.waitForFunction(() => audioCheck.activeRideEffects().length > 0)
  await act('speed:0')
  await page.waitForFunction(() => !audioCheck.activeRideEffects().length, null, { timeout: 1500 })
  await act('speed:1')
  await act('menu')
  await act('rideVolume:1')
  await act('rideVolume:1')
  await act('rideVolume:-1')
  assert.equal(await page.evaluate((id) => localStorage.getItem(id + '-ride-effects'), gameId), '110')
  await playing(48)
  await act('music')
  await page.waitForFunction(() => !audioCheck.sources.some((s) => s.loop && !s.done && s.buffer.duration > 30))
  assert.equal(await page.evaluate((id) => localStorage.getItem(id + '-ride-music'), gameId), 'off')
  await act('music')
  await act('attractions')
  await page.getByRole('button', { name: /Carousel/ }).click()
  await act('rideTab:ops')
  await act('rideMusic:ship')
  await playing(40)
  await act('rideMusic:tea')
  await playing(56)
  await act('rideMusic:off')
  await act('rideMusic:carousel')
  await act('close')
  const name = await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key))
    save.time = 78
    localStorage.setItem(key, JSON.stringify(save))
    return save.name
  }, gameId + '-save-v1')
  assert.equal(name, gameName)
  await act('menu')
  await act('load')
  await act('restore')
  await page.keyboard.press('x')
  await page.locator('.walk-hud').waitFor()
  await page.keyboard.down('w')
  await page.waitForFunction(() => audioCheck.sources.some((s) => !s.loop))
  await page.keyboard.up('w')
  await page.screenshot({ path: 'checks/weather-walk.png' })
  await page.keyboard.press('x')
  await act('menu')
  await act('sound')
  assert.equal(await page.evaluate((id) => localStorage.getItem(id + '-sound'), gameId), 'off')
  await page.reload()
  await act('menu')
  assert.match(await page.locator('[data-act="rideVolume:1"]').locator('..').textContent(), /110%/)
  assert.equal(await page.locator('[data-act=sound]').innerText(), 'Sound off')
  assert.equal(await page.evaluate(() => audioCheck.decoded), 0)
  await act('sound')
  await page.waitForFunction(() => audioCheck.decoded >= 32)
  assert.deepEqual(errors, [])
  console.log('Rainy walk, 32 effects, ride volume, three ride songs, live switching and persistent mute OK')
} finally {
  await browser.close()
}
