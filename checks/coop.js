import { chromium } from 'playwright'
import { once } from 'node:events'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { createRelay } from '../server.js'
import { decodePark } from '../src/save.js'

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const errors = []
function button(page, a) {
  return page
    .locator('[data-act="' + a + '"]:visible')
    .first()
    .click()
}
async function run(lan) {
  const relay = lan ? createRelay() : null
  if (lan) {
    relay.listen(0, '127.0.0.1')
    await once(relay, 'listening')
  }
  const addr = lan
    ? 'http://127.0.0.1:' + relay.address().port + '/'
    : pathToFileURL(process.cwd() + '/dist/Rollercoaster-Park.html').href
  const ctx = await browser.newContext()
  const host = await ctx.newPage(),
    peer = lan ? await browser.newPage() : await ctx.newPage()
  for (const page of [host, peer]) {
    page.setDefaultTimeout(23000)
    page.on('pageerror', (err) => {
      console.log(err.message)
      errors.push(err.message)
    })
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.log(msg.text().slice(0, 160))
    })
  }
  const get = async (page) => {
    await page.keyboard.press('Control+s')
    return decodePark(await page.evaluate(() => localStorage.getItem('rollercoaster-park-save-v1'))).s
  }
  try {
    await Promise.all([peer.goto(addr), host.goto(addr)])
    await button(host, 'menu')
    await button(host, 'new')
    await button(host, lan ? 'start:junction' : 'start:valley')
    await button(host, 'speed:0')
    await button(host, 'menu')
    await button(host, 'coop')
    await host.fill('#playername', 'Taylor')
    await button(host, 'hostroom')
    const code = await host.locator('.room-code').textContent()
    console.log(lan ? 'LAN' : 'Tabs', code)
    await peer.keyboard.press('p')
    await peer.fill('#playername', 'Sky')
    await peer.fill('#roomcode', code)
    await peer.locator('#joinroom button').click()
    await peer.waitForSelector('.room-code')
    await host.getByText('Sky', { exact: true }).waitFor()
    await peer.fill('#chat input', 'Take the train')
    await peer.locator('#chat button').click()
    await host
      .locator('.content')
      .getByText(/Take the train/)
      .waitFor()
    await button(peer, 'close')
    await button(host, 'close')
    const start = await get(peer)
    assert.equal(start.mode, lan ? 'junction' : 'valley')
    await button(peer, 'finance')
    await button(peer, 'borrow')
    await host.waitForFunction(
      (expected) => document.querySelector('#cash').textContent.replace(/\D/g, '') === String(expected),
      start.cash + 1000,
    )
    assert.equal((await get(host)).debt, 1000)
    // The host can edit while another player is on foot. A park update
    // must keep the walk local and preserve the second player's controls.
    if (lan) {
      await peer.keyboard.press('x')
      await peer.locator('.walk-hud').waitFor()
      assert.equal(await host.locator('.walk-hud').isVisible(), false)
    }
    await button(host, 'finance')
    await button(host, 'repay')
    await peer.waitForFunction(
      (expected) => document.querySelector('#cash').textContent.replace(/\D/g, '') === String(expected),
      start.cash,
    )
    if (lan) {
      assert.equal(await peer.locator('.walk-hud').isVisible(), true)
      console.log('Guest walk preserved across host edit')
      await peer.keyboard.press('m')
      await peer.locator('.guide-tabs [data-act="guidetab:food"]').click()
      await peer.locator('.destinations button').filter({ hasText: 'Ice Cream' }).first().click()
      await peer.locator('[data-act=buy]').waitFor({ timeout: 45000 })
      await button(peer, 'buy')
      await peer.getByText('$57', { exact: true }).first().waitFor()
      const park = await get(host)
      assert.equal(park.revenue.shops, start.revenue.shops + 3)
      assert.equal(park.cash, start.cash + 2)
      assert(!park.passes?.length)
      assert.equal((await get(peer)).passes[0].wallet, 57)
      await peer.keyboard.press('Escape')
      await peer.locator('.hud.top').waitFor()
      console.log('Host accounted for peer purchase and kept wallets separate')
    }
    assert.equal((await get(peer)).debt, 0)
    await button(peer, 'tool:staff')
    await button(peer, 'hire:cleaner')
    await host.waitForTimeout(1200)
    assert.equal((await get(host)).people.length, start.people.length + 1)
    await button(peer, 'tool:terrain')
    await button(peer, 'pick:sand')
    if (lan) await peer.mouse.click(813, 575)
    else await peer.mouse.click(791, 586)
    await host.waitForTimeout(1300)
    const after = await get(host)
    console.log('shared edits', after.cash, after.people.length, after.mode)
    assert.ok(Object.values(after.land).some((l) => l.kind === 'sand'))
    if (lan) {
      // Both sessions are paused. Reconfigure the shared fleet, then check
      // that the host actually committed and rendered the guest's new count.
      await button(peer, 'attractions')
      await peer
        .getByRole('button', { name: /Junction Line/ })
        .first()
        .click()
      await button(peer, 'status:closed')
      await host.waitForTimeout(1500)
      const train = async () => (await get(host)).objects.find((b) => b.blueprint)
      assert.equal((await train()).open, false)
      await button(peer, 'rideTab:ops')
      await button(peer, 'trains:1')
      await host.waitForTimeout(1500)
      assert.equal((await train()).trainCount, 4)
      await button(peer, 'rideTab:summary')
      await button(peer, 'status:open')
      await host.waitForTimeout(1500)
      assert.equal((await train()).open, true)
      await button(host, 'attractions')
      await host
        .getByRole('button', { name: /Junction Line/ })
        .first()
        .click()
      await button(host, 'rideTab:blocks')
      assert.equal(await host.locator('.track-strip b').count(), 4)
      console.log('Remote dispatch settings and four trains synchronized')
    }
    await button(host, 'speed:1')
    await peer.waitForTimeout(2600)
    assert.ok((await get(peer)).time > start.time)
    await peer.keyboard.press('p')
    await button(peer, 'returnpark')
    assert.equal((await get(peer)).mode, 'pine')
    await host
      .locator('.room-status')
      .getByText(/1 players/)
      .or(host.locator('.room-status').filter({ hasText: '1 player' }))
      .first()
      .waitFor()
    assert.deepEqual(errors, [])
  } catch (e) {
    console.log(
      'Host',
      await host
        .locator('.content')
        .innerText()
        .catch(() => ''),
      'Peer',
      await peer
        .locator('.content')
        .innerText()
        .catch(() => ''),
    )
    throw e
  } finally {
    await peer.close()
    await ctx.close()
    relay?.close()
  }
}
try {
  await run(false)
  await run(true)
  console.log('Co-op passed for tabs and isolated browser sessions over WebSocket')
} finally {
  await browser.close()
}
