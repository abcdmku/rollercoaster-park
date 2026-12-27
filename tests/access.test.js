import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  active,
  build,
  building,
  checkBuild,
  connect,
  findRoute,
  goods,
  key,
  newPark,
  person,
  step,
} from '../src/park.js'
import { autoGates, gateChoices, gateError, setGate, stations } from '../src/build.js'
import { joinQueue, queueApproach, queueEntry, queueTiles } from '../src/operations.js'
import { decodePark } from '../src/save.js'

function verifyStations(s, net) {
  const claimed = new Set()
  for (const b of net.rides) {
    assert.ok(active(b), b.name + ' ' + b.accessError)
    for (const [index, st] of stations(b).entries()) {
      const line = queueTiles(net, b, index)
      const tail = line.at(-1)
      assert.ok(st.connected && st.queueLength >= 1)
      assert.equal(st.queueLength, line.length - 1)
      assert.deepEqual(line[0], st.ports.in.slice(0, 2))
      assert.deepEqual(st.egress, st.ports.out.slice(0, 2))
      assert.notDeepEqual(st.egress, tail)
      assert.equal(net.links[st.egress].length, 1)
      assert.ok(net.tileIndex[net.links[st.egress][0]] < net.publicCount)
      assert.deepEqual(net.links[line[0]], [line[1]])
      assert.equal(net.ports[st.egress], b)
      assert.equal(net.ports[st.access], b)
      for (const at of line) {
        assert.equal(s.paths[at], 'queue')
        assert.ok(!claimed.has(key(...at)))
        claimed.add(key(...at))
        assert.equal(net.queueOwner[at], b)
        if (at !== line[0]) assert.equal(net.links[at].length, 2)
      }
      const journey = findRoute(net, st.egress, tail)
      assert.deepEqual(journey.at(-1), tail)
      assert(journey.slice(0, -1).every((at) => net.tileIndex[at] < net.publicCount))
    }
  }
  return claimed
}

test('every starter ride has private gates, a painted line and public access at every station', () => {
  for (const mode of ['pine', 'lake', 'pier', 'valley', 'junction']) {
    const s = newPark(mode)
    const net = connect(s)
    const claimed = verifyStations(s, net)
    assert.equal(net.tiles.length, Object.keys(s.paths).length)
    for (const k in s.paths) if (s.paths[k] === 'queue') assert(claimed.has(k))
    for (const b of s.objects)
      if (goods[b.type].group === 'shops') assert(net.tileIndex[b.access] < net.publicCount)
  }
})

test('every flat ride and prebuilt coaster needs gates and a queue in all four orientations', () => {
  for (const g of Object.values(goods)) {
    if (!g.thrill || g.id === 'custom') continue
    for (let rot = 0; rot < 4; rot++) {
      const s = newPark('free')
      build(s, connect(s), g.id, 0, 0, rot)
      const b = s.objects.at(-1)
      const w = ((rot % 2 ? g.d : g.w) + 1) / 2
      const d = ((rot % 2 ? g.w : g.d) + 1) / 2
      for (let x = -w - 2; x <= w + 2; x++)
        for (let z = -d - 2; z <= d + 2; z++)
          if (Math.abs(x) >= w || Math.abs(z) >= d) s.paths[key(x, z)] = 'path'
      for (let z = d; z <= 11; z++) s.paths[key(0, z)] = 'path'
      const empty = connect(s)
      assert.equal(b.access, null)
      assert.equal(b.queueLimit, 0)
      assert.equal(b.open, false)
      assert.deepEqual(autoGates(s, empty, b), ['in', 'out'])
      for (const gate of Object.values(b.ports))
        assert(gateChoices(b).some((g) => g.join() === gate.join()))
      b.open = true
      const n = connect(s)
      verifyStations(s, n)
      assert.equal(b.queueLength, 1)
      build(s, n, 'path', ...queueEntry(n, b))
      assert(!connect(s).places.includes(b))
      assert.equal(b.open, false)
      assert.equal(b.lineLimit, 0)
      assert.match(b.accessError, /Queue path/)
    }
  }
})

test('a shared square cannot serve two entrances or become a gate for another ride', () => {
  const s = newPark('free')
  const a = building(s, 'drop', -3, 12),
    b = building(s, 'drop', 3, 12)
  for (let x = -3; x <= 3; x++) s.paths[key(x, 15)] = 'path'
  for (const [ride, sign] of [
    [a, -1],
    [b, 1],
  ]) {
    setGate(s, connect(s), ride, 'in', sign, 12)
    setGate(s, connect(s), ride, 'out', sign * 3, 14)
    ride.open = true
  }
  build(s, connect(s), 'queue', 0, 12)
  a.open = b.open = true
  const n = connect(s)
  assert.equal(n.places.length, 1)
  assert.equal(a.queueLength + b.queueLength, 1)
  assert.equal(n.queueOwner['0,12'], n.places[0])
  assert.equal(n.places[0].lineLimit, 6)
  const other = building(s, 'drop', 0, 10)
  assert.match(gateError(s, n, other, 'in', 0, 12), /another station/)
  assert.match(checkBuild(s, n, 'queue', 0, 20, 0), /entrance|Blocked/)
})

