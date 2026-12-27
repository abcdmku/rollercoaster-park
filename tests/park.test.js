import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  newPark,
  connect,
  step,
  build,
  checkBuild,
  ground,
  active,
  person,
  cells,
  goods,
  DAY,
  key,
  plan,
} from '../src/park.js'
import { trackPlan, curveFor } from '../src/coaster.js'
import { autoGates, setGate } from '../src/build.js'
const simulate = (park, net, seconds) => {
  for (let i = 0; i < seconds * 10; i++) step(park, net, 0.1)
}
test('all starting parks have a connected entrance and valid attractions', () => {
  for (let mode of ['pine', 'lake', 'free']) {
    let s = newPark(mode),
      net = connect(s),
      used = new Set()
    assert.equal(Object.keys(net.links).length, Object.keys(s.paths).length)
    for (let b of s.objects) {
      assert.ok(!goods[b.type].time || active(b), b.name)
      for (let cell of cells(b)) {
        let k = key(...cell)
        assert.ok(!used.has(k), 'duplicate ' + k)
        if (b.type !== 'gate') assert.ok(!s.paths[k])
        used.add(k)
      }
    }
  }
})
test('operating income, costs, visitors and calendar advance', () => {
  let park = newPark(),
    net = connect(park),
    opening = park.cash
  simulate(park, net, DAY * 3)
  assert.ok(park.revenue.gates > 0 && park.revenue.shops > 0 && park.revenue.rides > 0)
  assert.ok(park.expenses > 0)
  assert.equal(park.cash, opening + park.sales - park.expenses)
  assert.ok(park.history.length >= 2)
  assert.equal(park.guests, park.people.filter((p) => !p.job).length)
  let restored = JSON.parse(JSON.stringify(park))
  simulate(restored, connect(restored), DAY)
  assert.ok(restored.sales >= park.sales)
})
test('removing the only access path disables admission and safely redirects guests', () => {
  let park = newPark('free'),
    net = connect(park)
  build(park, net, 'tea', 0, 8)
  let ride = park.objects.at(-1)
  assert.equal(ride.open, false)
  setGate(park, connect(park), ride, 'in', 0, 11)
  setGate(park, connect(park), ride, 'out', 1, 11)
  build(park, connect(park), 'queue', 0, 12)
  ride.open = true
  net = connect(park)
  assert.ok(active(ride))
  let p = person(park, '', [0, 13])
  plan(park, p, net, () => 0.6)
  assert.equal(p.target, ride.id)
  for (let x of [0, 1]) build(park, connect(park), 'remove', x, 12)
  net = connect(park)
  assert.equal(ride.access, null)
  assert.equal(p.target, 0)
  simulate(park, net, 10)
  assert.equal(ride.rides, 0)
  build(park, net, 'path', 1, 12)
  assert.equal(connect(park).places.length, 0)
  build(park, connect(park), 'queue', 0, 12)
  ride.open = true
  assert.equal(connect(park).places[0], ride)
})
test('terrain, water, funds and bounds constrain the builder', () => {
  let s = newPark('free'),
    n = connect(s)
  build(s, n, 'raise', 2, 2)
  assert.equal(ground(s, 2, 2).h, 1)
  assert.match(checkBuild(s, n, 'tea', 2, 2, 0), /level/)
  build(s, n, 'water', 3, 3)
  assert.match(checkBuild(s, n, 'path', 3, 3, 0), /boardwalk/)
  build(s, n, 'plank', 3, 3)
  assert.equal(s.paths['3,3'], 'plank')
  assert.match(checkBuild(s, n, 'wheel', 31, 31, 0), /limits/)
  assert.throws(() => build(s, n, 'remove', 0, 20), /entrance/)
  s.mode = 'lake'
  s.cash = 0
  assert.throws(() => build(s, n, 'gift', 10, 10), /cash/)
})
test('changing height, completing, pricing and removing a custom circuit', () => {
  let park = newPark('free')
  let points = [
    [0, 0.75, 10],
    [6, 2.25, 7],
    [6, 3.25, -2],
    [-4, 0.75, -1],
    [-5, 0.75, 6],
  ]
  let { x, z, options } = trackPlan(points)
  build(park, connect(park), 'custom', x, z, 0, options)
  const track = park.objects.at(-1)
  autoGates(park, connect(park), track)
  track.open = true
  let n = connect(park),
    ride = n.places[0]
  assert.ok(ride.access)
  assert.ok(ride.spent > goods.custom.cost)
  let curve = curveFor(ride)
  assert.ok(curve.getPointAt(0).distanceTo(curve.getPointAt(1)) < 1e-5)
  assert.throws(
    () =>
      trackPlan([
        [0, 1, 0],
        [6, 1, 6],
        [6, 1, 0],
        [0, 1, 6],
      ]),
    /crosses/,
  )
  build(park, n, 'remove', ...options.foot.at(-1))
  assert.equal(connect(park).places.length, 0)
})
test('closing the park drains the crowd while retaining employees', () => {
  let s = newPark('lake'),
    n = connect(s)
  s.open = false
  simulate(s, n, 140)
  assert.equal(s.guests, 0)
  assert.ok(s.people.length)
})
test('mechanics repair failed rides and custodians remove litter', () => {
  let park = newPark('free')
  build(park, connect(park), 'tea', 0, 8)
  let ride = park.objects.at(-1)
  autoGates(park, connect(park), ride)
  ride.open = true
  ride.broken = true
  ride.condition = 0
  person(park, 'mechanic')
  person(park, 'cleaner')
  park.litter.push([1, 14])
  simulate(park, connect(park), 20)
  assert.ok(active(ride))
  assert.deepEqual(park.litter, [])
})
import { decodePark } from '../src/save.js'
test('live parks can be saved and restored, corrupt data is rejected', () => {
  for (let mode of ['free', 'lake', 'pine']) {
    const s = newPark(mode)
    simulate(s, connect(s), 30)
    const loaded = decodePark(JSON.stringify(s))
    assert.equal(loaded.s.cash, s.cash)
    assert.equal(loaded.s.people.length, s.people.length)
    s.objects[0].id = 'bad data'
    assert.throws(() => decodePark(JSON.stringify(s)))
  }
})
