import { Kit } from './kit.js'
import { height, key, near, pathLink } from './park.js'
import { stationDoor } from './site.js'

// Tunnel lining follows the actual rail frame, including changes in grade.
export function tunnel(group, frames) {
  const k = new Kit(),
    arch = [
      [-0.75, -0.31],
      [-0.75, 0.62],
      [-0.66, 0.96],
      [-0.41, 1.22],
      [0, 1.32],
      [0.41, 1.22],
      [0.66, 0.96],
      [0.75, 0.62],
      [0.75, -0.31],
    ]
  const point = (f, x, h) => f.p.clone().addScaledVector(f.right, x).addScaledVector(f.up, h)
  let used = false
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1],
      b = frames[i]
    if (Math.min(a.p.y, b.p.y) > 0.25 || (a.id === 'station' && b.id === 'station')) continue
    used = true
    const mouth = Math.max(a.p.y, b.p.y) > 0.25
    for (let j = 0; j < arch.length; j++) {
      let l = arch[j],
        r = arch[(j + 1) % arch.length]
      k.face(
        j === 8 ? 0x543c35 : i % 2 ? 0x534951 : 0x493f4a,
        point(a, ...l),
        point(a, ...r),
        point(b, ...r),
        point(b, ...l),
      )
      if (mouth || i % 6 === 0) {
        let f = a.p.y > b.p.y ? a : b
        k.beam(mouth ? 0xc3ad8d : 0x907263, point(f, ...l), point(f, ...r), mouth ? 0.21 : 0.105)
      }
    }
    if (i % 6 === 0 || mouth)
      for (let side of [-1, 1]) {
        k.beam(0xf4a239, point(b, side * 0.67, 0.42), point(b, side * 0.67, 0.7), 0.105)
        k.glow().beam(0xfff5a1, point(b, side * 0.61, 0.46), point(b, side * 0.61, 0.66), 0.065)
      }
  }
  if (used) {
    const m = k.mesh()
    m.userData.cover = true
    group.add(m)
  }
}

export function excavations(s) {
  const holes = new Set()
  holes.corridor = new Set(Object.keys(s.decks || {}))
  for (const b of s.objects)
    if (b.blueprint)
      for (const [x, z] of b.foot) {
        const i = key(x, z)
        holes.corridor.add(i)
        if (b.clearance[i] < height(s, x, z) + 0.08 && b.buried?.[i] === undefined) holes.add(i)
      }
  for (const [i, d] of Object.entries(s.decks || {})) {
    const y = height(s, ...i.split(',').map(Number))
    if (
      Math.min(d.low, d.low + d.rise) * 0.38 < y - 0.01 &&
      Math.max(d.low, d.low + d.rise) * 0.38 > y - 1.12
    )
      holes.add(i)
  }
  return holes
}
export function basement(scene, s, paths) {
  const k = new Kit()
  k.box(0x243949, 0, -9.45, 0, 242, 0.1, 242)
  for (let i = -32.5; i <= 32.5; i++) {
    k.box(0x416078, i, -9.38, 0, 0.043, 0.014, 65)
    k.box(0x416078, 0, -9.38, i, 65, 0.014, 0.043)
  }
  // Leave surface paths as faint surveying marks to line up tunnel mouths.
  for (const i of Object.keys(s.paths)) {
    const [x, z] = i.split(',').map(Number)
    if (!s.decks?.[i]) k.box(0x70949b, x, 0.02, z, 0.57, 0.021, 0.57)
  }
  const sub = paths.mesh(),
    floor = k.mesh()
  sub.userData.subsurface = true
  floor.userData.basement = true
  floor.castShadow = false
  scene.add(sub, floor)
}

