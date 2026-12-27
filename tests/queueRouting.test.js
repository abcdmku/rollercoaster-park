import { test } from 'node:test'
import assert from 'node:assert/strict'
import { building, connect, findRoute, key, newPark, person, plan, rng, step } from '../src/park.js'
import { joinQueue, queueEntry } from '../src/operations.js'
import { decodePark } from '../src/save.js'
import { guestPosition } from '../src/walk.js'

function setup() {
  const s = newPark('free')
  for (let z = 11; z <= 13; z++) s.paths[key(0, z)] = 'queue'
  const ride = building(s, 'tea', 0, 8, 0, {
    ports: { in: [0, 11, 1], out: [1, 11, 1] },
    maxWait: 12,
  })
  const net = connect(s)
  const p = person(s, '', [0, 15], rng(4))
  plan(s, p, net, () => 0.6)
  return { s, net, ride, p }
}

test('visitors approach every starter station from the midway without cutting through the line', () => {
  for (const mode of ['pine', 'lake', 'pier', 'junction', 'valley']) {
    const s = newPark(mode)
    const net = connect(s)
    const lines = new Set([...net.lines.values()].flat().map((c) => key(...c)))
    for (const p of s.people) {
      assert(!lines.has(key(p.x, p.z)))
      if (p.target && p.route.length)
        assert.deepEqual(p.route.at(-1), queueEntry(net, net.byId[p.target], p.board))
    }
    for (const trail of net.lines.values()) {
      const route = findRoute(net, [0, 20], trail.at(-1))
      assert.deepEqual(
        route.filter((c) => lines.has(key(...c))),
        [trail.at(-1)],
      )
    }
  }
})

test('an exit isolated from public footpaths closes the ride and never cuts through its queue', () => {
  const { s, net, ride } = setup()
  const exit = [1, 11]
  assert(findRoute(net, [0, 20], exit).every((c) => s.paths[key(...c)] !== 'queue'))
  delete s.paths['1,12']
  const next = connect(s)
  assert.equal(findRoute(next, [0, 20], exit), null)
  assert.equal(ride.open, false)
  assert.match(ride.accessError, /exit/i)
})

test('even an empty ride requires walking to the tail, down the line and through the gate', () => {
  const { s, net, ride, p } = setup()
  assert.deepEqual(p.route.at(-1), [0, 13])
  let joined = false
  let last = guestPosition(p)
  for (let i = 0; i < 150; i++) {
    step(s, net, 0.05)
    if (p.seated) break
    const at = [...guestPosition(p)]
    assert(Math.hypot(at[0] - last[0], at[1] - last[1]) < 0.1)
    if (p.queuing && !joined) {
      assert.equal(at[0], 0)
      assert(at[1] > 13.3 && at[1] < 13.5)
      joined = true
    }
    assert.equal(ride.income, 0)
    last = at
  }
  assert(joined && p.seated)
  assert(last[1] < 10.6)
  assert.equal(ride.income, ride.price)
})

test('simultaneous walkers leave space at the tail before joining the line', () => {
  const { s, net, ride, p } = setup()
  ride.running = true
  const next = person(s, '', [0, 15], rng(4))
  plan(s, next, net, () => 0.6)
  for (let i = 0; i < 100 && !next.queuing; i++) step(s, net, 0.05)
  assert(p.queuing && next.queuing)
  assert(next.joined > p.joined)
  assert(next.lineDistance - p.lineDistance >= 0.32)
})

test('guests walk back out if the final place is taken as they approach', () => {
  const { s, net, ride, p } = setup()
  ride.running = true
  for (let i = 0; i < 100 && (p.route.length > 1 || p.u < 0.6); i++) step(s, net, 0.05)
  assert(p.approach && !p.queuing)
  for (let i = 0; i < ride.lineLimit; i++) {
    const other = person(s, '', ride.access, rng(i))
    other.target = ride.id
    assert(joinQueue(s, other, ride, net))
  }
  let last = guestPosition(p)
  for (let i = 0; i < 40 && p.target === ride.id; i++) {
    step(s, net, 0.05)
    const at = guestPosition(p)
    assert(Math.hypot(at[0] - last[0], at[1] - last[1]) < 0.1)
    last = at
  }
  assert(!p.queuing && !p.approach)
  assert.notEqual(p.target, ride.id)
})

test('old gate routes and changed queue tails reroute without interrupting a step', () => {
  const { s, ride, p } = setup()
  p.route.push([0, 12], ride.access)
  p.u = 0.6
  const before = guestPosition(p)
  const loaded = decodePark(JSON.stringify(s)).s
  const walker = loaded.people[0]
  assert.deepEqual(walker.route, [
    [0, 14],
    [0, 13],
  ])
  assert.deepEqual(guestPosition(walker), before)
  loaded.paths['0,14'] = 'queue'
  connect(loaded)
  assert.deepEqual(walker.route, [[0, 14]])
  assert.equal(walker.target, ride.id)
  assert.equal(walker.u, 0.6)
})

test('reconnecting a saved line preserves progress and validates the movement fields', () => {
  const { s, net, p } = setup()
  for (let i = 0; i < 100 && !p.queuing; i++) step(s, net, 0.05)
  step(s, net, 0.05)
  assert(p.queuing && p.lineMoving)
  const saved = JSON.stringify(s)
  const copy = decodePark(saved).s.people[0]
  assert.deepEqual(copy.line, p.line)
  assert.equal(copy.lineDistance, p.lineDistance)
  assert.equal(copy.lineMoving, true)
  for (const field of [{ line: [0] }, { lineMoving: 1 }, { lineDistance: '2' }]) {
    const tampered = JSON.parse(saved)
    Object.assign(tampered.people[0], field)
    assert.throws(() => decodePark(JSON.stringify(tampered)), /Invalid park file/)
  }
})
