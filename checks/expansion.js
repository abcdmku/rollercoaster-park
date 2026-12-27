import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { decodePark } from '../src/save.js'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', (e) => {
  console.error(String(e).slice(0, 150))
  errors.push(e.message)
})
page.setDefaultTimeout(12000)
const click = async (a) => {
  console.log(a)
  await page
    .locator('[data-act="' + a + '"]:visible')
    .first()
    .click()
}
const snap = async (name) => page.screenshot({ path: 'checks/' + name + '.png' })
const read = async () => {
  await page.keyboard.press('Control+s')
  return decodePark(await page.evaluate(() => localStorage.getItem('rollercoaster-park-save-v1'))).s
}
const ride = async (name) => {
  await click('attractions')
  await page
    .getByRole('button', { name: new RegExp(name) })
    .first()
    .click()
}
try {
  await page.goto(pathToFileURL(process.cwd() + '/dist/Rollercoaster-Park.html').href)
  await click('menu')
  await click('new')
  await click('start:pier')
  await click('speed:0')
  await snap('pier')
  for (const [name, type] of [
    ['Foam Falls', 'flume'],
    ['Redwood Run', 'timber'],
    ['Cloud Racers', 'planes'],
    ['Star Pendulum', 'orbit'],
    ['Vista Tower', 'lookout'],
  ]) {
    await ride(name)
    await click('ride')
    await snap('seat-' + type)
    await page.keyboard.press('Escape')
    await click('speed:0')
  }
  await ride('Redwood Run')
  await click('status:closed')
  await click('rideTab:ops')
  await click('cars:1')
  await click('pace:2')
  await click('laps:1')
  await click('inspect:7')
  await click('minload:0.5')
  await snap('dispatch')
  await click('rideTab:summary')
  await click('status:open')
  const b = (await read()).objects.find((o) => o.name === 'Redwood Run')
  await click('menu')
  await click('library')
  await click('slotwrite:1')
  await click('autosave')
  await click('close')
  assert.equal(b.cars, 6)
  assert.equal(b.laps, 2)
  assert.equal(b.inspect, 7)
  await click('tool:staff')
  await page.locator('[data-act^="person:"]').first().click()
  await click('patrol')
  await click('radiuspatrol:6')
  await page.mouse.move(640, 402)
  await snap('patrol')
  await page.mouse.click(640, 402)
  assert.ok((await read()).people.some((p) => p.patrol))
  await click('menu')
  await click('promotion')
  await click('adkind:ticket')
  await page.locator('[data-act^="adtarget:"]').first().click()
  await click('launchad')
  assert.equal((await read()).campaign.kind, 'ticket')
  await click('menu')
  await click('census')
  await click('census:action')
  await snap('survey')
  await click('menu')
  await click('new')
  await click('scenario')
  await page.locator('#parkname').fill('Misty Vale')
  await click('objective:coasters')
  await click('grant:1')
  await snap('scenario')
  await click('createpark')
  await click('speed:0')
  let park = await read()
  assert.equal(park.name, 'Misty Vale')
  assert.equal(park.cash, 14000)
  await click('tool:rides')
  await click('locked:flume')
  await click('project:flume')
  await click('budget:3')
  await snap('research')
  assert.equal((await read()).lab.target, 'flume')
  await click('menu')
  await click('new')
  await click('start:free')
  await click('speed:0')
  await click('tool:rides')
  await click('pick:railway')
  await click('template')
  await page.mouse.move(640, 402)
  await snap('railway-layout')
  await page.mouse.click(640, 402)
  await click('finish')
  await click('autogates')
  await click('status:open')
  await click('ride')
  await snap('seat-railway')
  await page.keyboard.press('Escape')
  await click('speed:0')

  const final = await read()
  assert.ok(final.objects.some((o) => o.blueprint?.family === 'railway' && o.open && o.access))
  await click('menu')
  await click('library')
  await click('slotread:1')
  await click('restore')
  assert.equal((await read()).mode, 'pier')
  assert.deepEqual(errors, [])
  console.log('Expansion OK')
} catch (error) {
  await snap('failed-expansion')
  console.error(String(error).slice(0, 500))
  process.exitCode = 1
} finally {
  await browser.close()
}
