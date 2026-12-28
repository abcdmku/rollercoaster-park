import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  newPark,
  step,
  connect,
  goods,
  person,
  building,
  checkBuild,
  key,
  DAY,
  active,
  plan,
} from '../src/park.js'
import { createScenario } from '../src/scenarios.js'
import { decodePark } from '../src/save.js'
import { design, validateDesign, defaultPiece } from '../src/track.js'
import { template, families } from '../src/families.js'
import { autoGates, editTrack, complete, changeDraft } from '../src/build.js'
import { capacity, queueEntry, resetRide, registerTrack, runTime } from '../src/operations.js'
import {
  score,
  available,
  dailyManagement,
  advertise,
  welcomeGuest,
  checkGoal,
  priceFor,
} from '../src/management.js'

function run(s, n, time) {
  for (let i = 0; i < Math.round(time * 10); i++) step(s, n, 0.1)
}
const load = (s) => decodePark(JSON.stringify(s))
const options = {
  name: 'June Hill',
  map: 'free',
  cash: 20000,
  days: 60,
  goal: 'sales',
  target: 10000,
  research: true,
}

test('all preset circuits close in four orientations and survive a ride edit and reload', () => {
  for (const family of Object.keys(families))
    for (let dir = 0; dir < 4; dir++) {
      let s = newPark('free'),
        n = connect(s)
      const t = { ...template(family), dir, z: -4 }
      assert.ok(design(t).closed)
      assert.equal(validateDesign(s, n, t), '')
      changeDraft(s, n, t)
      let b = complete(s, n)
      b.pace = 2
      b.laps = 2
      b.inspect = 7
      b.carColor = '#478abc'
      editTrack(s, b)
      const restored = load(s)
      b = complete(restored.s, restored.net)
      assert.equal(b.blueprint.family, family)
      assert.equal(b.carColor, '#478abc')
      assert.equal(b.laps, 2)
      assert.equal(b.inspect, 7)
      assert.ok(load(restored.s))
    }
  for (const family of ['flume', 'railway', 'timber'])
    assert.throws(
      () => design({ ...template(family), pieces: [{ ...defaultPiece(), kind: 'loop' }] }),
      /cannot use/,
    )
})
test('pier paths connect, ride seats discharge, and longer sessions can be restored', () => {
  let s = newPark('pier'),
    n = connect(s)
  assert.equal(Object.keys(n.links).length, Object.keys(s.paths).length)
  assert.equal(score(s), 2)
  assert.equal(n.rides.length, 5)
  assert.ok(n.rides.every(active))
  run(s, n, DAY * 4)
  assert.ok(n.rides.every((b) => b.dispatches > 0 && b.income > 0))
  let restored = load(s)
  assert.equal(restored.s.sales, s.sales)
  run(restored.s, restored.net, 47)
  assert.ok(restored.s.sales > s.sales)
  assert.ok(load(restored.s))
})
test('FIFO boarding, full queues, timed dispatch, laps and scheduled unloading', () => {
  const s = newPark('free')
  s.paths['0,11'] = 'queue'
  s.paths['0,12'] = 'queue'
  let b = building(s, 'tea', 0, 8, 0, {
    ports: { in: [0, 11, 1], out: [1, 11, 1] },
    minLoad: 1,
    maxWait: 4,
    laps: 2,
  })
  const n = connect(s)
  b.running = true
  const waiting = Array.from({ length: 7 }, () => {
    const p = person(s, '', [0, 12])
    p.target = b.id
    return p
  })
  run(s, n, 0.2)
  assert.equal(b.queueLimit, 6)
  assert.ok(waiting.slice(0, 6).every((p) => p.queuing))
  assert.ok(!waiting[6].queuing)
  // Keep the rejected visitor away during the timed dispatch. Otherwise
  // their next random destination can be this same ride, holding the gate.
  waiting[6].wait = 8
  run(s, n, 2)
  for (const [i, p] of waiting.slice(0, 6).entries()) {
    assert.equal(p.line[0], 0)
    if (i) assert.ok(p.line[1] - waiting[i - 1].line[1] > 0.3)
  }
  assert.equal(b.income, 0)
  b.running = false
  b.progress = 0
  for (let i = 0; i < 30 && b.rides < 6; i++) {
    const before = b.rides
    run(s, n, 0.1)
    assert(b.rides - before <= 1, 'only one guest may enter at a time')
    assert(waiting.slice(0, b.rides).every((p) => p.seated))
  }
  assert.equal(b.rides, 6)
  assert.equal(b.income, b.price * 6)
  run(s, n, 3 - b.loading)
  assert.equal(b.running, false)
  run(s, n, 1.1)
  assert.ok(b.running)
  run(s, n, goods.tea.time)
  assert.ok(waiting[0].seated)
  run(s, n, goods.tea.time)
  assert.ok(!waiting[0].seated)
  assert.deepEqual([waiting[0].x, waiting[0].z], [1, 11])
})
test('registered track speed, dispatch parameters and test progress share a clock', () => {
  let s = newPark('free')
  const b = building(s, 'junior', 0, 7, 0, { open: false, pace: 2, laps: 2, cars: 6 })
  const n = connect(s)
  resetRide(b, true)
  registerTrack(
    b,
    [
      { p: { y: 1 }, id: 'chain' },
      { p: { y: 1 }, id: 'chain' },
    ],
    12.6,
  )
  assert.equal(capacity(b, goods.junior), 12)
  // Two laps at a steady 2.1 take ten seconds, plus one gentle start and stop.
  const expected = runTime(b, goods.junior)
  assert.ok(expected > 10.2 && expected < 10.8, String(expected))
  run(s, n, 9)
  assert.ok(b.testing)
  run(s, n, 2)
  assert.ok(b.tested && !b.testing)
  assert.ok(Math.abs(b.testTime - expected) < 0.35, String(b.testTime))
  assert.ok(b.maxSpeed > 2.5)
  assert.equal(b.income, 0)
})
test('research funding saves partial progress and unlocks tools only after completion', () => {
  let s = createScenario(options)
  s.lab.target = 'planes'
  assert.match(checkBuild(s, connect(s), 'planes', 0, 0, 0), /Research/)
  dailyManagement(s)
  s.lab.target = 'railway'
  s.lab.budget = 3
  dailyManagement(s)
  s = load(s).s
  assert.equal(s.lab.progress.planes, 1)
  assert.equal(s.lab.progress.railway, 2)
  s.lab.target = 'planes'
  dailyManagement(s)
  dailyManagement(s)
  assert.ok(available(s, 'planes'))
  assert.equal(checkBuild(s, connect(s), 'planes', 0, 0, 0), null)
  assert.equal(s.cash, 20000 - 35 - 3 * 75)
  assert.equal(s.lab.target, 'timber')
  let progress = JSON.stringify(s.lab.progress)
  s.cash = 0
  dailyManagement(s)
  assert.equal(JSON.stringify(s.lab.progress), progress)
})
test('marketing vouchers work once and a campaign cannot be double billed', () => {
  let s = newPark('lake'),
    n = connect(s),
    ride = n.rides[0]
  const cash = s.cash
  advertise(s, 'ticket', 7, ride.id)
  assert.throws(() => advertise(s, 'poster', 3), /already/)
  assert.equal(s.cash, cash - 38 * 7)
  const p = person(s, '', queueEntry(n, ride))
  welcomeGuest(s, p)
  assert.equal(priceFor(ride, p), 0)
  p.target = ride.id
  for (let i = 0; i < 300 && !p.seated; i++) run(s, n, 0.1)
  assert(p.seated)
  assert.equal(p.spent, s.fee)
  assert.equal(priceFor(ride, p), ride.price)
  assert.equal(s.campaign.redeemed, 1)
  s.time = DAY * 8
  dailyManagement(s)
  assert.ok(load(s).s.campaign.finished)
})
test('maintenance patrols restrict service destinations and support interval inspections', () => {
  const s = newPark('free')
  let b = building(s, 'tea', 0, 8, 0, { inspect: 3 })
  autoGates(s, connect(s), b)
  b.open = true
  s.time = DAY * 4
  let p = person(s, 'mechanic')
  const n = connect(s)
  p.patrol = { x: 0, z: 18, radius: 3 }
  plan(s, p, n)
  assert.ok(!p.service)
  p.patrol = { x: 0, z: 12, radius: 3 }
  plan(s, p, n)
  assert.equal(p.service, b.id)
  run(s, n, 12)
  assert.equal(p.tasks, 1)
  assert.ok(b.lastInspection > DAY * 4)
  assert.deepEqual(load(s).s.people.find((o) => o.id === p.id).patrol, p.patrol)
})
test('custom objectives award one bonus and honor the deadline', () => {
  let s = createScenario(options)
  const initial = s.cash
  s.sales = options.target
  checkGoal(s, 100)
  checkGoal(s, 101)
  assert.equal(s.cash, initial + 5000)
  assert.equal(s.goal, 1)
  let t = createScenario({ ...options, map: 'pier', goal: 'coasters', target: 4 })
  assert.ok(load(t))
  t.time = options.days * DAY
  checkGoal(t, 100)
  assert.equal(t.goal, -1)
})
test('old saves migrate safely, corrupted operating values and projects are rejected', () => {
  const s = newPark()
  delete s.lab
  for (let p of s.people) {
    delete p.wallet
    delete p.nausea
  }
  let { s: restored, net } = load(s)
  assert.ok(restored.lab)
  assert.ok(restored.people.every((p) => Number.isFinite(p.wallet)))
  net.rides[0].cars = 9999
  assert.throws(() => load(restored))
  net.rides[0].cars = 5
  restored.lab.target = 'not-a-project'
  assert.throws(() => load(restored))
})
