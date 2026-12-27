import { chromium } from 'playwright'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { createRelay } from '../server.js'
const relay = createRelay().listen(0, '127.0.0.1')
await once(relay, 'listening')
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const newPage = () => browser.newPage({ viewport: { width: 794, height: 510 } })
const [host, peer] = await Promise.all([newPage(), newPage()])
const errors = []
const act = (p, a) =>
  p
    .locator('[data-act="' + a + '"]:visible')
    .first()
    .click()
const key = (p, k) => p.keyboard.press(k)
const shot = (p, l) => p.screenshot({ path: 'checks/friends-' + l + '.png' })
const get = async (p) => {
  await key(p, 'Control+s')
  return p.evaluate(() => JSON.parse(localStorage.getItem('rollercoaster-park-save-v1')))
}
try {
  for (const page of [host, peer]) {
    page.setDefaultTimeout(60000)
    page.on('pageerror', (err) => {
      errors.push(err.message)
      console.log('Error', err.message)
    })
    page.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 145))
    })
  }
  await Promise.all([host, peer].map((p) => p.goto('http://127.0.0.1:' + relay.address().port + '/')))
  await act(host, 'speed:0')
  await key(host, 'x')
  await key(host, 'p')
  await host.fill('#playername', 'Rowan')
  await act(host, 'hostroom')
  const code = await host.locator('.room-code').innerText()
  await key(peer, 'x')
  await peer.locator('.walk-friends button').click()
  await peer.fill('#playername', 'Mika')
  await peer.fill('#roomcode', code)
  await peer.locator('#joinroom button').click()
  await peer.locator('.room-code').waitFor()
  await host.getByText('Mika', { exact: true }).waitFor()
  console.log('Room joined from two walks')
  await host.locator('[data-act^="meet:"]').waitFor()
  await shot(host, 'room')
  await act(host, 'close')
  await peer.locator('[data-act^="meet:"]').click()
  await peer.locator('.walk-hud').waitFor()
  await peer.waitForTimeout(620)
  await shot(peer, 'meet')
  await key(peer, 'p')
  await peer.locator('[data-act^="trail:"]').click()
  await peer.getByText('Following Rowan', { exact: true }).waitFor()
  await key(host, 'm')
  await host.locator('.destinations button').filter({ hasText: 'Sky Wheel' }).click()
  await host.locator('[data-act="group:invite"]').waitFor()
  await shot(peer, 'trail')
  await peer.setViewportSize({ width: 390, height: 660 })
  await act(host, 'group:invite')
  await peer.locator('[data-act="group:join"]').waitFor()
  await shot(peer, 'invite')
  await act(peer, 'group:join')
  await host.locator('[data-act="group:queue"]').waitFor()
  await host
    .locator('.invite')
    .getByText(/2 \/ 2 at gate/)
    .waitFor()
  await shot(host, 'ready')
  console.log('Both players walked to Sky Wheel')
  const before = await get(host)
  await act(host, 'group:queue')
  await Promise.all([peer, host].map((page) => page.locator('.queue-info').waitFor()))
  await shot(peer, 'waiting')
  const waiting = await get(peer)
  assert.equal(waiting.passes[0].wallet, 60)
  assert.equal(waiting.passes[0].queuing, true)
  console.log('Waiting together with no early charge')
  await Promise.all([host, peer].map((p) => p.locator('.pov').waitFor({ timeout: 120000 })))
  await key(host, 'Space')
  await host.locator('.onboard').filter({ hasText: 'Mika' }).waitFor()
  await peer.locator('.onboard').filter({ hasText: 'Rowan' }).waitFor()
  await shot(host, 'ride')
  await act(host, 'glance')
  await host.getByText('Look ahead', { exact: true }).waitFor()
  await shot(host, 'seatmate')
  await act(host, 'glance')
  console.log('Both aboard with named seatmates')
  await key(host, 'Space')
  await Promise.all([host, peer].map((p) => p.locator('.walk-hud').waitFor({ timeout: 130000 })))
  await key(host, 'Space')
  for (const page of [host, peer]) {
    await page.locator('.cash b').filter({ hasText: '$56' }).waitFor()
    const save = await get(page)
    const pass = save.passes[0]
    assert.equal(pass.spent, 4)
    assert.equal(pass.visits, 1)
    assert(!pass.seated)
    const wheel = save.objects.find((b) => b.name === 'Sky Wheel')
    assert.deepEqual([pass.x, pass.z], wheel.egress)
    assert(save.revenue.rides >= before.revenue.rides + 8)
  }
  await key(peer, 'p')
  await act(peer, 'leaveroom')
  await host.getByText('Friends · 1', { exact: true }).waitFor()
  assert.deepEqual(errors, [])
  console.log('Shared exit, individual fares and disconnect OK')
} catch (error) {
  for (const [p, l] of [
    [host, 'host'],
    [peer, 'peer'],
  ]) {
    console.log(l, errors, (await p.locator('body').innerText()).slice(-480))
    await shot(p, 'failed-' + l)
  }
  throw error
} finally {
  await browser.close()
  relay.close()
}