// Enclose the station when riding through it. The cutaway removes only this
// shell, keeping the platform, lift, vehicles and signals visible for editing.
export function stationHall(group, b) {
  const hall = new Kit()
  let used = false
  for (const [i, st] of [b.blueprint, ...(b.stops || [])].entries()) {
    const h = i ? st.h : -st.depth
    if (!(h < 0)) continue
    used = true
    const n = st.size,
      q = (n - 1) / 2
    hall.at(st.x - b.x, h, st.z - b.z, (-st.dir * Math.PI) / 2)
    hall.box(0x33343c, q, 0.09, 0, n + 0.3, 0.18, 2.24)
    hall.box(0x625c55, q, 2.28, 0, n + 0.3, 0.22, 2.2)
    for (const side of [-1, 1]) {
      for (let j = 0; j < n; j++) {
        if (stationDoor(st, i ? st.ports : b.ports, j, side)) {
          hall.box(0x53586a, j, 1.891, side * 1.06, 1, 0.658, 0.16)
          continue
        }
        hall.box(0x53586a, j, 1.11, side * 1.06, 1, 2.22, 0.16)
        hall.box(0x2b4d5c, j, 0.51, side * 0.96, 1, 0.53, 0.09)
        hall.box(0xe39135, j, 0.84, side * 0.95, 1, 0.087, 0.082)
        hall.box(0xf8dea5, j, 1.19, side * 0.963, 0.78, 0.49, 0.08)
        hall.box(0x295875, j, 1.19, side * 0.907, 0.58, 0.32, 0.048)
        hall.glow(0.49).box(0xffd887, j, 1.2, side * 0.875, 0.34, 0.045, 0.012)
      }
      const end = q + (n / 2) * side
      for (const z of [-1, 1]) hall.box(0x736e61, end, 1.02, z * 0.893, 0.25, 2.04, 0.47)
      hall.box(0x605249, end, 2.07, 0, 0.29, 0.34, 2.1)
      hall.glow().box(0xffc673, end - side * 0.16, 1.944, 0, 0.041, 0.081, 1.28)
    }
  }
  if (used) {
    const m = hall.mesh()
    m.userData.cover = true
    group.add(m)
  }
}

// Line the buried portions of pedestrian paths. Openings use the very same
// height/heading checks as guest navigation. The cutaway hides this shell.
export function passage(k, s, x, z, deck, groundY, access) {
  const bottom = Math.min(deck.low, deck.low + deck.rise) * 0.38
  const top = Math.max(deck.low, deck.low + deck.rise) * 0.38
  const covered = groundY - top >= 0.95
  const ceiling = covered ? top + 0.91 : Math.max(groundY, top + 0.15)
  if (covered) {
    k.box(0x665755, x, ceiling + 0.023, z, 1, 0.046, 1)
    k.box(0x1c3b4a, x, ceiling - 0.018, z, 0.23, 0.043, 0.23)
    k.glow(0.89).box(0xffdf83, x, ceiling - 0.043, z, 0.168, 0.048, 0.168)
    for (const sign of [-1, 1]) {
      k.box(0x9d7652, x + 0.43 * sign, ceiling - 0.014, z, 0.054, 0.045, 1)
      k.box(0x9d7652, x, ceiling - 0.014, z + 0.43 * sign, 1, 0.045, 0.054)
    }
  }
  for (const [a, b] of near(x, z)) {
    if (access?.inward === key(a, b) || pathLink(s, x, z, a, b)) continue
    const dx = a - x,
      dz = b - z
    k.at(x + 0.49 * dx, bottom, z + 0.49 * dz, Math.atan2(dx, dz))
    const h = ceiling - bottom
    k.box(0x365664, 0, h * 0.5, 0, 1, h + 0.04, 0.054)
    for (let row = 0; row < 4; row++) {
      for (let j = 0; j < 3; j++)
        k.box(
          (j + row) % 2 ? 0x6e908e : 0x648583,
          (j - 1) * 0.333,
          ((row + 0.5) * h) / 4,
          -0.032,
          0.32,
          h / 4 - 0.012,
          0.018,
        )
    }
    k.box(0x936034, 0, h * 0.53, -0.054, 1, 0.102, 0.044)
    k.glow(0.46).box(0xffc66b, 0, h * 0.53, -0.077, 0.94, 0.032, 0.016)
    k.box(0x32495a, -0.454, h * 0.5, -0.041, 0.079, h, 0.1)
    k.at()
  }
}
