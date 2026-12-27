import test from 'node:test'
import assert from 'node:assert/strict'
import { connect, newPark, goods, person, step } from '../src/park.js'
import { joinQueue, queueEntry, seatsPerTrain } from '../src/operations.js'
import { dropPass, passFor, queueParty, rideParty, personalSave, transactVisit } from '../src/visit.js'
import { decodePark } from '../src/save.js'
import { Outing } from '../src/outing.js'

const pair = ['solo', 'guest']
function fixture(mode = 'pine') {
  const s = newPark(mode)
  s.people = []
  s.rating = 0
  const net = connect(s)
  const b = net.rides.find((o) => (mode === 'junction' ? o.stops?.length : o.type === 'wheel'))
  return { s, net, b, order: { id: b.id, index: mode === 'junction' ? 1 : 0, price: b.price } }
}

test('older saves gain seat numbers and a free pair stays together across saves and exits', () => {
  const { s, b, order } = fixture()
  b.running = false
  b.progress = 0
  Object.assign(person(s, '', b.access), { target: b.id, seated: true, wait: 19, train: 0 })
  const loaded = decodePark(JSON.stringify(s))
  assert.equal(loaded.s.people[0].seatIndex, 0)
  assert(queueParty(loaded.s, loaded.net, pair, order))
  for (let i = 0; i < 80 && !loaded.s.passes[1].seated; i++) step(loaded.s, loaded.net, 0.05)
  const [a, c] = loaded.s.passes
  assert.deepEqual([a.seatIndex, c.seatIndex], [2, 3])
  transactVisit(loaded.s, loaded.net, a.pass, { kind: 'leave', id: b.id })
  const saved = decodePark(JSON.stringify(loaded.s)).s
  assert.equal(passFor(saved, c.pass).seatIndex, 3)
  assert.equal(passFor(saved, a.pass).seatIndex, undefined)
})

test('the last single seat cannot split a pair or let someone skip their place', () => {
  const { s, net, b, order } = fixture()
  b.running = false
  b.progress = 0
  for (let i = 1; i < seatsPerTrain(b, goods[b.type]); i++) {
    Object.assign(person(s, '', b.access), { target: b.id, seated: true, wait: 19, train: 0 })
  }
  const sales = s.revenue.rides
  assert(queueParty(s, net, pair, order))
  const later = person(s, '', b.access)
  later.target = b.id
  joinQueue(s, later, b, net)
  step(s, net, 0.1)
  assert.deepEqual(
    s.passes.map((p) => p.position),
    [1, 2],
  )
  assert.equal(later.position, 3)
  assert(s.passes.every((p) => p.queuing && !p.spent))
  s.people.shift()
  net.remote = true
  step(s, net, 0.1)
  assert.equal(s.revenue.rides, sales)
  net.remote = false
  const [a, c] = s.passes
  for (let i = 0; i < 30 && !a.seated; i++) step(s, net, 0.1)
  assert(a.seated && c.queuing && later.queuing)
  assert.equal(s.revenue.rides, sales + b.price)
  for (let i = 0; i < 20 && !c.seated; i++) step(s, net, 0.1)
  assert(a.seated && c.seated && later.queuing)
  assert.equal(a.train, c.train)
  assert.equal(rideParty(s, a).partner, c)
  assert.equal(rideParty(s, c).partner, a)
  assert.equal(s.revenue.rides, sales + 2 * b.price)
  assert.equal(b.rides, 2)
  b.running = true
  b.progress = 0.9999
  step(s, net, 0.1)
  for (const p of [a, c]) {
    assert.deepEqual([p.x, p.z], b.egress)
    assert(!p.party && !p.target)
    assert.equal(p.spent, order.price)
  }
})

