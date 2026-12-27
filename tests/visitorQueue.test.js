import test from 'node:test'
import assert from 'node:assert/strict'
import { building, connect, key, newPark, pathY, step } from '../src/park.js'
import { queueApproach, queueTiles } from '../src/operations.js'
import { poseInLine } from '../src/queue.js'
import { byGate, Outing } from '../src/outing.js'
import { passFor, queueParty, rideParty, serviceSites, transactVisit } from '../src/visit.js'
import {
  entrances,
  guideTarget,
  guestPosition,
  interaction,
  look,
  retraceQueue,
  startWalk,
  tileOf,
  trackVisitor,
  walkHeight,
  walkStep,
  walkTo,
} from '../src/walk.js'

function fixture(mode = 'pine') {
  const s = newPark(mode)
  s.people = []
  s.rating = 0
  const net = connect(s)
  const group = new Outing({
    id: 'host',
    ready: true,
    host: true,
    members: [
      { id: 'host', slot: 0 },
      { id: 'peer', slot: 1 },
    ],
    send() {},
    sync() {},
    h: { park: () => s, network: () => net, speed: () => 1, update() {} },
  })
  return { s, net, group }
}

test('a one-square queue has one joining point, separate from the exit and next-door shop', () => {
  const s = newPark('free')
  const ride = building(s, 'tea', 0, 8, 0, {
    ports: { in: [0, 11, 1], out: [1, 11, 1] },
    open: true,
  })
  const kiosk = building(s, 'drink', -2, 12)
  s.paths['0,11'] = s.paths['0,12'] = 'queue'
  const net = connect(s)
  const tail = [0, 12]
  assert.deepEqual(
    entrances(net).map((site) => site.at),
    [tail],
  )
  assert.equal(interaction(s, net, { x: 0, z: 12 }).ride, ride)
  assert(byGate(net, { x: 0, z: 12 }, tail))
  assert(!serviceSites(s, net).some((d) => key(...d.at) === key(...tail)))
  assert.equal(interaction(s, net, { x: 0, z: 13 }).ride, kiosk)
  for (const [x, z] of [ride.access, ride.egress]) {
    assert.equal(interaction(s, net, { x, z }), null)
    assert(!byGate(net, { x, z }, tail))
  }

  const camera = startWalk(s, net, { cx: 0, cz: 13 })
  assert(!walkTo(camera, net, ride.access, 'Gate'))
  assert(!walkTo(camera, net, ride.egress, 'Exit'))
  for (const x of [0, 1]) {
    Object.assign(camera, { x, z: 12, yaw: 0 })
    walkStep(camera, net, { forward: 1, run: true }, 0.6)
    assert.deepEqual(tileOf(camera), [x, 12])
  }
  // After the ride, walk back out of the exit and around to the line.
  Object.assign(camera, { x: 1, z: 11 })
  assert(walkTo(camera, net, tail, ride.name))
  for (let i = 0; camera.trip && i < 200; i++) walkStep(camera, net, {}, 0.05)
  assert.deepEqual(tileOf(camera), tail)
  assert(byGate(net, camera, tail))

  s.paths['0,12'] = 'path'
  const changed = connect(s)
  assert.deepEqual(entrances(changed), [])
  assert(!byGate(changed, camera, tail))
  const order = { kind: 'queue', id: ride.id, index: 0, price: ride.price }
  assert.throws(() => transactVisit(s, changed, 'solo', order))
  assert(!passFor(s, 'solo'))
})

test('walkers merge onto the centerline before joining, including the last tick of the route', () => {
  const g = { x: 2, z: 0, route: [[3, 0]], target: 9, u: 0, seed: 3 }
  const out = []
  const [x, z] = guestPosition(g)
  assert.notEqual(z, 0)
  g.u = 0.5
  assert.equal(guestPosition(g, out), out)
  assert.deepEqual(out, [(x + 3) / 2, z / 2])
  g.x = 3
  g.u = 0
  g.route = []
  assert.deepEqual(guestPosition(g), [3, 0])
  g.line = [3, 0]
  assert.deepEqual(guestPosition(g, out), [3, 0])
})

