import test from 'node:test'
import assert from 'node:assert/strict'
import { connect, findRoute, newPark, person, restorePerson, rng, step } from '../src/park.js'
import { joinQueue, queueEntry, unload } from '../src/operations.js'
import { queueParty } from '../src/visit.js'

const snapshot = (s) => JSON.parse(JSON.stringify(s))

test('restored guests keep legacy and staff fields without saving unused movement slots', () => {
  const park = newPark()
  const cleaner = park.people.find((p) => p.job === 'cleaner')
  const saved = { ...snapshot(cleaner), tasks: 18, patrol: { x: 1, z: 2, radius: 6 } }
  assert.deepEqual(snapshot(restorePerson(saved)), saved)

  const net = connect(park)
  const ride = net.rides.find((b) => b.type === 'rocket')
  const p = person(park, '', queueEntry(net, ride))
  p.target = ride.id
  assert(joinQueue(park, p, ride, net))
  const copy = restorePerson(snapshot(p))
  assert.deepEqual(snapshot(copy), snapshot(p))
  unload(copy)
  const left = snapshot(copy)
  for (const key of ['line', 'lineDistance', 'lineMoving', 'position', 'approach', 'train']) {
    assert(!Object.hasOwn(left, key))
  }
})

test('reusing paths rebuilds station queues with the current guests and passes', () => {
  const s = newPark('junction')
  s.people = []
  s.rating = 0
  const net = connect(s)
  const ride = net.rides.find((b) => b.stops?.length)
  const p = person(s, '', queueEntry(net, ride))
  p.target = ride.id
  assert(joinQueue(s, p, ride, net))
  assert(queueParty(s, net, ['solo', 'buddy'], { id: ride.id, index: 1, price: ride.price }))
  for (let i = 0; i < 5; i++) step(s, net, 0.05)
  findRoute(net, [0, 20], ride.access)

  const original = snapshot(s)
  const refresh = (previous) => {
    const copy = snapshot(s)
    copy.people = copy.people.map(restorePerson)
    const current = connect(copy, previous)
    const b = current.byId[ride.id]
    assert.equal(b.waiting, 3)
    assert.equal(current.queuesBack.get(b), copy.people[0])
    assert.equal(current.queuesBack.get(b.stops[0]), copy.passes[1])
    if (previous) {
      assert.equal(current.links, previous.links)
      assert.equal(current.edges, previous.edges)
      assert.equal(current.trees, previous.trees)
    }
    const originalRandom = Math.random
    try {
      Math.random = rng(1937)
      for (let i = 0; i < 225; i++) step(copy, current, 0.1)
    } finally {
      Math.random = originalRandom
    }
    assert.equal(copy.passes[0].spent, ride.price)
    assert.equal(copy.passes[1].spent, ride.price)
    return snapshot(copy)
  }
  assert.deepEqual(refresh(net), refresh())
  assert.deepEqual(snapshot(s), original)
})

test('removing a ride on unchanged paths invalidates queue-aware route trees', () => {
  const s = newPark()
  const net = connect(s)
  const ride = net.rides.find((b) => b.type === 'rocket')
  const tail = queueEntry(net, ride)
  findRoute(net, [0, 20], tail)
  assert(!net.walk.some(([x, z]) => x === tail[0] && z === tail[1]))
  s.objects = s.objects.filter((b) => b !== ride)
  const changed = connect(s, net)
  assert.notEqual(changed.links, net.links)
  assert.notEqual(changed.trees, net.trees)
  assert(!changed.walk.some(([x, z]) => x === tail[0] && z === tail[1]))
  assert.equal(changed.queueOwner[tail], undefined)
  const fresh = connect(snapshot(s))
  assert.deepEqual(changed.walk, fresh.walk)
  assert.deepEqual(findRoute(changed, [0, 20], tail), findRoute(fresh, [0, 20], tail))
})