test('the approach follows the open edge of a single square when guests must turn at the rail', () => {
  const s = newPark('free')
  const b = building(s, 'tea', 0, 8, 0, { ports: { in: [0, 11, 1], out: [1, 11, 1] } })
  s.paths['0,11'] = s.paths['0,12'] = 'queue'
  delete s.paths['0,13']
  const n = connect(s)
  const [x, z] = queueApproach(n, b)
  assert(Math.abs(x - 0.37) < 1e-8 && z === 12)
  assert.deepEqual(findRoute(n, [0, 20], queueEntry(n, b)).at(-2), [1, 12])
  const p = person(s, '', [0, 12])
  p.target = b.id
  assert(joinQueue(s, p, b, n))
  build(s, n, 'remove', 0, 12)
  const after = connect(s)
  assert(!p.queuing && !p.target && !b.open)
  assert(after.tileIndex[[p.x, p.z]] < after.publicCount)
  assert(p.z < 15)
})

test('automatic placement pays for one extra tile and demolition releases both gate footprints', () => {
  const s = newPark('free')
  s.mode = 'pine'
  const b = building(s, 'tea', 0, 8)
  const cash = s.cash
  autoGates(s, connect(s), b)
  const n = connect(s)
  assert.equal(b.queueLength, 1)
  assert(b.access && b.egress)
  const line = queueEntry(n, b)
  assert.deepEqual(autoGates(s, n, b), [])
  assert.equal(s.cash, cash - goods.queue.cost)
  build(s, n, 'remove', b.x, b.z)
  const removed = connect(s)
  assert.equal(removed.ports[b.access], undefined)
  assert.equal(removed.ports[b.egress], undefined)
  assert.equal(s.paths[b.access], 'path')
  assert.equal(s.paths[line], 'queue')
  assert.equal(removed.queueOwner[line], undefined)
})

test('overlapping gates cannot serve a line even if their shared square touches a public path', () => {
  const s = newPark('free')
  const b = building(s, 'tea', 0, 8, 0, { ports: { in: [0, 11, 1], out: [0, 11, 1] } })
  s.paths['0,12'] = 'queue'
  const n = connect(s)
  assert.equal(b.access, null)
  assert.equal(b.queueLimit, 0)
  assert(!n.places.includes(b))
  assert.throws(() => decodePark(JSON.stringify(s)), /Invalid park file/)
})

test('one broken remote station shuts down the route and releases both lines', () => {
  const s = newPark('junction')
  const n = connect(s)
  const b = n.rides.find((ride) => ride.stops?.length)
  const group = stations(b).map((_, i) => {
    const p = person(s, '', queueEntry(n, b, i))
    Object.assign(p, { target: b.id, board: i })
    assert(joinQueue(s, p, b, n))
    return p
  })
  for (const at of queueTiles(n, b, 1).slice(1)) s.paths[at] = 'path'
  const next = connect(s)
  assert(b.connected && !b.stops[0].connected)
  assert.equal(b.access, null)
  assert.equal(b.queueLimit, 0)
  assert.match(b.accessError, /Station 2.*Queue path/)
  assert(group.every((p) => !p.queuing && !p.target))
  assert(!next.places.includes(b))
})

test('a full train walks out of the exit in order, including across a save', () => {
  const s = newPark('lake')
  s.people = []
  const n = connect(s),
    b = n.rides[0]
  b.running = true
  b.progress = 0.99999
  for (let i = 0; i < goods[b.type].seats; i++) {
    const p = person(s, '', b.access)
    Object.assign(p, { target: b.id, seated: true, wait: 1 })
  }
  step(s, n, 0.05)
  const copy = decodePark(JSON.stringify(s))
  const walkers = copy.s.people
  for (const [i, p] of walkers.entries()) {
    assert(!p.seated && p.departing)
    assert.deepEqual([p.x, p.z], b.egress)
    assert.deepEqual(p.route[0], n.links[b.egress][0])
    if (i) assert(p.wait > walkers[i - 1].wait)
  }
  for (let i = 0; i < 125; i++) step(copy.s, copy.net, 0.05)
  assert(walkers.slice(0, goods[b.type].seats).every((p) => !p.departing))
})