test('the guide and camera enter at the tail, follow the bend and leave on the current tile', () => {
  const { s, net } = fixture()
  const site = entrances(net).find((d) => d.name === 'Firebolt')
  const b = site.ride
  const trail = queueTiles(net, b, 0)
  assert.deepEqual(site.at, trail.at(-1))
  assert.notDeepEqual(site.at, b.access)
  for (const tile of trail) assert.deepEqual(guideTarget(net, ...tile), site.at)
  const camera = startWalk(s, net, { cx: 0, cz: 0 })
  assert(walkTo(camera, net, site.at, site.name))
  for (let i = 0; camera.trip && i < 1200; i++) walkStep(camera, net, {}, 0.05)
  assert.equal(camera.trip, null)
  assert.equal(interaction(s, net, camera).ride, b)
  const order = { kind: 'queue', id: b.id, index: 0, price: b.price }
  transactVisit(s, net, 'solo', order)
  const me = passFor(s, 'solo')
  camera.attached = b.id
  assert.deepEqual(me.line, queueApproach(net, b, 0))
  assert(Math.hypot(camera.x - me.line[0], camera.z - me.line[1]) < 0.001)
  assert.deepEqual(tileOf(camera), site.at)
  const startYaw = camera.yaw
  for (let i = 0; i < 60; i++) {
    const { x, z, yaw } = camera
    step(s, net, 1 / 30)
    trackVisitor(camera, me, net, 1 / 30, false)
    assert(Math.hypot(camera.x - x, camera.z - z) <= 0.05)
    assert(Math.abs(camera.yaw - yaw) <= 0.14)
  }
  assert(Math.cos(camera.yaw - startYaw) < 0.1)
  look(camera, 0.8, 0)
  const bearing = camera.yaw
  trackVisitor(camera, me, net, 0.1, false)
  assert.equal(camera.yaw, bearing)
  const here = tileOf(camera)
  assert.notDeepEqual(here, b.access)
  assert.notDeepEqual(here, site.at)
  transactVisit(s, net, 'solo', { ...order, kind: 'leave' })
  assert.deepEqual([me.x, me.z], here)
  assert.equal(me.spent, 0)
  camera.attached = null
  assert(!interaction(s, net, camera))
  assert(retraceQueue(camera, net))
  for (let i = 0; camera.trip && i < 200; i++) walkStep(camera, net, {}, 0.05)
  assert(byGate(net, camera, site.at))
  assert.equal(interaction(s, net, camera).ride, b)
  assert(!retraceQueue(camera, net), 'already at the back of the line')
  assert.equal(camera.trip, null)
})

test('an invitation gathers everyone at the tail and remote avatars use the live queue pose', () => {
  const { s, net, group } = fixture()
  const { ride, at } = entrances(net).find((d) => d.name === 'Firebolt')
  const invite = { action: 'invite', id: ride.id, index: 0, price: ride.price }
  const arrive = (who, [x, z]) => group.receivePosition(who, { x, z, yaw: 0 })
  arrive('host', ride.access)
  assert.throws(() => group.handle('host', invite), /entrance/)
  arrive('host', at)
  group.handle('host', invite)
  assert.deepEqual(group.invite.at, at)
  const { serial } = group.invite
  group.handle('peer', { action: 'join', serial })
  group.handle('host', { action: 'queue', serial })
  arrive('peer', ride.access)
  group.advance(1000)
  assert(!passFor(s, 'peer'))
  arrive('peer', at)
  group.advance(2000)
  const peer = passFor(s, 'peer')
  assert(peer.queuing)
  for (let i = 0; i < 15; i++) step(s, net, 0.1)
  const { pose } = group.friends[0]
  assert.deepEqual([pose.x, pose.z], peer.line)
  assert.equal(pose.yaw, Math.PI - peer.dir)
})

test('the final step inside a station keeps its deck height and remains visible to friends', () => {
  const { s, net, group } = fixture('junction')
  const { ride, index } = entrances(net).find((d) => d.index === 1)
  const stop = ride.stops[0]
  s.decks = { ...s.decks, [key(...stop.access)]: { low: -3, dir: 0, rise: 0 } }
  transactVisit(s, net, 'peer', { kind: 'queue', id: ride.id, index, price: ride.price })
  const peer = passFor(s, 'peer')
  peer.lineDistance = -0.65
  poseInLine(peer, queueTiles(net, ride, index), stop)
  const camera = { x: 0, z: 0, watch: peer.id, yaw: 0, pitch: 0 }
  trackVisitor(camera, peer, net, 0, false, true)
  assert.notDeepEqual(tileOf(camera), stop.access)
  assert.equal(walkHeight(s, camera), pathY(s, ...stop.access))
  const { pose } = group.friends[0]
  assert.deepEqual([pose.x, pose.z], peer.line)
})

test('seat and row are stable while the next friend walks through the gate', () => {
  const { s, net } = fixture()
  const ride = net.rides.find((r) => r.type === 'wheel')
  ride.running = false
  ride.progress = 0
  const order = { id: ride.id, index: 0, price: ride.price }
  // An existing pass can have a lower id even though they joined second.
  transactVisit(s, net, 'peer', { ...order, kind: 'queue' })
  transactVisit(s, net, 'peer', { ...order, kind: 'leave' })
  assert(queueParty(s, net, ['solo', 'peer'], order))
  const first = passFor(s, 'solo')
  const second = passFor(s, 'peer')
  for (let i = 0; i < 500 && !first.seated; i++) step(s, net, 0.05)
  assert(first.seated && second.queuing)
  const seat = first.seatIndex
  assert.ok(Number.isInteger(seat))
  const reserved = rideParty(s, first)
  assert(reserved.paired && !reserved.partner)
  for (let i = 0; i < 50 && !second.seated; i++) step(s, net, 0.05)
  assert(second.seated)
  assert.equal(first.seatIndex, seat)
  assert.equal(second.seatIndex, seat ^ 1)
  assert.deepEqual(rideParty(s, first), { ...reserved, partner: second })
})
