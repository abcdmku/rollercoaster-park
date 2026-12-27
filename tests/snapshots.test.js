import test from 'node:test'
import { strict as assert } from 'node:assert'
import { Coop } from '../src/coop.js'
import { applyEdit, makeEdit } from '../src/edits.js'
import { building, connect, newPark, person } from '../src/park.js'
import { setGate } from '../src/build.js'
import { decodePark } from '../src/save.js'
import { transactVisit } from '../src/visit.js'

// Drive the same state receiver as a guest tab without a socket or timers.
function guest(park) {
  let saved = decodePark(JSON.stringify(park)),
    correction
  const room = Object.assign(Object.create(Coop.prototype), {
    id: 'client',
    code: 'ABCDEF',
    leader: 'host',
    ready: true,
    revision: 0,
    leave: (reason) => assert.fail(reason),
    h: {
      network: () => saved.net,
      park: () => saved.s,
      replace: (next, speed, options) => {
        saved = next
        correction = options.correction
      },
    },
  })
  return {
    initial: saved,
    update: (park, revision = 0) => {
      room.receive({ k: 'state', from: 'host', park: JSON.stringify(park), revision, speed: 1 })
      return { ...saved, correction }
    },
  }
}

test('clock corrections keep ride bindings, both station queues and the path graph', () => {
  const host = newPark('junction')
  host.people = []
  const network = connect(host)
  const train = network.rides.find((b) => b.stops?.length)
  const client = guest(host)
  const ride = client.initial.net.byId[train.id]
  ride.broken = true
  for (const index of [0, 1])
    transactVisit(host, network, 'pass-' + index, {
      kind: 'queue',
      id: train.id,
      index,
      price: train.price,
    })
  const { s, net, correction } = client.update(host)
  assert(correction)
  assert.equal(s, client.initial.s)
  assert.equal(net.links, client.initial.net.links)
  assert.equal(net.trees, client.initial.net.trees)
  assert.equal(net.byId[train.id], ride)
  assert.equal(ride.broken, train.broken)
  assert(net.rides.includes(ride) && net.places.includes(ride))
  assert(Object.values(net.below).includes(ride))
  assert(Object.values(net.occupied).includes(ride))
  for (const [i, stop] of [ride, ...ride.stops].entries()) {
    assert.equal(net.ports[stop.access], ride)
    const trail = net.trails.get(stop)
    assert(trail.length >= 2)
    for (const tile of trail) assert.equal(net.queueOwner[tile], ride)
    assert(net.approaches.has(stop))
    assert.equal(net.queuesBack.get(stop), s.passes[i])
    assert.equal(s.passes[i].id, host.passes[i].id)
    assert.equal(stop.lineCount, 1)
  }
  assert.equal(ride.waiting, 2)
  assert.deepEqual(s, decodePark(JSON.stringify(host)).s)
  delete host.passes
  const empty = client.update(host)
  assert.equal(empty.s.passes, undefined)
  assert.equal(empty.net.queuesBack.size, 0)
  assert.equal(ride.waiting, 0)
})

test('a gate move on unchanged paths invalidates the graph and changes the queue owner tiles', () => {
  const park = newPark('free')
  const ride = building(park, 'tea', 0, 8, 0, { ports: { in: [0, 11, 1], out: [1, 11, 1] } })
  for (const k of ['-1,11', '0,11', '0,12']) park.paths[k] = 'queue'
  const client = guest(park)
  const first = client.initial.net
  ride.ports.in = [-1, 11, 1]
  const { net, correction } = client.update(park)
  assert(!correction)
  assert.notEqual(net.links, first.links)
  assert.equal(first.ports['0,11'], first.byId[ride.id])
  assert.equal(net.ports['0,11'], undefined)
  assert.equal(net.queueOwner['0,11'], net.byId[ride.id])
  assert.equal(net.ports['-1,11'], net.byId[ride.id])
  assert.deepEqual(net.links, connect(park).links)
})

test('the host accepts construction in stages and refuses to open until a separate queue exists', () => {
  let s = newPark('free')
  const id = building(s, 'tea', 0, 8, 0, { open: false }).id
  let net = connect(s)
  function edit(change) {
    const proposed = structuredClone(s)
    const network = connect(proposed)
    change(proposed, network, network.byId[id])
    ;({ s, net } = applyEdit(s, makeEdit(s, proposed), net))
  }
  edit((s, n, b) => setGate(s, n, b, 'in', 0, 11))
  edit((s, n, b) => setGate(s, n, b, 'out', 1, 11))
  const open = (s, n, b) => Object.assign(b, { open: true, access: [0, 11], queueLength: 5 })
  assert.throws(() => edit(open), /Park changed/)
  assert(!net.byId[id].open)
  edit((s) => (s.paths['0,12'] = 'queue'))
  edit(open)
  assert(net.byId[id].open)
  assert.equal(net.byId[id].queueLength, 1)
  assert.throws(() => edit((s) => (s.paths['1,11'] = 'queue')), /Park changed/)
  assert.throws(
    () =>
      edit((s) => building(s, 'drop', -2, 12, 0, { open: false, ports: { in: [0, 12, 0], out: null } })),
    /Park changed/,
  )
  edit((s) => (s.paths['0,12'] = 'path'))
  assert.equal(net.byId[id].open, false)
  assert.equal(net.byId[id].access, null)
})

