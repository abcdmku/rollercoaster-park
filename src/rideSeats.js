import { T, V, polar } from './kit.js'
import { familyOf } from './families.js'
import { goods, TAU } from './park.js'
import { seatsPerTrain } from './operations.js'
import { poses } from './compactGuests.js'
import { carThrill } from './thrill.js'

// Guest models face local +Z. Measure each place from the bench at the hip
// pivot, in the same frame as the animated vehicle (including track banking).
// The thigh rests 0.04 above the bench and the soles hang 0.15 below the hip,
// both before scaling.
function place(anchor, x, y, z, yaw, scale = 0.86, pose = poses.bench) {
  const local = new T.Matrix4().makeRotationY(yaw).scale(V(scale, scale, scale))
  local.setPosition(x, y - 0.19 * scale, z)
  return { anchor, local, scale, pose, car: 0, mate: 0, raised: 0, matrix: new T.Matrix4() }
}

function layout(b, { anchor, rows }, i) {
  const row = Math.floor(i / 2)
  const side = i % 2 ? 1 : -1
  const around = (n, r, y, yaw, scale, pose, index = i) => {
    const angle = (index * TAU) / n
    const p = polar(r, angle)
    return place(anchor, p.x, y, p.z, yaw - angle, scale, pose)
  }
  switch (b.type) {
    case 'wheel':
      return place(rows[row], -side * 0.131, -0.279, 0.113, 0, 0.77)
    case 'carousel': {
      const inner = i >= 12
      const horse = inner ? Math.floor((i - 12) * 1.5) : i
      return around(
        12,
        inner ? 1.572 : 2.452,
        1.262 + Math.sin(horse * 1.9) * 0.137,
        Math.PI,
        0.93,
        poses.astride,
        horse + (inner ? 0.5 : 0),
      )
    }
    case 'ship': {
      const facing = row < 4 ? 1 : -1
      return place(
        anchor,
        (row - 3) * 0.49 + facing * 0.05,
        -3.255,
        side * 0.328,
        (facing * Math.PI) / 2,
      )
    }
    case 'drop':
      return around(12, 0.9, 0.314, Math.PI / 2, 0.94, poses.dangle)
    case 'swing':
      return around(goods.swing.seats, 2.925, 1.283, Math.PI, 0.83, poses.dangle)
    case 'tea': {
      const a = (row * TAU) / 6
      return place(
        anchor,
        1.757 * Math.cos(a) - side * 0.163 * Math.sin(a),
        0.948,
        1.757 * Math.sin(a) + side * 0.163 * Math.cos(a),
        -Math.PI / 2 - a - side * 0.32,
        0.81,
      )
    }
    case 'planes':
      return place(rows[row], 0, 0.238, side * 0.177 + 0.063, Math.PI, 0.75)
    case 'lookout':
      return around(24, 1.5, -0.174, Math.PI / 2, 0.76, poses.bench, i + 0.5)
    case 'orbit':
      return around(16, 1.39, 0.292, Math.PI / 2, 0.89, poses.dangle)
    default:
      if (familyOf(b) === 'flume')
        return place(anchor, 0.3 - i * 0.36, 0.242, 0, Math.PI / 2, 0.86, poses.log)
      if (familyOf(b) === 'railway') {
        const facing = row % 2 ? 1 : -1
        const car = 1 + Math.floor(i / 4)
        const seat = place(
          rows[car],
          -side * facing * 0.174,
          0.355,
          facing * 0.075,
          facing < 0 ? Math.PI : 0,
          0.65,
        )
        return Object.assign(seat, { car })
      }
      return Object.assign(place(rows[row], -0.05, 0.435, side * 0.128, Math.PI / 2, 0.8), {
        car: row,
        mate: side,
      })
  }
}

export class RideSeats {
  // `trains` are the runners on the rails. Flat rides have no drop to follow.
  constructor(world, trains = [], thrill = carThrill) {
    this.rides = new Map()
    this.occupied = new Map()
    this.thrill = thrill
    for (const {
      userData: { b, seats, seat },
    } of world.children) {
      if (!seat || !b) continue
      const length = seatsPerTrain(b, goods[b.type])
      this.rides.set(
        b.id,
        (seats || [seat]).map((vehicle, number) => {
          const runner = trains.find((r) => r.b === b && r.number === number)
          return Array.from({ length }, (_, i) => Object.assign(layout(b, vehicle, i), { runner }))
        }),
      )
    }
  }

  // Reconcile every rendered frame, including paused camera changes, loads
  // and host snapshots. Never attach a separate mesh to every possible seat.
  update(s) {
    for (const seat of this.occupied.values()) seat.taken = false
    this.occupied.clear()
    this.assign(s.people)
    if (s.passes) this.assign(s.passes)
  }

  assign(people) {
    for (const p of people) {
      if (!p.seated) continue
      const places = this.rides.get(p.target)?.[p.train || 0]
      if (!places) continue
      let seat = Number.isInteger(p.seatIndex) && places[p.seatIndex]
      // Earlier parks only stored the train number.
      if (!seat || seat.taken) seat = places.find((slot) => !slot.taken)
      if (!seat) continue
      seat.taken = true
      seat.anchor.updateWorldMatrix(true, false)
      seat.matrix.multiplyMatrices(seat.anchor.matrixWorld, seat.local)
      // Hands go up with the rider's own car as the train tips over a crest.
      seat.raised = seat.runner ? this.thrill(seat.runner, seat.car) : 0
      this.occupied.set(p.id, seat)
    }
  }
}

const forward = V()
export function seatCamera(camera, seat) {
  camera.position.set(0, 0.565, 0.1).applyMatrix4(seat.matrix)
  camera.up.set(0, 1, 0).transformDirection(seat.matrix)
  camera.lookAt(forward.set(0, 0.46, 3).applyMatrix4(seat.matrix))
}
