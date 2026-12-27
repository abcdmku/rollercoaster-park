import test from 'node:test'
import assert from 'node:assert/strict'
import { cavernLine } from '../src/families.js'
import { design, advance, validateDesign, defaultPiece } from '../src/track.js'
import { newPark, connect, key, goods, person, checkBuild, step, building } from '../src/park.js'
import {
  stations,
  gateChoices,
  changeDraft,
  editTrack,
  autoGates,
  complete,
  missingStation,
  pathSection,
  extendPath,
} from '../src/build.js'
import { decodePark } from '../src/save.js'
import { moveRides, resetRide, joinQueue } from '../src/operations.js'
import { makeEdit, applyEdit } from '../src/edits.js'

const line = () => ({ ...cavernLine(), x: -10, z: 5 })
test('a tunnel needs excavation, costs more, has a depth limit and leaves surface space', () => {
  const s = newPark('free'),
    net = connect(s),
    base = { ...line(), pieces: [] }
  const down = { ...defaultPiece(), slope: -1 }
  const plain = advance(s, net, base, down)
  assert.match(plain.error, /ground/)
  const cut = advance(s, net, base, { ...down, dig: true })
  assert.equal(cut.error, '')
  assert.ok(cut.cost > plain.cost)
  assert.match(
    validateDesign(s, net, { ...base, pieces: Array(9).fill({ ...down, dig: true }) }),
    /depth/,
  )
  const t = design(line())
  assert.equal(t.closed, true)
  assert.equal(t.stops.length, 1)
  assert.equal(t.stops[0].x, 1)
  assert.ok(t.stops[0].u > 0.6 && t.stops[0].u < 0.7)
  assert.match(
    advance(s, net, cut.next, { ...defaultPiece(), kind: 'station', size: 4 }).error,
    /station height/,
  )
  changeDraft(s, net, line())
  const train = complete(s, net)
  const over = connect(s)
  assert.equal(over.below['0,5'], train)
  assert.equal(over.occupied['0,5'], undefined)
  assert.equal(checkBuild(s, over, 'pine', 0, 5, 0), null)
  assert.match(checkBuild(s, over, 'lower', 0, 5, 0), /Tunnel/)
  building(s, 'pine', 0, 5)
  assert.equal(decodePark(JSON.stringify(s)).net.below['0,5'].id, train.id)
})
test('a station can be added by hand and every platform gets distinct gates', () => {
  const s = newPark('free'),
    net = connect(s),
    original = line()
  const draft = { ...original, pieces: [] }
  for (const piece of original.pieces) {
    const next = advance(s, net, draft, piece)
    assert.equal(next.error, '')
    draft.pieces = next.next.pieces
  }
  changeDraft(s, net, draft)
  let b = complete(s, net)
  assert.equal(missingStation(b), 0)
  assert.equal(autoGates(s, connect(s), b).length, 4)
  assert.equal(missingStation(b), -1)
  assert.equal(
    new Set(stations(b).flatMap((st) => Object.values(st.ports).map((c) => key(...c)))).size,
    4,
  )
  for (const [i, st] of stations(b).entries())
    for (const port of Object.values(st.ports))
      assert.ok(gateChoices(b, i).some((slot) => slot.join() === port.join()))
  const ports = stations(b).map((st) => st.ports)
  editTrack(s, b)
  const saved = decodePark(JSON.stringify(s))
  const rebuilt = complete(saved.s, saved.net)
  assert.deepEqual(
    stations(rebuilt).map((st) => st.ports),
    ports,
  )
})
test('the train unloads at the next station and boards only its waiting passengers', () => {
  const s = newPark('valley')
  s.people = []
  const b = s.objects.find((o) => o.blueprint),
    net = connect(s)
  for (const st of stations(b)) assert.ok(st.connected)
  const passengers = stations(b).map((st, i) => {
    const p = person(s, '', st.access)
    p.board = i
    p.target = b.id
    assert.equal(joinQueue(s, p, b, net), true)
    return p
  })
  const [a, c] = passengers
  const move = (dt) =>
    moveRides(
      s,
      net,
      dt,
      goods,
      (_, p) => {
        p.seated = true
        return true
      },
      () => {},
      () => {},
    )
  move(0.1)
  assert.ok(a.queuing && c.queuing)
  for (let i = 0; i < 30 && !a.seated; i++) move(0.1)
  assert.ok(a.seated && c.queuing)
  assert.equal(a.seatIndex, 0)
  move(2)
  assert.equal(b.running, true)
  b.progress = b.stops[0].u - 0.0001
  move(0.1)
  assert.equal(b.dock, 1)
  assert.equal(b.running, false)
  assert.deepEqual([a.x, a.z], b.stops[0].egress)
  assert.equal(a.seatIndex, undefined)
  for (let i = 0; i < 30 && !c.seated; i++) move(0.1)
  assert.ok(c.seated && !c.queuing)
  assert.equal(c.seatIndex, 0)
  const copy = decodePark(JSON.stringify(s))
  assert.equal(copy.s.people.find((p) => p.id === c.id).seatIndex, 0)
  assert.equal(copy.net.byId[b.id].dock, 1)
  move(2)
  b.progress = 0.99999
  move(0.1)
  assert.equal(b.dock, 0)
  assert.deepEqual([c.x, c.z], b.egress)
  resetRide(b, true)
  b.open = false
  for (let j = 0; j < 500 && b.testing; j++) move(0.1)
  assert.ok(b.tested)
  assert.equal(b.dock, 0)
})
test('a ramp can descend into a connected subway and emerge at the correct level', () => {
  const s = newPark('free')
  let c = { x: 0, z: 11, h: 0 }
  const section = (rise, dig = true) => pathSection(s, connect(s), 'path', c, 2, rise, dig)
  assert.match(section(-1, false).error, /Tunnel/)
  for (const rise of [-1, -1, -1, 0, 0, 1, 1, 1, 0]) {
    const p = section(rise)
    extendPath(s, connect(s), 'path', p)
    c = p
  }
  const saved = decodePark(JSON.stringify(s))
  assert.ok(saved.net.links['-9,11'])
  assert.equal(saved.s.decks['-4,11'].low, -3)
  assert.equal(checkBuild(s, saved.net, 'pine', -4, 11, 0), null)
  assert.match(checkBuild(s, saved.net, 'pine', -2, 11, 0), /Path/)
  s.decks['-4,11'].low = -20
  assert.throws(() => decodePark(JSON.stringify(s)))
})
test('cooperative edits keep operating income, live passengers and unrelated arrivals', () => {
  const park = newPark('valley'),
    before = structuredClone(park),
    after = structuredClone(park)
  after.cash -= 30
  after.today -= 30
  after.expenses += 30
  const tree = building(after, 'pine', 25, 27)
  after.objects.find((b) => b.blueprint).price = 4
  const newcomer = person(park, '')
  assert.equal(tree.id, newcomer.id)
  const net = connect(park)
  for (let i = 0; i < 70; i++) step(park, net, 0.1)
  const saved = applyEdit(park, makeEdit(before, after))
  assert.equal(saved.s.cash, park.cash - 30)
  assert.equal(saved.s.time, park.time)
  assert.equal(saved.s.people.length, park.people.length)
  assert.ok(saved.s.people.some((p) => p.id === newcomer.id))
  assert.notEqual(saved.net.occupied['25,27'].id, newcomer.id)
  const train = saved.s.objects.find((b) => b.blueprint)
  assert.equal(train.progress, park.objects.find((b) => b.blueprint).progress)
  assert.equal(train.price, 4)
  const invalid = makeEdit(before, after)
  invalid.fields.paths = {}
  assert.throws(() => applyEdit(park, invalid))
})
test('Copper Valley still loads after a long run and malformed stations are rejected', () => {
  const s = newPark('valley'),
    net = connect(s)
  for (let i = 0; i < 1250; i++) step(s, net, 0.1)
  const copy = decodePark(JSON.stringify(s)),
    train = copy.s.objects.find((b) => b.blueprint)
  assert.ok(train.dispatches > 2 && train.rides > 0)
  train.stops[0].ports.in = train.ports.in
  assert.throws(() => decodePark(JSON.stringify(copy.s)))
})
