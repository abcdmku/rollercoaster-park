import test from 'node:test'
import assert from 'node:assert/strict'
import { connect, newPark, key, pathLink } from '../src/park.js'
import {
  walkStep,
  walkHeight,
  nearby,
  entrances,
  walkTo,
  trackVisitor,
  startWalk,
  tileOf,
  recoverWalk,
  look,
} from '../src/walk.js'

function start(mode, cx = 0, cz = 0) {
  const s = newPark(mode),
    net = connect(s)
  return { s, net, p: startWalk(s, net, { cx, cz }) }
}

test('guide reaches every starter ride entrance and faces the right station without editing the park', () => {
  for (const mode of ['pine', 'junction', 'lake', 'valley', 'pier']) {
    const { s, net, p } = start(mode)
    const original = JSON.stringify(s)
    assert.ok(entrances(net).length)
    for (const site of entrances(net)) {
      const walker = { ...p }
      assert(walkTo(walker, net, site.at, site.name))
      for (let i = 0; walker.trip && i < 840; i++) {
        const [x, z] = tileOf(walker)
        walkStep(walker, net, { run: i % 3 === 0 }, 0.12)
        const [a, b] = tileOf(walker)
        if (a !== x || b !== z) assert(pathLink(s, x, z, a, b))
      }
      assert.equal(walker.trip, null, site.name)
      assert.deepEqual(tileOf(walker), site.at)
      assert.equal(nearby(walker, net)?.index, site.index)
      assert.equal(nearby(walker, net)?.ride.id, site.ride.id)
      assert(Math.cos(walker.yaw - ((site.dir - 1) * Math.PI) / 2) > 0.999)
    }
    assert.equal(JSON.stringify(s), original)
  }
})

test('ramp height is continuous from both directions under the Copper Valley pond', () => {
  const { s, net, p } = start('valley', 18, -3)
  assert.equal(walkHeight(s, p), 0)
  p.yaw = Math.PI
  for (const forward of [1, -1]) {
    for (let i = 0; i < 110; i++) {
      const last = walkHeight(s, p)
      walkStep(p, net, { forward }, 0.044)
      const h = walkHeight(s, p)
      assert(Math.abs(h - last) < 0.04)
      // The flat tunnel spans tiles 1 through 4, between two three-tile ramps.
      if (p.z > 0.5 && p.z < 4.5) assert(Math.abs(h + 1.14) < 0.0001)
      if (i === 55) {
        walkStep(p, net, { right: 1, run: true }, 0.7)
        assert.equal(Math.round(p.x), 18)
        assert.equal(walkHeight(s, p), h)
      }
    }
    assert.equal(Math.round(p.z), forward === 1 ? 8 : -3)
    assert.equal(walkHeight(s, p), 0)
  }
  for (let dir = 0; dir < 4; dir++) {
    const ramp = { decks: { '0,0': { dir, low: 2, rise: 1 } } }
    const [dx, dz] = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ][dir]
    const hi = walkHeight(ramp, { x: 0.49 * dx, z: 0.49 * dz })
    const lo = walkHeight(ramp, { x: -0.49 * dx, z: -0.49 * dz })
    assert(hi > 1.13 && lo < 0.77)
  }
})

test('manual movement respects a gap even at running speed and slides along the edge', () => {
  const { net, p } = start('free', 0, 15)
  p.yaw = 0
  walkStep(p, net, { right: -1, forward: 1, run: true }, 0.87)
  assert(p.x >= -0.34 && p.x < -0.2)
  assert(p.z < 13)
  walkStep(p, net, { forward: 1, run: true }, 2)
  assert(p.z > 10.65 && p.z < 10.8)
  assert.equal(walkTo(p, net, [5, 4], 'No path'), false)
})

test('turning or looking can follow a route while steering takes over', () => {
  const { net, p } = start('pine')
  walkTo(p, net, [0, 20], 'Park entrance')
  look(p, 1.1, 9)
  assert(p.pitch < Math.PI / 2)
  const yaw = p.yaw
  walkStep(p, net, {}, 0.1, true)
  assert(p.trip)
  assert.equal(p.yaw, yaw)
  assert.equal(p.bob, 0)
  walkStep(p, net, { forward: 1 }, 0.1)
  assert.equal(p.trip, null)
})

test('a host removing a path safely relocates the local walk and clears an unreachable trip', () => {
  const { s, net, p } = start('free', 0, 13)
  walkTo(p, net, [0, 11], 'Walk')
  for (let x of [0, 1]) delete s.paths[key(x, 14)]
  const updated = connect(s)
  assert(recoverWalk(p, updated))
  assert(updated.links[key(...tileOf(p))])
  assert.equal(p.trip, null)
  assert.equal(recoverWalk(p, { links: {} }), false)
})

test('follow uses the live guest position on a path, in a queue and while looking around', () => {
  const { net, p } = start('pine')
  const guest = { route: [[0, 6]], x: 0, z: 7, u: 0.7, dir: Math.PI }
  p.watch = 1
  trackVisitor(p, guest, net, 0.2, true)
  assert.equal(p.z, 6.3)
  assert.equal(p.bob, 0)
  look(p, 1, 0)
  guest.route = []
  guest.line = [4, -2.7]
  guest.queuing = true
  const yaw = p.yaw
  const { x, z } = p
  trackVisitor(p, guest, net, 0.1, false)
  assert(Math.hypot(p.x - x, p.z - z) <= 0.56)
  assert.equal(p.yaw, yaw)
  for (let i = 0; i < 30; i++) trackVisitor(p, guest, net, 0.1, false)
  assert.equal(p.x, 4)
  assert.equal(p.z, -2.7)
})
