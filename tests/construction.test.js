import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  newPark,
  connect,
  building,
  goods,
  active,
  checkBuild,
  step,
  person,
  build,
  key,
} from '../src/park.js'
import { design, advance, defaultPiece, routeHome, validateDesign, stationTiles } from '../src/track.js'
import {
  changeDraft,
  editTrack,
  complete,
  setGate,
  autoGates,
  extendPath,
  pathSection,
} from '../src/build.js'
import { decodePark } from '../src/save.js'

const start = (dir = 0) => ({ x: 0, z: 0, dir, base: 0, size: 4, pieces: [] })
const rail = (values = {}) => ({ ...defaultPiece(), ...values })
function close(s, net, plan) {
  return { ...plan, pieces: [...plan.pieces, ...routeHome(s, net, plan)] }
}
test('quarter turns close precisely in all four station orientations', () => {
  for (let dir = 0; dir < 4; dir++) {
    let b = start(dir),
      bend = rail({ kind: 'right', radius: 2, roll: 1 })
    b.pieces = [bend, bend, ...Array.from({ length: b.size }, () => rail()), bend, bend]
    let trace = design(b)
    assert.equal(trace.closed, true)
    assert.deepEqual(trace.start, trace.end)
    assert.equal(stationTiles(b).length, 4)
    assert.ok(trace.points.some((p) => p[3] > 0.5))
    const s = newPark('free')
    assert.equal(validateDesign(s, connect(s), b), '')
  }
})
test('construction is priced by piece, saved mid-build, and refundable', () => {
  let s = newPark('free'),
    net = connect(s)
  s.mode = 'pine'
  let initial = s.cash
  changeDraft(s, net, start())
  assert.equal(initial - s.cash, 1300)
  let next = advance(s, net, s.draft, rail({ slope: 1, chain: true }))
  assert.equal(next.error, '')
  changeDraft(s, net, next.next)
  assert.equal(initial - s.cash, next.trace.cost)
  assert.match(checkBuild(s, net, 'wheel', 0, 0, 0), /Unfinished/)
  const loaded = decodePark(JSON.stringify(s))
  assert.deepEqual(design(loaded.s.draft).end, next.end)
  changeDraft(s, net, start())
  changeDraft(s, net, null)
  assert.equal(s.cash, initial)
  assert.equal(s.expenses, 0)
  s.cash = 800
  assert.throws(() => changeDraft(s, net, start()), /cash/)
  assert.equal(s.draft, null)
})
test('slope transitions, launch, loop, return track and two ports survive reload', () => {
  let s = newPark('free'),
    n = connect(s),
    b = { ...start(), z: 10 }
  b.pieces = [
    rail({ slope: 1, chain: true }),
    rail({ slope: 1, chain: true }),
    rail({ slope: -2 }),
    rail({ kind: 'boost' }),
    rail({ kind: 'loop' }),
    rail({ kind: 'brake' }),
  ]
  let partial = design(b)
  let apex = partial.samples[36]
  assert.equal(apex[1], 1)
  assert.ok(partial.samples[37][1] - partial.samples[35][1] > 0.15)
  assert.equal(validateDesign(s, n, b), '')
  changeDraft(s, n, close(s, n, b))
  let coaster = complete(s, n)
  assert.ok(coaster.metrics.peak > 4)
  assert.equal(s.draft, null)
  n = connect(s)
  assert.throws(() => setGate(s, n, coaster, 'in', -7, -7), /side/)
  setGate(s, n, coaster, 'in', 0, 11)
  assert.throws(() => setGate(s, n, coaster, 'out', 0, 11), /already/)
  setGate(s, n, coaster, 'out', 1, 11)
  coaster.open = true
  assert.equal(connect(s).places.length, 0)
  assert.match(coaster.accessError, /Queue path/)
  build(s, connect(s), 'queue', 0, 12)
  coaster.open = true
  n = connect(s)
  assert.ok(active(coaster))
  let p = person(s, '', [0, 12])
  p.target = coaster.id
  step(s, n, 0.1)
  assert(p.queuing && !p.seated)
  for (let i = 0; i < 20 && !p.seated; i++) step(s, n, 0.1)
  assert.equal(p.wait, goods.custom.time)
  p.wait = 0.01
  step(s, n, 0.1)
  assert.deepEqual([p.x, p.z], [1, 11])
  let saved = decodePark(JSON.stringify(s))
  assert.equal(saved.net.places[0].metrics.length, coaster.metrics.length)
  assert.ok(design(saved.net.places[0].blueprint).closed)
})
test('track will not overlap itself or run below ground', () => {
  let s = newPark('free'),
    n = connect(s)
  let b = start()
  assert.match(advance(s, n, b, rail({ slope: -1 })).error, /ground/)
  let turn = rail({ kind: 'left' })
  b.pieces = [turn, turn, turn, turn]
  assert.match(validateDesign(s, n, b), /collide/)
  assert.throws(() => complete({ ...s, draft: { ...b, pieces: [] } }, n), /return/)
})
test('both gate paths are required, closing and testing remove the ride from routing', () => {
  let s = newPark('free')
  let b = building(s, 'tea', 0, 8, 0, { ports: { in: null, out: null } })
  let n = connect(s)
  assert.equal(n.places.length, 0)
  assert.deepEqual(autoGates(s, n, b), ['in', 'out'])
  b.open = true
  n = connect(s)
  assert.equal(n.places[0], b)
  b.testing = true
  assert.equal(connect(s).places.length, 0)
  b.testing = false
  setGate(s, n, b, 'out', 0, 5)
  b.open = true
  assert.equal(connect(s).places.length, 0)
})
test('guests can traverse a raised walkway but cannot enter a ramp sideways', () => {
  let s = newPark('free'),
    cursor = { x: 1, z: 13, h: 0 }
  for (let slope of [1, 0, 0, -1, 0]) {
    let n = connect(s),
      p = pathSection(s, n, 'plank', cursor, 0, slope)
    assert.ok(!p.error, p.error)
    extendPath(s, n, 'plank', p)
    cursor = p
  }
  build(s, connect(s), 'path', 2, 12)
  let links = connect(s).links
  assert.ok(links['6,13'])
  assert.ok(!links['2,13'].some((c) => key(...c) === '2,12'))
  let saved = decodePark(JSON.stringify(s))
  assert.ok(saved.net.links['6,13'])
  build(s, connect(s), 'remove', 3, 13)
  assert.equal(connect(s).links['6,13'], undefined)
})

