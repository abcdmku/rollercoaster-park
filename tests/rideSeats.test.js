import test from 'node:test'
import assert from 'node:assert/strict'
import { T, V } from '../src/kit.js'
import { connect, goods, newPark } from '../src/park.js'
import { attractions } from '../src/rides.js'
import { RideSeats } from '../src/rideSeats.js'
import { seatsPerTrain } from '../src/operations.js'
import { count } from '../src/blocks.js'
import { avatar, guests, poseAvatar } from '../src/people.js'
import { carThrill } from '../src/thrill.js'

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
    // Anything past a walking stride of 1 selects a seated pose.
    assert.equal(pose.getY(0), seat.pose.code)
    assert.ok(pose.getY(0) >= 2)
    assert.deepEqual([pose.getZ(0), pose.getW(0)], [0, 0])
    const matrix = new T.Matrix4()
    layer.getMatrixAt(0, matrix)
    assert.deepEqual(matrix.elements, seat.matrix.elements.map(Math.fround))
  }
  frame(3000)
  assert.equal(
    visible().reduce((sum, m) => sum + m.count, 0),
    7,
    'a body, two arms and two legs bent at the knee',
  )
  frame(3000, guest.id)
  assert.equal(visible().length, 0)
  guest.seated = false
  frame(400)
  assert.equal(visible().length, 0)
})

// A full coaster train, seen at any of the three detail levels.
function trainload(thrill) {
  const s = newPark('pine')
  const ride = s.objects.find((b) => b.type === 'rocket')
  s.objects = [ride]
  const world = new T.Group(),
    scene = new T.Scene(),
    animations = [],
    trains = []
  attractions(s, world, animations, trains)
  const seats = new RideSeats(world, trains, thrill)
  const capacity = seatsPerTrain(ride, goods.rocket)
  s.people = Array.from({ length: capacity }, (_, i) => ({
    id: i + 1,
    seed: i,
    target: ride.id,
    seated: true,
    train: 0,
    seatIndex: i,
  }))
  const camera = new T.OrthographicCamera(-20, 20, 20, -20, 0.01, 200)
  camera.position.set(ride.x, 5, ride.z + 60)
  camera.updateMatrixWorld()
  const draw = guests(scene, s)
  return {
    ride,
    runner: trains[0],
    riders: s.people.map((p) => ({ p, car: p.seatIndex >> 1 })),
    seat: (p) => seats.occupied.get(p.id),
    move() {
      for (const animate of animations) animate(0, 0)
      seats.update(s)
    },
    frame(t, height) {
      this.move()
      draw(t, null, false, camera, height, false, undefined, false, seats.occupied)
      return scene.children.filter((m) => m.visible)
    },
  }
}

// Every limb of the close-up model, measured from its own guest's feet.
function limbs(layers, seat) {
  const toGuest = seat.matrix.clone().invert(),
    matrix = new T.Matrix4(),
    found = []
  for (const layer of layers) {
    layer.geometry.computeBoundingBox()
    const tip = layer.geometry.boundingBox.min.y
    for (let i = 0; i < layer.count; i++) {
      layer.getMatrixAt(i, matrix)
      const root = V().setFromMatrixPosition(matrix).applyMatrix4(toGuest)
      if (root.length() < 1e-4 || root.length() > 0.45 || Math.abs(root.x) > 0.16) continue
      found.push({ root, tip: V(0, tip, 0).applyMatrix4(matrix).applyMatrix4(toGuest) })
    }
  }
  const arms = found.filter((l) => l.root.y > 0.33)
  const thighs = found.filter((l) => Math.abs(l.root.y - 0.19) < 1e-4 && Math.abs(l.root.z) < 1e-4)
  const shins = found.filter((l) => !arms.includes(l) && !thighs.includes(l))
  return { arms, thighs, shins }
}

