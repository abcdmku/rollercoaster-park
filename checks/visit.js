import { chromium } from 'playwright'
import { dateOf } from '../src/park.js'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 840, height: 590 } })
const errors = []
page.setDefaultTimeout(55000)
page.on('pageerror', (e) => {
  console.error(e.message)
  errors.push(e.message)
})
const press = (k) => page.keyboard.press(k)
const click = (a) =>
  page
    .locator('[data-act="' + a + '"]:visible')
    .first()
    .click()
const snap = async (name) => {
  await page.screenshot({ path: 'checks/visit-' + name + '.png' })
  assert.deepEqual(errors, [])
  console.log(name, await page.locator('.walk-action').textContent())
}
const state = async () => {
  await press('Control+s')
  return page.evaluate(() => JSON.parse(localStorage.getItem('rollercoaster-park-save-v1')))
}
const cash = () => page.locator('.walk-pocket .cash b').innerText()
try {
  await page.goto(pathToFileURL(process.cwd() + '/dist/Rollercoaster-Park.html').href)
  await click('speed:0')
  await press('x')
  await press('f')
  await page.locator('[data-act=unwatch]').waitFor()
  await snap('watch')
  await press('f')
  assert.equal(await cash(), '$60')
  await press('x')
  await press('x')
  for (const [name, type, amount, need] of [
    ['Ice Cream', 'ice', 57, 'hunger'],
    ['Lemonade', 'drink', 55, 'thirst'],
    ['Burger Shack', 'burger', 50, 'hunger'],
  ]) {
    await click('guidetab:food')
    if (type === 'ice') await snap('food')
    await page.getByRole('button', { name: 'Walk to ' + name, exact: true }).click()
    await page.keyboard.down('Shift')
    await page.locator('[data-act=buy]').waitFor()
    await page.keyboard.up('Shift')
    await snap(type + '-counter')
    const counterDay = dateOf(await state()).day
    if (type === 'drink') await click('buy')
    else await press('e')
    await page.locator('.treat').waitFor()
    await snap(type)
    const s = await state(),
      pass = s.passes[0]
    assert.equal(pass.wallet, amount)
    // The clock runs during screenshots. A day change between serving
    // and saving adds one day's needs, even while the guest is eating.
    const increase = need === 'hunger' ? 9 : 13
    assert(pass[need] === 0 || (dateOf(s).day === counterDay + 1 && pass[need] === increase))
    assert.equal(pass.spent, 60 - amount)
    assert.equal(s.objects.find((o) => o.id === pass.last).type, type)
    assert.equal(await cash(), '$' + amount)
  }
  await page.waitForTimeout(4200)
  await press('Space')
  await click('guidetab:guests')
  await snap('guests')
  const rider = page.locator('.destinations button').filter({ hasText: 'Riding' }).first()
  await rider.click()
  await page.locator('.pov').waitFor()
  await snap('onboard')
  await press('f')
  await page.locator('.walk-hud').waitFor()
  assert.equal(await cash(), '$50')
  await press('x')
  await click('guests')
  await page.locator('[data-act^="person:"]:visible').first().click()
  await page.getByText('Follow in 1st person', { exact: true }).click()
  await page.locator('[data-act=unwatch]:visible, .pov:visible').first().waitFor()
  await press('Escape')
  await page.locator('.walk-hud').waitFor()
  assert.equal(await cash(), '$50')
  console.log('Food, drinks, follow on foot and on board, and wallet OK')
} catch (err) {
  await page.screenshot({ path: 'checks/visit-issue.png' })
  throw err
} finally {
  await browser.close()
}
