import { T, V, polar } from './kit.js'
import { familyOf } from './families.js'
import { goods, TAU } from './park.js'
import { seatsPerTrain } from './operations.js'

// Guest models face local +Z. Measure each place from the bench at the hip
// pivot, in the same frame as the animated vehicle (including track banking).
function place(anchor, x, y, z, yaw, scale = 0.86) {
  const local = new T.Matrix4().makeRotationY(yaw).scale(V(scale, scale, scale))
  local.setPosition(x, y - 0.19 * scale, z)
  return { anchor, local, scale, matrix: new T.Matrix4() }
}

function layout(b, { anchor, rows }, i) {
  const row = Math.floor(i / 2)
  const side = i % 2 ? 1 : -1
  const around = (n, r, y, yaw, scale, index = i) => {
    const angle = (index * TAU) / n
    const p = polar(r, angle)
    return place(anchor, p.x, y, p.z, yaw - angle, scale)
  }
  switch (b.type) {
    case 'wheel':
      return place(rows[row], -side * 0.131, -0.286, 0.126, 0, 0.77)
    case 'carousel': {
      const inner = i >= 12
      const horse = inner ? Math.floor((i - 12) * 1.5) : i
      return around(
        12,
        inner ? 1.572 : 2.452,
        1.245 + Math.sin(horse * 1.9) * 0.137,
        Math.PI,
        0.93,
        horse + (inner ? 0.5 : 0),
      )
    }
    case 'ship':
      return place(anchor, (row - 3) * 0.49, -3.274, side * 0.328, row < 4 ? Math.PI / 2 : -Math.PI / 2)
    case 'drop':
      return around(12, 0.926, 0.314, Math.PI / 2, 0.94)
    case 'swing':
      return around(goods.swing.seats, 2.925, 1.255, Math.PI, 0.83)
    case 'tea': {
      const a = (row * TAU) / 6
      return place(
        anchor,
        1.65 * Math.cos(a) - side * 0.163 * Math.sin(a),
        0.85,
        1.65 * Math.sin(a) + side * 0.163 * Math.cos(a),
        -Math.PI / 2 - a - side * 0.32,
        0.81,
      )
    }
    case 'planes':
      return place(rows[row], 0, 0.254, side * 0.177 + 0.063, Math.PI, 0.75)
    case 'lookout':
      return around(24, 1.55, -0.301, Math.PI / 2, 0.92, i + 0.5)
    case 'orbit':
      return around(16, 1.512, 0.266, Math.PI / 2, 0.89)
    default:
      if (familyOf(b) === 'flume') return place(anchor, 0.37 - i * 0.37, 0.21, 0, Math.PI / 2)
      if (familyOf(b) === 'railway') {
        const facing = row % 2 ? 1 : -1
        return place(
          rows[1 + Math.floor(i / 4)],
          -side * facing * 0.174,
          0.415,
          facing * 0.126,
          facing < 0 ? Math.PI : 0,
          0.65,
        )
      }
      return place(rows[row], -0.018, 0.356, side * 0.128, Math.PI / 2, 0.8)
  }
}

export class RideSeats {
  constructor(world) {
    this.rides = new Map()
    this.occupied = new Map()
    for (const {
      userData: { b, seats, seat },
    } of world.children) {
      if (!seat || !b) continue
      const length = seatsPerTrain(b, goods[b.type])
      this.rides.set(
        b.id,
        (seats || [seat]).map((vehicle) => Array.from({ length }, (_, i) => layout(b, vehicle, i))),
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