test('a group shares the underground stop, train, snapshot and next exit but saves separately', () => {
  const { s, net, b, order } = fixture('junction')
  const party = [...pair, 'third']
  assert(queueParty(s, net, party, order))
  for (let i = 0; i < 700 && s.passes.some((p) => !p.seated); i++) step(s, net, 0.1)
  const saved = decodePark(JSON.stringify(s))
  const [a, c, last] = saved.s.passes
  assert(
    saved.s.passes.every((p) => p.seated && p.board === 1 && p.train === a.train && p.party === a.party),
  )
  assert.equal([b, ...b.extraTrains][a.train].dock, 1)
  assert.equal(rideParty(saved.s, a).partner, c)
  assert.equal(rideParty(saved.s, last).row, 1)
  const personal = decodePark(personalSave(s, 'guest')).s.passes
  assert.equal(personal.length, 1)
  assert(!personal[0].party && personal[0].pass === 'solo')
  for (let i = 0; i < 700 && a.seated; i++) step(saved.s, saved.net, 0.1)
  for (const p of saved.s.passes) {
    assert(!p.seated && !p.party)
    assert.deepEqual([p.x, p.z], b.egress)
    assert.equal(p.visits, 1)
  }
})

test('invalid fares, wallets, station capacity and disconnects never leave partial bookings', () => {
  const { s, net, b, order } = fixture()
  assert.throws(() => queueParty(s, net, pair, { ...order, price: 0 }), /Fare/)
  assert.throws(() => queueParty(s, net, ['a', 'a'], order), /Group/)
  assert.throws(
    () =>
      queueParty(
        s,
        net,
        Array.from({ length: b.lineLimit + 1 }, (_, i) => 'p' + i),
        order,
      ),
    /Group/,
  )
  const customer = { kind: 'queue', ...order }
  for (let i = 1; i < b.lineLimit; i++) transactVisit(s, net, 'ahead' + i, customer)
  assert.equal(queueParty(s, net, pair, order), false)
  assert.equal(passFor(s, 'solo'), undefined)
  assert.throws(() => queueParty(s, net, ['solo', 'ahead1'], order), /busy/)
  dropPass(s, net, 'ahead1')
  assert(queueParty(s, net, pair, order))
  assert.equal(b.lineCount, b.lineLimit)
  dropPass(s, net, 'guest')
  assert.equal(b.lineCount, b.lineLimit - 1)
  assert(passFor(s, 'solo').queuing)
  b.price++
  b.running = false
  step(s, net, 0.1)
  const me = passFor(s, 'solo')
  assert(!me.target && !me.party && !me.spent)
  me.wallet = 0
  assert.throws(() => queueParty(s, net, ['new', 'solo'], { ...order, price: b.price }), /short of cash/)
  assert(!passFor(s, 'new'))
})

test('a lead player can return to the line with a different group without merging bookings', () => {
  const { s, net, order } = fixture()
  queueParty(s, net, pair, order)
  transactVisit(s, net, 'solo', { ...order, kind: 'leave' })
  queueParty(s, net, ['solo', 'third'], order)
  assert.notEqual(passFor(s, 'solo').party, passFor(s, 'guest').party)
  assert.equal(passFor(s, 'solo').party, passFor(s, 'third').party)
})

test('host checks invitation identity, progress to the gate, valid paths and stale requests', () => {
  const { s, net, b, order } = fixture()
  let speed = 0
  const room = {
    id: 'host',
    ready: true,
    host: true,
    members: [
      { id: 'host', slot: 0 },
      { id: 'guest', slot: 1 },
    ],
    send() {},
    sync() {},
    h: {
      park: () => s,
      network: () => net,
      speed: () => speed,
      resume() {
        speed = 1
      },
      update() {},
      note() {},
    },
  }
  const group = new Outing(room)
  const [x, z] = queueEntry(net, b, order.index)
  const pose = { x, z, yaw: 0 }
  group.receivePosition('host', pose)
  group.handle('host', { action: 'invite', ...order })
  const { serial } = group.invite
  group.handle('guest', { action: 'join', serial })
  group.handle('guest', { action: 'queue', serial })
  assert(!group.invite.wait)
  group.handle('host', { action: 'queue', serial })
  assert.equal(speed, 1)
  group.receivePosition('guest', { ...pose, x: 900 })
  group.advance(1000)
  assert(!group.friends[0].pose)
  group.receivePosition('guest', { ...pose, travelling: true })
  group.advance(2000)
  assert.deepEqual(group.invite.ready, ['host'])
  assert(!s.passes?.length)
  group.receivePosition('guest', pose)
  group.advance(3000)
  assert(!group.invite)
  assert.deepEqual(
    s.passes.map((p) => p.pass),
    pair,
  )
  assert.throws(() => group.handle('guest', { action: 'join', serial }), /ended/)
  group.remove('guest')
  assert(!group.poses.has('guest'))
})
