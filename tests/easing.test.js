import test from 'node:test'
import assert from 'node:assert/strict'
import { T, V } from '../src/kit.js'
import { connect, goods, newPark, step } from '../src/park.js'
import { attractions } from '../src/rides.js'
import { onRails } from '../src/operations.js'
import { swing, towerHeight, turned } from '../src/rideMotion.js'

const frame = 1 / 60
function open(mode) {
  const s = newPark(mode)
  const net = connect(s)
  const world = new T.Group(),
    animations = []
  attractions(s, world, animations, [])
  const seats = new Map()
  for (const { userData: u } of world.children) if (u.b && u.seat) seats.set(u.b, u.seat.anchor)
  const tick = () => {
    step(s, net, frame)
    for (const animate of animations) animate(s.time, frame)
  }
  // A seat well off the axis, so turning and swinging both show up.
  const at = (b) => {
    const anchor = seats.get(b)
    anchor.updateWorldMatrix(true, false)
    return (onRails(b) ? V() : V(1, -3, 1)).applyMatrix4(anchor.matrixWorld)
  }
  return { s, net, tick, at, rides: [...seats.keys()] }
}

test('no ride lurches at any point in a run', () => {
  for (const mode of ['pine', 'pier', 'junction', 'valley']) {
    const { tick, at, rides } = open(mode)
    tick()
    const seen = new Map(rides.map((b) => [b, { p: at(b), v: null }]))
    for (let i = 0; i < 60 * 45; i++) {
      tick()
      for (const [b, last] of seen) {
        const p = at(b)
        const v = p.distanceTo(last.p) / frame
        if (last.v !== null)
          assert.ok(
            Math.abs(v - last.v) < 0.55,
            b.name + ' jumps from ' + last.v.toFixed(2) + ' to ' + v.toFixed(2),
          )
        last.p = p
        last.v = v
      }
    }
  }
})

test('every ride is at rest while guests board, and the swings and tower are back at the platform', () => {
  const { tick, at, rides } = open('pine')
  const parked = new Map()
  for (let i = 0; i < 60 * 60; i++) {
    const before = new Map(rides.map((b) => [b, b.running ? null : at(b)]))
    tick()
    for (const b of rides) {
      if (b.running || !before.get(b)) continue
      assert.ok(at(b).distanceTo(before.get(b)) < 1e-6, b.name + ' moves while loading')
      if (b.type !== 'ship' && b.type !== 'drop') continue
      const home = parked.get(b) || at(b)
      assert.ok(at(b).distanceTo(home) < 1e-6, b.name + ' stops in a different place')
      parked.set(b, home)
    }
  }
  assert.equal(parked.size, 2)
})

test('closing a ride partway through brings it home empty instead of freezing it', () => {
  for (const type of ['ship', 'drop', 'rocket']) {
    const { s, net, tick, at, rides } = open('pine')
    const b = rides.find((r) => r.type === type)
    while (!(b.running && b.progress > 0.3 && b.progress < 0.6)) tick()
    b.open = false
    const start = at(b)
    tick()
    tick()
    assert.ok(at(b).distanceTo(start) > 0, type + ' keeps moving')
    for (let i = 0; i < 60 * 30; i++) tick()
    assert.equal(b.running, false)
    assert.equal(b.progress, 0)
    assert.ok(!s.people.some((p) => p.seated && p.target === b.id))
    assert.ok(net.byId[b.id])
  }
})

test('the curves start and finish level, and the tower brakes before the ground', () => {
  for (const total of [12, 24]) {
    assert.equal(Math.abs(swing(0, total, 1.27)), 0)
    assert.equal(Math.abs(swing(total, total, 1.27)), 0)
    assert.equal(turned(0, total), 0)
    assert.equal(turned(total, total), 1)
  }
  assert.deepEqual([0, 7, 8.9, 10.45, 13].map(towerHeight), [0, 1, 1, 0, 0])
  const speed = (t) => (towerHeight(t) - towerHeight(t - 0.01)) / 0.01
  assert.ok(Math.abs(speed(10.44)) < 0.1 && speed(9.74) < -1.5)
  assert.equal(goods.drop.time, 13)
})
