import test from 'node:test'
import assert from 'node:assert/strict'
import { T, V } from '../src/kit.js'
import { connect, goods, newPark } from '../src/park.js'
import { attractions } from '../src/rides.js'
import { RideSeats } from '../src/rideSeats.js'
import { seatsPerTrain } from '../src/operations.js'
import { count } from '../src/blocks.js'
import { guests } from '../src/people.js'

test('every ticket has a distinct place on its moving vehicle', () => {
  const types = new Set()
  for (const scenario of ['pine', 'pier', 'junction']) {
    const s = newPark(scenario)
    const net = connect(s)
    const world = new T.Group(),
      animations = []
    attractions(s, world, animations, [])
    const seats = new RideSeats(world)
    s.people = []
    for (const ride of net.rides) {
      types.add(ride.blueprint?.family || ride.type)
      const capacity = seatsPerTrain(ride, goods[ride.type])
      for (let train = 0; train < count(ride); train++) {
        for (let seatIndex = 0; seatIndex < capacity; seatIndex++) {
          s.people.push({ id: s.next++, target: ride.id, seated: true, train, seatIndex })
        }
      }
      ride.elapsed = 2.1
      ride.progress = 0.35
    }
    for (const animate of animations) animate(2.1, 0.1)
    seats.update(s)
    assert.equal(seats.occupied.size, s.people.length)
    const positions = new Set()
    for (const p of s.people) {
      const seat = seats.occupied.get(p.id)
      const point = V().setFromMatrixPosition(seat.matrix)
      assert.ok(point.toArray().every(Number.isFinite))
      const key = [p.target, ...point.toArray().map((v) => v.toFixed(3))].join()
      assert.ok(!positions.has(key), 'double booking on ' + net.byId[p.target].type)
      positions.add(key)
    }
    for (const p of s.people) p.seated = false
    seats.update(s)
    assert.equal(seats.occupied.size, 0)
  }
  assert.equal(types.size, 14)
})

test('map and close-up draws keep actual outfits, omit the viewer and release the seat on exit', () => {
  const s = newPark('pine')
  const ride = s.objects.find((b) => b.type === 'drop')
  s.objects = [ride]
  const world = new T.Group(),
    scene = new T.Scene()
  attractions(s, world, [], [])
  const seats = new RideSeats(world)
  const guest = s.people[0]
  Object.assign(guest, { target: ride.id, train: 0, seated: true, seatIndex: 3, wait: 1, seed: 26 })
  s.people = [guest]
  const camera = new T.OrthographicCamera(-10, 10, 10, -10, 0.01, 100)
  const draw = guests(scene, s)
  seats.update(s)
  const seat = seats.occupied.get(guest.id)
  const at = V().setFromMatrixPosition(seat.matrix)
  camera.position.copy(at).add(V(0, 0, 10))
  camera.updateMatrixWorld()
  const visible = () => scene.children.filter((m) => m.visible)
  function frame(height, viewer) {
    seats.update(s)
    draw(0, null, false, camera, height, false, undefined, false, seats.occupied, viewer)
  }
  for (const height of [400, 1200]) {
    frame(height)
    assert.equal(visible().length, 1)
    const [layer] = visible()
    assert.equal(layer.count, 1)
    const pose = layer.geometry.attributes.guestPose
    assert.equal(pose.getX(0), 11)
    assert.equal(pose.getY(0), 2)
    const matrix = new T.Matrix4()
    layer.getMatrixAt(0, matrix)
    assert.deepEqual(matrix.elements, seat.matrix.elements.map(Math.fround))
  }
  frame(3000)
  assert.equal(
    visible().reduce((sum, m) => sum + m.count, 0),
    5,
  )
  frame(3000, guest.id)
  assert.equal(visible().length, 0)
  guest.seated = false
  frame(400)
  assert.equal(visible().length, 0)
})