test('seated guests bend at the knee instead of holding their legs out flat', () => {
  const train = trainload(() => 0)
  const layers = train.frame(0, 5000)
  for (const { p } of train.riders) {
    const { arms, thighs, shins } = limbs(layers, train.seat(p))
    assert.deepEqual([arms.length, thighs.length, shins.length], [2, 2, 2])
    for (const { root, tip } of thighs) {
      assert.ok(tip.z > 0.12, 'the thigh rests forward on the seat')
      assert.ok(root.y - tip.y < 0.05)
    }
    for (const { root, tip } of shins) {
      assert.ok(root.z > 0.1, 'the knee is in front of the hip')
      assert.ok(root.y - tip.y > 0.12, 'the shin hangs down')
      assert.ok(Math.abs(tip.z - root.z) < 0.03)
    }
  }
})

test('raised hands follow one car, in the close-up and both map models, and come down again', () => {
  let lifted = -1
  const train = trainload((runner, car) => {
    assert.equal(runner, train.runner)
    return car === lifted ? 1 : 0
  })
  const read = (t, height) => {
    const layers = train.frame(t, height)
    if (height === 5000) {
      return train.riders.map(({ p }) => limbs(layers, train.seat(p)).arms.map((l) => l.tip.toArray()))
    }
    const [layer] = layers
    assert.equal(layer.count, train.riders.length)
    const { guestPose } = layer.geometry.attributes
    return train.riders.map((_, i) => [guestPose.getZ(i), guestPose.getW(i)])
  }
  const triangles = new Set()
  for (const height of [500, 1500, 5000]) {
    lifted = -1
    const resting = read(3, height)
    triangles.add(train.frame(3, height)[0].geometry.index.count)
    lifted = 1
    const raised = read(3, height)
    for (const [i, { car }] of train.riders.entries()) {
      if (car !== lifted) {
        assert.deepEqual(raised[i], resting[i])
        continue
      }
      for (const hand of [0, 1]) {
        if (height === 5000) {
          assert.ok(resting[i][hand][1] < 0.36, 'hands on the bar')
          assert.ok(raised[i][hand][1] > 0.68, 'hands above the face')
        } else {
          assert.equal(resting[i][hand], 0)
          assert.ok(raised[i][hand] > 0.8 && raised[i][hand] <= 1)
        }
      }
    }
    const [a, b] = raised.filter((_, i) => train.riders[i].car === lifted)
    assert.notDeepEqual(a, b, 'neighbours do not move as one')
    assert.deepEqual(read(3, height), raised, 'a paused park holds still')
    assert.notDeepEqual(read(3.2, height), raised, 'hands wave while the park runs')
    lifted = -1
    assert.deepEqual(read(3.2, height), resting)
  }
  assert.equal(triangles.size, 3, 'three different models were drawn')
})

test('seats read the drop for their own car as the train tips over the crest', () => {
  const train = trainload()
  let split = 0
  for (let i = 0; i < 400; i++) {
    train.ride.progress = i / 400
    train.move()
    const levels = train.riders.map(({ p, car }) => {
      const { raised } = train.seat(p)
      assert.equal(raised, carThrill(train.runner, car))
      return raised
    })
    if (levels[0] > 0.9 && levels.at(-1) < 0.1) split++
  }
  assert.ok(split > 0, 'the front car raises its hands before the back car')
})

test('a friend sits in the same pose, raises both hands and stands up again', () => {
  const friend = avatar({ slot: 2, color: '#2295bd' })
  const train = trainload(() => 1)
  train.move()
  const seat = train.seat(train.riders[0].p)
  const shown = () => friend.root.children.filter((m) => m.visible).length
  const reach = () => {
    friend.root.updateMatrixWorld(true)
    return friend.arms.map((arm) => new T.Box3().setFromObject(arm).max.y)
  }
  poseAvatar(friend, 0, null, 2, 0)
  const standing = reach()
  assert.equal(shown(), 6)
  poseAvatar(friend, 0, seat, 2, 0)
  assert.equal(shown(), 8)
  assert.ok(friend.legs.every((leg) => !leg.visible))
  assert.ok(reach().every((y) => y > 0.68))
  poseAvatar(friend, 0, null, 2, 0)
  assert.equal(shown(), 6)
  assert.deepEqual(reach(), standing)
})
