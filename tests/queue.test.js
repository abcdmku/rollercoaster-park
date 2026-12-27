import test from 'node:test'
import assert from 'node:assert/strict'
import { connect, newPark, person, step } from '../src/park.js'
import { joinQueue, queueApproach, queueEntry, queueTiles } from '../src/operations.js'
import { queueParty } from '../src/visit.js'
import { decodePark } from '../src/save.js'

function fixture(n) {
  const s = newPark()
  s.people = []
  s.rating = 0
  const net = connect(s)
  const ride = net.rides.find((b) => b.type === 'rocket')
  ride.running = true
  ride.progress = 0
  for (let i = 0; i < n; i++) {
    const p = person(s, '', queueEntry(net, ride))
    p.target = ride.id
    p.approach = queueApproach(net, ride)
    assert(joinQueue(s, p, ride, net))
  }
  return { s, net, ride }
}

test('a full winding queue advances in order through each bend and the actual gate', () => {
  const { s, net, ride } = fixture(30)
  const line = [...s.people]
  const dt = 0.05
  assert.equal(ride.lineLimit, line.length)
  for (let tick = 0; tick < 165; tick++) {
    const before = line.map((p) => [...p.line])
    step(s, net, dt)
    for (const [i, p] of line.entries()) {
      const [x, z] = before[i]
      assert(Math.hypot(x - p.line[0], z - p.line[1]) <= 1.31 * dt)
      if (i) assert(p.lineDistance >= line[i - 1].lineDistance)
    }
  }
  for (const [i, p] of line.entries()) {
    assert(!p.lineMoving)
    if (i) {
      const q = line[i - 1]
      const separation = Math.hypot(q.line[0] - p.line[0], q.line[1] - p.line[1])
      assert(separation > 0.24 && separation < 0.34)
    }
  }
  ride.running = false
  ride.progress = 0
  for (let i = 0; i < 80 && ride.rides < 6; i++) {
    const before = ride.rides
    const head = line[before]
    const [x, z] = head.line
    step(s, net, dt)
    assert(!ride.running)
    assert.equal(ride.waiting, line.length - ride.rides)
    if (head.seated) {
      assert.equal(ride.rides, before + 1)
      assert.equal(x, ride.access[0])
      assert(z < ride.access[1] - 0.6)
      assert.equal(head.line, undefined)
      assert.equal(head.spent, ride.price)
    } else assert.equal(ride.rides, before)
  }
  assert.equal(ride.rides, 6)
})

test('legacy lines recover their places, then survive shortening, closure and re-entry', () => {
  const { s, ride } = fixture(7)
  for (const p of s.people) {
    delete p.lineDistance
    delete p.lineMoving
    p.line = [...ride.access]
  }
  const restored = decodePark(JSON.stringify(s)).s
  const [a, b] = restored.people
  assert(a.lineDistance < 0 && b.lineDistance > 0)
  restored.paths['-17,9'] = 'path'
  const net = connect(restored)
  const shortened = net.byId[ride.id]
  assert.equal(shortened.queueLength, 1)
  assert.equal(shortened.waiting, 6)
  assert.equal(net.queuesBack.get(shortened), restored.people[5])
  assert(restored.people.slice(6).every((p) => !p.line && !p.target))
  assert(a.line[1] < b.line[1])
  shortened.open = false
  connect(restored)
  assert(restored.people.every((p) => !p.queuing && !p.line && p.lineDistance === undefined))
  shortened.open = true
  const reopened = connect(restored)
  a.target = shortened.id
  assert(joinQueue(restored, a, shortened, reopened))
  assert.equal(a.position, 1)
  assert.equal(shortened.waiting, 1)
})

test('nearby stations cannot claim the same tile and remote parties wait for a docked host train', () => {
  const s = newPark('junction')
  s.people = []
  s.rating = 0
  const net = connect(s)
  const painted = [...net.lines.values()].flat().map((tile) => tile.join(','))
  assert.equal(new Set(painted).size, painted.length)
  const ride = net.rides.find((b) => b.stops?.length)
  assert.equal(queueTiles(net, ride, 1).length, 3)
  const order = { id: ride.id, index: 1, price: ride.price }
  assert(queueParty(s, net, ['solo', 'buddy'], order))
  net.remote = true
  for (let i = 0; i < 40; i++) step(s, net, 0.1)
  const [first, second] = s.passes
  assert(first.lineDistance < -0.6)
  assert(first.queuing && second.queuing)
  assert(!ride.extraTrains[1].running)
  assert.equal(ride.rides, 0)
  net.remote = false
  step(s, net, 0.1)
  assert.equal(first.train, 2)
  assert(second.queuing)
  // Even if another train becomes available, the party has reserved this one.
  ride.running = false
  ride.dock = 1
  for (let i = 0; i < 10 && !second.seated; i++) step(s, net, 0.1)
  assert.equal(second.train, first.train)
  assert.equal(ride.rides, 2)
})
