import test from 'node:test'
import { strict as assert } from 'node:assert'
import { Coop } from '../src/coop.js'
import { applyEdit, makeEdit } from '../src/edits.js'
import { connect, newPark, person } from '../src/park.js'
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
