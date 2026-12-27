import test from 'node:test'
import assert from 'node:assert/strict'
import { junctionLine, cavernLine } from '../src/families.js'
import { newPark, connect, person, goods, build, key, step } from '../src/park.js'
import { routeHome, design, replaceBrake, validateDesign } from '../src/track.js'
import {
  changeDraft,
  editTrack,
  complete,
  autoGates,
  gateError,
  setGate,
  stations,
} from '../src/build.js'
import {
  capacity,
  resetRide,
  setTrainCount,
  moveRides,
  joinQueue,
  registerTrack,
} from '../src/operations.js'
import {
  count,
  trainLimit,
  vehicles,
  span,
  markers,
  clearAhead,
  validSeparation,
} from '../src/blocks.js'
import { decodePark } from '../src/save.js'
import { applyEdit, makeEdit } from '../src/edits.js'

const roundTrip = (s) => decodePark(JSON.stringify(s))
function makeLine(family = 'railway') {
  const s = newPark('free'),
    net = connect(s)
  changeDraft(s, net, { ...junctionLine(family), x: -10, z: 4 })
  const b = complete(s, net)
  autoGates(s, connect(s), b)
  return { s, b }
}
function metro() {
  const s = newPark('free'),
    net = connect(s)
  const bp = { x: 0, z: 10, base: 0, depth: 3, size: 4, dir: 0, family: 'railway', pieces: [] }
  bp.pieces = routeHome(s, net, bp)
  changeDraft(s, net, bp)
  return { s, b: complete(s, net) }
}
function operate(s, b) {
  const net = connect(s)
  return (dt) =>
    moveRides(
      s,
      net,
      dt,
      goods,
      (_, p) => {
        p.seated = true
        p.wait = 20
        return true
      },
      () => {},
      () => {},
    )
}
test('block brakes leave one section free and reserve track until the tail clears', () => {
  const { s, b } = makeLine()
  assert.equal(markers(b).length, 5)
  assert.equal(trainLimit(b), 4)
  assert.throws(() => setTrainCount(b, 5))
  assert.equal(capacity(b, goods.custom), 36)
  const second = b.extraTrains[0]
  assert.equal(clearAhead(b, 0, b), false)
  second.progress += (span(b) - 0.05) / b.metrics.length
  assert.equal(clearAhead(b, 0, b), false)
  second.progress += 0.1 / b.metrics.length
  assert.equal(clearAhead(b, 0, b), true)
  assert.ok(validSeparation(b))
  setTrainCount(b, 4)
  assert.equal(roundTrip(s).net.byId[b.id].trainCount, 4)
  assert.ok(trainLimit({ ...b, cars: 6 }) < 4)
})
test('a train waits at a brake and resumes after the other clears it', () => {
  const s = newPark('junction'),
    b = s.objects.find((o) => o.blueprint)
  s.people = []
  setTrainCount(b, 4)
  const step = operate(s, b)
  const following = b.extraTrains[0],
    initial = following.progress
  step(0.1)
  assert.ok(following.held)
  assert.equal(following.progress, initial)
  for (let i = 0; i < 200; i++) {
    step(0.1)
    assert.ok(validSeparation(b))
  }
  assert.notEqual(following.progress, initial)
})
test('passengers board two separate trains, and only one group reaches the exit', () => {
  const s = newPark('junction'),
    b = s.objects.find((o) => o.blueprint)
  s.people = []
  const step = operate(s, b)
  const [a, c] = stations(b).map((st, i) => {
    const p = person(s, '', st.access)
    p.target = b.id
    p.board = i
    assert.ok(joinQueue(s, p, b))
    return p
  })
  step(0.1)
  assert(a.queuing && c.queuing)
  for (let i = 0; i < 30 && (!a.seated || !c.seated); i++) step(0.1)
  assert.deepEqual([a.train, c.train], [0, 2])
  const copy = roundTrip(s).s
  assert.deepEqual(
    copy.people.map((p) => p.train),
    [0, 2],
  )
  const returning = b.extraTrains[1]
  // Depart the origin before the other train returns.
  b.running = true
  b.progress = 0.08
  returning.running = true
  returning.progress = 0.99999
  step(0.1)
  assert.ok(a.seated && !c.seated)
  assert.equal(c.train, undefined)
  assert.deepEqual([c.x, c.z], b.egress)
})
test('at full capacity all four track families finish fleet tests with clear separation', () => {
  for (const family of ['railway', 'timber', 'custom', 'flume']) {
    const { s, b } = makeLine(family)
    setTrainCount(b, 4)
    resetRide(b, true)
    const move = operate(s, b)
    registerTrack(
      b,
      Array.from({ length: 200 }, (_, i) => ({
        id: i % 17 ? 'rail' : 'block',
        p: { y: i % 5 },
        t: { y: 0 },
      })),
      b.metrics.length,
    )
    for (let j = 0; j < 1800 && b.testing; j++) {
      move(0.1)
      assert.ok(validSeparation(b))
      if (j === 85) assert.ok(roundTrip(s).net.byId[b.id].testing)
    }
    assert.equal(b.tested, true, family)
    assert.equal(b.income, 0)
    assert.ok(b.distance >= b.metrics.length - 0.001)
    assert.ok(b.maxSpeed > 0)
  }
})
test('entirely buried circuit leaves the surface free and preserves lift gates on edit', () => {
  const { s, b } = metro()
  assert.equal(design(b.blueprint).start.h, -3)
  assert.ok(b.foot.every((c) => connect(s).below[key(...c)] === b))
  autoGates(s, connect(s), b)
  assert.equal(b.ports.in[1], 11)
  b.open = true
  assert.ok(connect(s).byId[b.id].access)
  build(s, connect(s), 'pine', b.x, b.z)
  assert.equal(roundTrip(s).net.occupied['0,10'].type, 'pine')
  b.open = false
  editTrack(s, b)
  const loaded = roundTrip(s),
    rebuilt = complete(loaded.s, loaded.net)
  assert.deepEqual(rebuilt.ports, b.ports)
  build(loaded.s, connect(loaded.s), 'remove', b.x, b.z, 0, { rideId: b.id })
  assert.equal(connect(loaded.s).occupied['0,10'].type, 'pine')
  assert.equal(connect(loaded.s).below['0,10'], undefined)
})
test('underground gates accept aligned tunnel paths and reject slopes and shallow platforms', () => {
  const { s, b } = metro()
  const bp = { ...b.blueprint, depth: 2 }
  assert.throws(() => design(bp))
  const low = { ...b.blueprint, depth: 3, base: 0, pieces: [] }
  const free = newPark('free')
  free.land['1,10'] = { kind: 'grass', h: -2 }
  assert.match(validateDesign(free, connect(free), low), /cover/)
  s.decks = { '0,11': { dir: 2, rise: 1, low: -8 } }
  assert.match(gateError(s, connect(s), b, 'in', 0, 11), /level path/)
  s.decks['0,11'].rise = 0
  setGate(s, connect(s), b, 'in', 0, 11)
  assert.equal(roundTrip(s).s.decks['0,11'].low, -8)
})
test('retrofitting level track changes price and markers without moving stations or changing length', () => {
  const bp = cavernLine(),
    t = design(bp)
  const site = t.sites.at(-1),
    next = replaceBrake(bp, site),
    modified = design(next)
  assert.equal(modified.closed, true)
  assert.equal(modified.blocks.length, t.blocks.length + 1)
  assert.deepEqual(t.stops, modified.stops)
  assert.ok(modified.cost > t.cost)
  assert.deepEqual(replaceBrake(next, site), bp)
  assert.throws(() => replaceBrake(bp, { index: 0 }))
})
test('saves reject overlapping vehicles, fabricated fleet sizes and invalid tickets', () => {
  const s = newPark('junction')
  const b = s.objects.find((b) => b.blueprint)
  const old = b.extraTrains[0].progress
  b.extraTrains[0].progress = 0
  assert.throws(() => roundTrip(s))
  b.extraTrains[0].progress = old
  b.trainCount = 6
  assert.throws(() => roundTrip(s))
  b.trainCount = 3
  Object.assign(s.people[5], { seated: true, target: b.id, train: 3 })
  assert.throws(() => roundTrip(s))
})
test('co-op carries fleet changes and train movement through the host save validator', () => {
  const { s, b } = makeLine()
  const after = structuredClone(s)
  setTrainCount(
    after.objects.find((o) => o.id === b.id),
    1,
  )
  const reduced = applyEdit(s, makeEdit(s, after))
  assert.equal(count(reduced.net.byId[b.id]), 1)
  const restored = applyEdit(reduced.s, makeEdit(after, s))
  assert.equal(count(restored.net.byId[b.id]), 3)
  const active = newPark('junction'),
    net = connect(active),
    train = net.rides[0]
  for (let i = 0; i < 700; i++) {
    step(active, net, 0.1)
    assert.ok(validSeparation(train))
  }
  assert.ok(train.dispatches > 5 && train.rides > 0)
  assert.equal(roundTrip(active).net.rides[0].dispatches, train.dispatches)
})
