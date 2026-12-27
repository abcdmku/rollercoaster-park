import test from 'node:test'
import assert from 'node:assert/strict'
import { T, V } from '../src/kit.js'
import { newPark } from '../src/park.js'
import { attractions, retainAttractions } from '../src/rides.js'
import { setTrainCount } from '../src/operations.js'
import { pitch } from '../src/blocks.js'
import { RideSeats, seatCamera } from '../src/rideSeats.js'

function assemble(park, previous) {
  const world = new T.Group(),
    animations = [],
    trains = []
  attractions(park, world, animations, trains, retainAttractions(park, previous))
  function update() {
    for (const animate of animations) animate(0, 1 / 60)
    world.updateMatrixWorld(true)
  }
  update()
  return { world, trains, update }
}

test('layout edits reuse live ride models, but repainting, replacing or moving gates invalidates them', () => {
  const s = newPark('pine')
  const rocket = s.objects.find((b) => b.type === 'rocket')
  const wheel = s.objects.find((b) => b.type === 'wheel')
  s.objects = [rocket, wheel, ...s.objects.filter((b) => b.type === 'burger')]
  const original = assemble(s)
  const [rails, gondolas, shop, duplicate] = original.world.children
  assert.notEqual(shop, duplicate)
  assert.equal(shop.children[0].geometry, duplicate.children[0].geometry)
  s.paths['30,30'] = 'path'
  const saved = assemble(s, original.world)
  assert.equal(original.world.children.length, 0)
  assert.equal(saved.world.children[0], rails)
  assert.equal(saved.world.children[1], gondolas)
  const [runner] = saved.trains
  assert.equal(runner, original.trains[0])
  rocket.progress = 0.4
  saved.update()
  assert.equal(runner.u, 0.4)
  rocket.carColor = '#b17ada'
  wheel.ports.in = [...wheel.ports.in]
  wheel.ports.in[2] = (wheel.ports.in[2] + 1) % 4
  s.objects[2] = structuredClone(s.objects[2])
  const edited = assemble(s, saved.world)
  assert.notEqual(edited.world.children[0], rails)
  assert.notEqual(edited.world.children[1], gondolas)
  assert.notEqual(edited.world.children[2], shop)
  assert.equal(edited.world.children[3], duplicate)
  assert.equal(saved.world.children.length, 3, 'obsolete models remain for disposal')
})

test('ride batches follow every car and live riders stay on their own train, including while paused', () => {
  const s = newPark('pine')
  const ride = s.objects.find((b) => b.type === 'rocket')
  setTrainCount(ride, 2)
  s.objects = [ride]
  const { world, trains, update } = assemble(s)
  const batches = world.children[0].children.filter((m) => m.isInstancedMesh)
  const cars = batches.filter((m) => m.count === trains[0].train.length)
  assert.equal(cars.length, 2)
  const position = V(),
    matrix = new T.Matrix4()
  for (let i = 0; i < 45; i++) {
    ride.progress = i / 45
    ride.extraTrains[0].progress = (ride.progress + 0.5) % 1
    update()
    for (const { number, train, curve, u, length } of trains) {
      const mesh = cars[number]
      for (const [j, row] of train.entries()) {
        const at = (u - (j * pitch(ride)) / length + 1) % 1
        assert.ok(row.position.distanceTo(curve.getPointAt(at)) < 1e-8)
        mesh.getMatrixAt(j, matrix)
        assert.deepEqual(matrix.elements, row.matrix.elements.map(Math.fround))
        assert.ok(mesh.boundingSphere.containsPoint(position.setFromMatrixPosition(matrix)))
      }
    }
  }
  const seats = new RideSeats(world)
  seats.update(s)
  assert.equal(seats.occupied.size, 0)
  const guest = s.people[0]
  Object.assign(guest, { seated: true, target: ride.id, train: 1, seatIndex: 5 })
  const versions = cars.map((m) => m.instanceMatrix.version)
  update()
  seats.update(s)
  const seat = seats.occupied.get(guest.id)
  assert.equal(seat.anchor, trains[1].train[2])
  const camera = new T.PerspectiveCamera()
  seatCamera(camera, seat)
  assert(camera.position.distanceTo(V(0, 0.565, 0.1).applyMatrix4(seat.matrix)) < 1e-6)
  guest.seated = false
  update()
  seats.update(s)
  assert.equal(seats.occupied.size, 0)
  assert.deepEqual(
    cars.map((m) => m.instanceMatrix.version),
    versions,
  )
})

test('the Cloud Racers camera remains in the first plane as the arms lift', () => {
  const ride = { type: 'planes', rot: 0, x: 0, z: 0, color: 0x321233 }
  const { world, update } = assemble({ objects: [ride], land: {} })
  const { anchor, eye } = world.children[0].userData.seat
  for (const t of [0, 0.75, 1.5, 3.25, 5, 17.8]) {
    ride.elapsed = t
    update()
    const lift = 0.303 * Math.sin(t * 1.62)
    const expected = eye
      .clone()
      .applyAxisAngle(V(0, 0, 1), 0.127 - lift)
      .add(V(2.45, 0, 0))
      .applyAxisAngle(V(0, 0, 1), lift)
      .add(V(0, 1.87, 0))
      .applyAxisAngle(V(0, 1, 0), t * 0.761)
    assert.ok(anchor.localToWorld(eye.clone()).distanceTo(expected) < 1e-8)
  }
})
