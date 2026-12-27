import test from 'node:test'
import assert from 'node:assert/strict'
import { connect, newPark, person, step, key, DAY } from '../src/park.js'
import { joinQueue, seatsPerTrain } from '../src/operations.js'
import { passFor, transactVisit, dropPass, personalSave, counters } from '../src/visit.js'
import { interaction } from '../src/walk.js'
import { decodePark } from '../src/save.js'

function fixture(mode = 'pine') {
  const s = newPark(mode)
  s.people = []
  s.rating = 0
  const net = connect(s)
  const shop = s.objects.find((o) => o.type === 'burger')
  const ride = net.rides.find((o) => o.type === 'wheel')
  return { s, net, ride, shop }
}
function run(s, net, n) {
  for (let i = 0; i < n; i++) step(s, net, 0.1)
}
const order = (b, kind = 'queue', index = 0) => ({ kind, id: b.id, index, price: b.price })

test('burger, ice cream and drinks post sales and supply costs once, relieve the matching need and survive saves', () => {
  const { s, net } = fixture()
  let cost = 0,
    supplies = 0
  const { cash, today, expenses } = s,
    shopSales = s.revenue.shops
  for (const type of ['burger', 'drink', 'ice']) {
    const b = s.objects.find((o) => o.type === type)
    b.price = type === 'ice' ? 13 : b.price
    const request = order(b, 'buy')
    transactVisit(s, net, 'solo', request)
    const p = passFor(s, 'solo')
    cost += b.price
    supplies += type === 'burger' ? 2 : 1
    assert.equal(p[type === 'drink' ? 'thirst' : 'hunger'], 0)
    assert.equal(p.wallet, 60 - cost)
    assert.equal(s.revenue.shops, shopSales + cost)
    assert.equal(s.cash, cash + cost - supplies)
    assert.equal(s.expenses, expenses + supplies)
    assert.equal(s.today, today + cost - supplies)
    assert.equal(b.rides, 1)
    assert.throws(() => transactVisit(s, net, 'solo', request))
    run(s, net, 21)
    assert.equal(p.target, 0)
    assert.equal(decodePark(personalSave(s, 'solo')).s.passes[0].spent, cost)
  }
  run(s, net, DAY * 10)
  const p = passFor(s, 'solo')
  assert(p.hunger > 0 && p.thirst > 0)
  transactVisit(s, net, 'solo', { kind: 'renew' })
  assert.equal(p.wallet, 60)
  assert.equal(p.spent, 0)
})
test('players join behind simulated guests, wait for actual capacity, pay only on boarding and unload at the exit', () => {
  const { s, net, ride: b } = fixture()
  b.running = true
  b.progress = 0.15
  const seats = seatsPerTrain(b, { seats: 32 })
  const front = person(s, '', b.access)
  front.target = b.id
  joinQueue(s, front, b, net)
  transactVisit(s, net, 'solo', order(b))
  const p = passFor(s, 'solo')
  const sales = s.revenue.rides
  run(s, net, 2)
  assert.equal(p.position, 2)
  assert.equal(p.wallet, 60)
  assert.equal(b.waiting, 2)
  assert.ok(p.line)
  for (let i = 0; i < seats - 1; i++) {
    const rider = person(s, '', b.access)
    Object.assign(rider, { seated: true, wait: 19, target: b.id, train: 0 })
  }
  b.running = false
  b.progress = 0
  for (let i = 0; i < 30 && !front.seated; i++) run(s, net, 1)
  assert(front.seated && !p.seated && p.queuing)
  assert.equal(p.position, 1)
  assert.equal(s.revenue.rides, sales + b.price)
  s.people.pop()
  run(s, net, 1)
  assert(!p.seated, 'the next guest must walk up to the gate')
  for (let i = 0; i < 20 && !p.seated; i++) run(s, net, 1)
  assert(p.seated)
  assert.equal(p.train, 0)
  assert.equal(p.wallet, 60 - b.price)
  assert.equal(s.revenue.rides, sales + b.price * 2)
  assert.equal(b.waiting, 0)
  b.running = true
  b.progress = 0.9999
  run(s, net, 1)
  assert(!p.seated && !p.queuing)
  assert.deepEqual([p.x, p.z], b.egress)
  assert.equal(p.spent, b.price)
})
test('full, closed, broken and repriced attractions cannot charge an unconfirmed fare', () => {
  const { s, net, ride: b, shop } = fixture()
  const q = order(b)
  b.open = false
  assert.throws(() => transactVisit(s, net, 'solo', q), /Closed/)
  b.open = true
  b.broken = true
  assert.throws(() => transactVisit(s, net, 'solo', q), /Broken/)
  delete b.broken
  for (let i = 0; i < b.lineLimit; i++) transactVisit(s, net, 'peer' + i, q)
  assert.throws(() => transactVisit(s, net, 'solo', q), /full/)
  dropPass(s, net, 'peer0')
  transactVisit(s, net, 'solo', q)
  transactVisit(s, net, 'solo', order(b, 'leave'))
  const p = passFor(s, 'solo')
  assert.equal(b.lineCount, b.lineLimit - 1)
  assert(!p.queuing && !p.spent)
  transactVisit(s, net, 'solo', q)
  b.price++
  b.running = false
  run(s, net, 1)
  assert(!p.seated && !p.queuing && !p.spent)
  assert.throws(() => transactVisit(s, net, 'solo', q), /Price changed/)
  shop.price = 50
  transactVisit(s, net, 'solo', order(shop, 'buy'))
  run(s, net, 21)
  assert.throws(() => transactVisit(s, net, 'solo', order(shop, 'buy')), /enough cash/)
  assert.equal(p.wallet, 10)
})
test('a multi-station passenger waits for the right train and gets off at the next station', () => {
  const { s, net } = fixture('junction')
  const b = net.rides.find((o) => o.stops?.length)
  const idx = b.extraTrains.findIndex((t) => !t.running && t.dock === 1)
  transactVisit(s, net, 'solo', order(b, 'queue', 1))
  const p = passFor(s, 'solo')
  for (let i = 0; !p.seated && i < 700; i++) run(s, net, 1)
  assert(p.seated)
  if (idx >= 0) assert.equal(p.train, idx + 1)
  assert.equal([b, ...b.extraTrains][p.train].dock, 1)
  const loaded = decodePark(personalSave(s, 'solo'))
  const restored = passFor(loaded.s, 'solo')
  assert.equal(restored.train, p.train)
  for (let i = 0; restored.seated && i < 700; i++) run(loaded.s, loaded.net, 1)
  assert.deepEqual([restored.x, restored.z], b.egress)
  assert.equal(restored.visits, 1)
})
test('co-op wallets stay separate and survive only in their own file saves', () => {
  const { s, net, ride, shop } = fixture()
  transactVisit(s, net, 'solo', order(ride))
  transactVisit(s, net, 'peer', order(shop, 'buy'))
  const copy = decodePark(JSON.stringify(s))
  assert.equal(copy.net.byId[ride.id].lineCount, 1)
  assert.equal(passFor(copy.s, 'peer').wallet, 55)
  const offline = decodePark(personalSave(s, 'peer'))
  assert.equal(offline.s.passes.length, 1)
  assert.equal(offline.net.byId[ride.id].lineCount, 0)
  assert.equal(passFor(offline.s, 'solo').wallet, 55)
  dropPass(s, net, 'solo')
  assert.equal(ride.waiting, 0)
  s.passes[0].wallet = -10
  assert.throws(() => decodePark(JSON.stringify(s)), /Invalid/)
})
test('the guide exposes a working counter for every connected food stand', () => {
  for (const mode of ['pine', 'junction', 'pier', 'valley', 'lake']) {
    const { net, s } = fixture(mode)
    for (const site of counters(net)) {
      const [x, z] = site.at
      assert.ok(net.links[key(x, z)])
      assert.equal(interaction(s, net, { x, z, prefer: site.ride.id }).ride.id, site.ride.id)
    }
  }
})