test('old coaster gates outside the station load closed, while new edits cannot place them', () => {
  const s = newPark('free')
  const ride = building(s, 'junior', 0, 7, 0, { open: false })
  const net = connect(s)
  const proposed = structuredClone(s)
  const old = proposed.objects.find((b) => b.id === ride.id)
  old.ports = { in: [1, 11, 1], out: [0, 11, 1] }
  proposed.paths['1,11'] = proposed.paths['1,12'] = 'queue'
  assert.throws(() => applyEdit(s, makeEdit(s, proposed), net), /Park changed/)
  old.open = true
  const loaded = decodePark(JSON.stringify(proposed)).net.byId[ride.id]
  assert.equal(loaded.open, false)
  assert.equal(loaded.access, null)
  building(proposed, 'oak', 1, 11)
  assert.throws(() => decodePark(JSON.stringify(proposed)), /Invalid park file/)
})

test('changing tile attributes at the same map size invalidates cached routes', () => {
  const park = newPark('valley')
  const initial = decodePark(JSON.stringify(park))
  for (const k of ['paths', 'land', 'decks']) {
    const next = structuredClone(park)
    const id = Object.keys(next[k])[0]
    if (k === 'land') next.land[id].h++
    if (k === 'decks') next.decks[id].dir = (next.decks[id].dir + 2) % 4
    if (k === 'paths') next.paths[id] = next.paths[id] === 'queue' ? 'plank' : 'queue'
    const { net } = decodePark(JSON.stringify(next), initial)
    assert.notEqual(net.links, initial.net.links)
    assert.deepEqual(net.links, connect(next).links)
  }
})

test('layout changes invalidate cached routes and rebuilding a track retires only the old model', () => {
  const park = newPark('valley')
  const client = guest(park)
  const ride = client.initial.net.rides.find((b) => b.stops?.length)
  const neighbor = client.initial.net.rides.find((b) => b !== ride)
  delete park.paths['0,19']
  const edited = client.update(park)
  assert(!edited.correction)
  assert.notEqual(edited.net.links, client.initial.net.links)
  assert.equal(edited.net.byId[ride.id], ride)
  assert.deepEqual(edited.net.links, decodePark(JSON.stringify(park)).net.links)
  const rebuiltTrack = park.objects.find((b) => b.id === ride.id).blueprint
  rebuiltTrack.pieces.find((piece) => piece.kind === 'rail' && !piece.slope && !piece.dig).kind = 'block'
  const rebuilt = client.update(park, 1)
  assert(!rebuilt.correction)
  assert.equal(rebuilt.net.links, edited.net.links)
  assert.notEqual(rebuilt.net.byId[ride.id], ride)
  assert.equal(rebuilt.net.byId[neighbor.id], neighbor)
})

test('a concurrent visitor pass retains its ID when the host applies a staff edit', () => {
  const park = newPark('junction')
  const net = connect(park)
  const ride = net.rides.find((b) => b.stops?.length)
  const proposal = structuredClone(park)
  const hire = person(proposal, 'mechanic')
  const edit = makeEdit(park, proposal)
  transactVisit(park, net, 'friend', { kind: 'queue', id: ride.id, index: 1, price: ride.price })
  const original = JSON.stringify(park)
  assert.equal(hire.id, park.passes[0].id)
  const { s, net: updated, remap } = applyEdit(park, edit, net)
  assert.equal(updated.links, net.links)
  assert.equal(JSON.stringify(park), original)
  assert.equal(s.passes[0].id, hire.id)
  const staffId = new Map(remap).get(hire.id)
  assert.equal(s.people.find((p) => p.id === staffId).job, hire.job)
  s.people[0].name = 'changed'
  assert.equal(JSON.stringify(park), original)
  const malformed = JSON.parse(original)
  malformed.people[0].route = [[2, 1.5]]
  assert.throws(() => decodePark(JSON.stringify(malformed), { s: park, net }))
  assert.equal(JSON.stringify(park), original)
})