test('a closed coaster can be edited across a save while keeping both gates and its accounts', () => {
  let s = newPark('free')
  s.mode = 'pine'
  let n = connect(s),
    layout = close(s, n, { ...start(), z: 10 })
  changeDraft(s, n, layout)
  let original = complete(s, n)
  n = connect(s)
  autoGates(s, n, original)
  Object.assign(original, {
    name: 'Albert',
    color: '#4020fe',
    price: 6,
    rides: 15,
    income: 90,
    open: true,
  })
  assert.throws(() => editTrack(s, original), /Close/)
  original.open = false
  const balance = s.cash
  editTrack(s, original)
  n = connect(s)
  const last = s.draft.pieces.at(-1)
  changeDraft(s, n, { ...s.draft, pieces: s.draft.pieces.slice(0, -1) })
  assert.ok(s.cash > balance)
  const { s: restored, net } = decodePark(JSON.stringify(s))
  changeDraft(restored, net, advance(restored, net, restored.draft, last).next)
  let rebuilt = complete(restored, net)
  for (let prop of ['id', 'name', 'color', 'price', 'rides', 'income', 'ports'])
    assert.deepEqual(rebuilt[prop], original[prop])
  assert.equal(restored.cash, balance)
  assert.ok(connect(restored).byId[original.id].access)
  assert.ok(decodePark(JSON.stringify(restored)))
})
