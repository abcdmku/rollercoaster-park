import {
  T,
  V,
  white,
  dark,
  wood,
  gold,
  steel,
  red,
  teal,
  shade,
  pennant,
  polar,
  palette,
  balloon,
} from './kit.js'
import { goods, height, pathY, PI, TAU } from './park.js'
import { booth, lift } from './site.js'
import { stationHeight } from './blocks.js'
import { boardwalk, sunWheel, deck, rigging, deckBays, deckRail } from './midway.js'
import { portrait } from './people.js'
import { gameName } from './identity.js'
import { fairground, turned, carnivalRoof } from './fairground.js'
import { coaster } from './coaster.js'
import { rideInstances } from './rideInstances.js'
import { RideKit as Kit } from './rideKit.js'
import { trackDetail } from './rideDetail.js'
export { updateAttractionDetail } from './rideDetail.js'
function wheel(b, k, group, anims) {
  let c = b.color,
    h = 4.48,
    r = 3.68,
    n = 16
  let stand = new T.Group()
  stand.rotation.y = 0.24
  group.add(stand)
  k.box(0xaba599, 0, 0.085, 0, 7.37, 0.17, 3.63)
  k.box(0xffe7c1, 0, 0.18, 0, 7.2, 0.07, 3.48)
  const bays = deckBays(k, b, 3.56, 1.676, 0.22)
  for (let s of [-1, 1]) {
    deckRail(k, bays, V(3.56 * s, 0.2, -1.67), V(3.56 * s, 0.2, 1.67), white)
    pennant(k, s * 3.47, 0.25, 1.58, red, 1.22)
  }
  boardwalk(k, c, bays)
  let support = new Kit()
  for (let s of [-1, 1]) {
    // Splay the front legs further out to clear the cabin on the low pass.
    const foot = s > 0 ? 1.41 : -1.048
    const hub = 0.682 * s
    const brace = foot + (hub - foot) * ((1.33 - 0.34) / (h - 0.34))
    for (let m of [-1, 1]) {
      support.box(0x35508c, 1.87 * m, 0.345, foot, 0.55, 0.36, 0.49)
      support.beam(c, V(1.87 * m, 0.34, foot), V(0, h, hub), 0.286, 0.246)
      support.beam(white, V(1.87 * m, 0.34, foot + s * 0.148), V(0, h, hub + s * 0.148), 0.076)
      const base = V(1.87 * m, 0.34, foot)
      const top = V(0, h, hub)
      for (const t of [0.076, 0.29, 0.795])
        support.beam(gold, base.clone().lerp(top, t), base.clone().lerp(top, t + 0.032), 0.32, 0.296)
    }
    support.beam(c, V(-1.37, 1.33, brace), V(1.37, 1.33, brace), 0.164)
    support.cyl(white, 0, h, s * 0.73, 0.62, 0.214, 0.62, 24, PI / 2)
    support.cyl(c, 0, h, s * 0.87, 0.534, 0.21, 0.53, 24, PI / 2)
    sunWheel(support, c, h, s)
  }
  support.cyl(steel, 0, h, 0, 0.225, 1.47, 0.225, 12, PI / 2)
  stand.add(structure(support))
  let rim = new Kit()
  function p(j, rad, z) {
    let a = (j * TAU) / n
    return V(Math.cos(a) * rad, Math.sin(a) * rad, z)
  }
  // Suspend the cabins on the viewing side of the wheel. The front truss
  // stays behind the cabin even at the top of its arc.
  const cabinZ = 0.4
  for (let i = 0; i < n; i++) {
    for (const z of [-0.56, -0.18]) {
      const sign = z < -0.3 ? -1 : 1
      const inner = r - 0.54
      const outer = r - 0.186
      const tint = i % 2 ? 0x3886d4 : c
      // Broad enamel rim and alternating pairs of ivory spokes.
      rim.face(tint, p(i, inner, z), p(i, outer, z), p(i + 1, outer, z), p(i + 1, inner, z))
      for (const [radius, color, width] of [
        [r, c, 0.138],
        [outer, gold, 0.072],
        [inner, white, 0.096],
      ]) {
        rim.beam(color, p(i, radius, z), p(i + 1, radius, z), width)
      }
      // Folded pennants sit in the opening between the two rim rails.
      const tip = p(i + 0.5, outer, z + sign * 0.062)
      rim.face(white, p(i, r, z), tip, p(i + 0.5, r - 0.073, z))
      rim.face(0xffbe4d, p(i + 0.5, r - 0.073, z), tip, p(i + 1, r, z))
      rim.beam(i % 2 ? white : c, p(i, inner, z), V(0, 0, z), 0.118)
      rim.beam(i % 2 ? c : white, p(i, inner, z), p(i + 1.2, 1.12, z), 0.052)
      for (let j = 1; j < 6; j++) {
        const v = p(i, r - 0.362, z + sign * 0.047).lerp(p(i + 1, r - 0.362, z + sign * 0.047), j / 6)
        rim.closeUp = true
        const color = j % 2 ? 0xffdc4a : white
        rim.glow(4 + j).blob(color, v.x, v.y, v.z, 0.137)
        // The chasing lights are set into a flat rim. A lit inset follows
        // that face exactly and keeps the bulb's phase at map scale.
        if (j % 2) inlay(rim.far.glow(4 + j), color, v.x, v.y, v.z, 0.11, 0.11)
      }
      rim.closeUp = false
      const pos = p(i, r - 0.346, z + sign * 0.086)
      rim.box(gold, pos.x, pos.y, pos.z, 0.223, 0.223, 0.06, 0, 0, (i * TAU) / n + 0.785)
      rim.glow().blob(white, pos.x, pos.y, pos.z + sign * 0.057, 0.113)
    }
    rim.beam(steel, p(i, r, -0.625), p(i, r, cabinZ - 0.38), 0.1, 0.1, true)
  }
  const seats = Array.from({ length: n }, () => {
    const row = new T.Object3D()
    row.matrixAutoUpdate = false
    stand.add(row)
    return row
  })
  const cabins = wheelCabins(stand, seats, new T.Sphere(V(0, h, cabinZ), r + 1))
  group.userData.seat = {
    anchor: seats[3],
    rows: seats.slice(3),
    eye: V(0, -0.022, 0.272),
    look: V(0.28, -0.739, 2.35),
  }
  const rot = rim.mesh()
  rot.position.y = h
  stand.add(rot)
  let lastTime
  anims.push((t) => {
    const moved = t !== lastTime
    if (moved) {
      lastTime = t
      rot.rotation.z = t * 0.143
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n + rot.rotation.z
        seats[i].position.set(Math.cos(a) * r, h + Math.sin(a) * r, cabinZ)
        seats[i].updateMatrix()
      }
    }
    for (const update of cabins) update(moved)
  })
}
function wheelCabins(stand, seats, bounds) {
  const cab = new Kit(),
    enamel = new Kit(),
    co = 0xffffff
  cab.closeUp = true
  cab.cyl(steel, 0, 0, -0.396, 0.092, 0.088, 0.092, 10, PI / 2)
  cab.closeUp = false
  cab.box(dark, 0, -0.029, -0.388, 0.085, 0.47, 0.083)
  // One continuous hollow, flared shell with a rolled lip and recessed
  // footwell. At the wheel's lowest point the keel clears the boardwalk.
  // Keep the joints with the gold band and roof at the same radii. Only
  // the intermediate bevels need extra rings on the close-up model.
  const shell = (profile, omit) => {
    enamel.closeUp = true
    turned(enamel, 8, profile)
    enamel.closeUp = false
    turned(
      enamel.far,
      8,
      profile.filter((_, i) => i !== omit),
    )
  }
  shell(
    [
      [0, -0.451, shade(co, 0.24)],
      [0.314, -0.451, shade(co, 0.57)],
      [0.417, -0.199, co],
      [0.458, -0.199, shade(co, 0.88)],
      [0.452, -0.229],
    ],
    2,
  )
  turned(cab, 8, [
    [0.452, -0.229, 0xffe59b],
    [0.438, -0.271],
  ])
  shell(
    [
      [0.438, -0.271, co],
      [0.366, -0.469, shade(co, 0.56)],
      [0.269, -0.542, shade(co, 0.44)],
      [0, -0.542],
    ],
    1,
  )
  cab.closeUp = true
  cab.box(dark, 0, -0.335, 0.117, 0.54, 0.067, 0.26)
  cab.closeUp = false
  enamel.closeUp = true
  enamel.box(shade(co, 0.57), 0, -0.225, 0.015, 0.55, 0.22, 0.072)
  enamel.closeUp = false
  const riders = new Kit()
  // Radial panels meet a brass ridge cap. Separate fixed-colour parts
  // from the enamel so every cabin keeps its tint in the same two draws.
  turned(cab, 8, [
    [0, 0.379, gold],
    [0.136, 0.325],
  ])
  const paint = (i) => (i % 2 ? shade(co, 0.74) : co)
  shell(
    [
      [0.136, 0.325, paint],
      [0.396, 0.264, paint],
      [0.526, 0.184],
    ],
    1,
  )
  turned(cab, 8, [
    [0.526, 0.184, 0xffe7b1],
    [0.514, 0.133, 0x984832],
    [0, 0.154],
  ])
  for (const j of [-1, 1]) {
    const z = 0.411 * j
    cab.face(
      0xffd659,
      V(0, -0.266, 0.446 * j),
      V(-0.091, -0.346, z),
      V(0, -0.435, 0.389 * j),
      V(0.091, -0.346, z),
    )
    cab.glow().blob(0xffe5a6, 0, -0.35, 0.427 * j, 0.077)
  }
  for (let m of [-1, 1]) {
    // The front sill and the brass handrail curve around the rider.
    const grip = V(m * 0.146, -0.183, 0.41)
    cab.closeUp = true
    enamel.closeUp = true
    cab.beam(gold, V(0, -0.183, 0.434), grip, 0.023, 0.023, true)
    cab.beam(gold, grip, V(m * 0.271, -0.183, 0.327), 0.023, 0.023, true)
    enamel.beam(co, V(0, -0.219, 0.435), V(m * 0.147, -0.219, 0.41), 0.052, 0.034)
    cab.cyl(dark, grip.x, -0.209, grip.z, 0.012, 0.074, 0.012, 6)
    cab.blob(0xffeab6, grip.x, grip.y, grip.z, 0.034)
    cab.closeUp = false
    enamel.closeUp = false
    for (const z of [-0.184, 0.154]) cab.box(white, 0.318 * m, -0.029, z, 0.037, 0.408, 0.037)
    riders.blob(m < 0 ? teal : gold, m * 0.116, -0.19, 0.118, 0.209, 0.25, 0.155)
    riders.blob(0xffbc84, m * 0.116, -0.052, 0.131, 0.175, 0.188, 0.168)
    riders.blob(0x522e24, m * 0.116, 0.018, 0.131, 0.18, 0.113, 0.186)
  }
  const colors = [red, gold, 0x18bb7c, 0xff5a9a, 0xff7b08, 0x2c8af1, 0x15cbb8, 0xff3c28]
  return [
    rideInstances(stand, cab, seats, { bounds }),
    rideInstances(stand, enamel, seats, { colors, bounds }),
    rideInstances(
      stand,
      riders,
      seats.filter((_, i) => i % 3 !== 2),
      { passengers: true, bounds },
    ),
  ]
}
function carousel(b, k, group, anims) {
  let c = b.color,
    horses = new Kit()
  k.cyl(0x92332a, 0, 0.135, 0, 3.13, 0.27, 3.13, 32)
  k.cyl(gold, 0, 0.286, 0, 3.17, 0.091, 3.17, 32)
  deck(k, 3.11, b)
  k.cyl(c, 0, 1.51, 0, 0.75, 2.34, 0.75, 12)
  k.cyl(gold, 0, 1.43, 0, 0.79, 1.58, 0.79, 12)
  for (let i = 0; i < 12; i++) {
    let p = polar(0.785, (i * TAU) / 12)
    k.box(0x6ddbe7, p.x, 1.49, p.z, 0.09, 1.122, 0.317, (-i * TAU) / 12)
  }
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 12; i++) {
      let a = ((i + 0.5 * j) * TAU) / 12,
        p = polar(2.452 - j * 0.88, a)
      // Facing along the tangent of the rotating platform, with the brass
      // support just ahead of the rider rather than through their head.
      horses.at(p.x, 0, p.z, PI / 2 - a)
      horses.cyl(gold, 0.185, 1.36, 0, 0.04, 1.91, 0.04, 6)
      let col = [white, 0xffc376, white, 0xab4a21][(i + j) % 4],
        y = 1.023 + Math.sin(i * 1.9) * 0.137
      horses.blob(col, 0, y, 0, 0.862, 0.423, 0.359)
      horses.box(col, 0.285, y + 0.199, 0, 0.199, 0.44, 0.198, 0, 0, -0.4)
      horses.blob(col, 0.42, y + 0.356, 0, 0.36, 0.226, 0.224)
      for (let side of [-1, 1]) {
        horses.closeUp = true
        horses.blob(dark, 0.432, y + 0.38, side * 0.101, 0.038)
        horses.cyl(col, 0.346, y + 0.48, side * 0.065, 0.047, 0.147, 0.006, 5)
        horses.beam(0xd52f24, V(0.5, y + 0.265, side * 0.088), V(0.5, y + 0.42, side * 0.088), 0.031)
        horses.beam(0xdba92f, V(0.51, y + 0.31, side * 0.1), V(0.07, y + 0.27, side * 0.131), 0.022)
        horses.box(gold, -0.016, y + 0.05, side * 0.18, 0.245, 0.045, 0.032)
        for (const m of [-1, 1]) {
          const foot = V(m * (side > 0 ? 0.362 : 0.183), y - 0.294, 0.091 * side)
          horses.beam(col, V(m * 0.217, y, 0.089 * side), foot, 0.084)
          horses.box(0x4d2730, foot.x, foot.y, foot.z, 0.111, 0.086, 0.098)
        }
        horses.closeUp = false
      }
      for (const m of [-1, 1]) horses.far.beam(col, V(0.211 * m, y, 0), V(0.396 * m, y - 0.29, 0), 0.105)
      horses.box(0x6c3929, 0.239, y + 0.33, 0, 0.093, 0.329, 0.23, 0, 0, -0.41)
      horses.box(palette[i % 6], 0, y + 0.125, 0, 0.29, 0.168, 0.37)
      horses.beam(wood, V(-0.283, y + 0.07, 0), V(-0.575, y - 0.099, 0), 0.096)
      if ((i + j) % 3) {
        horses.box(palette[(i + 1) % 6], 0, y + 0.327, 0, 0.21, 0.31, 0.22)
        horses.blob(0xffbd81, 0.03, y + 0.556, 0, 0.212, 0.224, 0.21)
        horses.blob(0x57291c, 0, y + 0.622, 0, 0.23, 0.148, 0.24)
      }
    }
  let rot = horses.mesh()
  group.add(rot)
  group.userData.seat = { anchor: rot, eye: V(2.47, 1.805, -0.108), look: V(2.74, 1.654, -3) }
  anims.push((t) => (rot.rotation.y = t * 0.625))
  turned(k, 20, [
    [3.18, 2.806, 0x8b352a],
    [3.034, 2.691, c],
    [2.988, 2.298, 0xffd581],
    [3.043, 2.257, gold],
    [3.043, 2.189, 0xa2412d],
    [2.904, 2.17, (i) => (i % 2 ? 0xe49759 : 0xeab675)],
    [0, 2.24],
  ])
  for (let i = 0; i < 20; i++) {
    const a = (TAU * i) / 20
    const lamp = polar(3.018, a)
    k.glow().blob(0xffedbd, lamp.x, 2.441, lamp.z, 0.16)
    // Raised mirror lozenges in cast brass bezels.
    const d = a + TAU / 40
    const mid = polar(2.985, d)
    k.at(mid.x, 2.415, mid.z, -d)
    k.box(gold, 0, 0, 0, 0.084, 0.182, 0.182, 0, PI / 4)
    k.box(0x23607b, 0.048, 0, 0, 0.026, 0.13, 0.13, 0, PI / 4)
    for (const j of [-1, 1]) k.glow(0.72).blob(0xffc743, 0.022, 0, j * 0.243, 0.098)
    k.at()
  }
  carnivalRoof(k, c, false)
  turned(k, 16, [
    [0, 4.403, gold],
    [0.446, 4.208, 0xffcf57],
    [0.589, 4.186, 0x9b302a],
    [0.63, 4.036, gold],
    [0.672, 3.984, 0xb15d2e],
    [0.587, 3.961],
  ])
  for (let i = 0; i < 16; i++) {
    const p = polar(0.612, (i * TAU) / 16)
    k.glow().blob(0xffbf34, p.x, 4.126, p.z, 0.132)
  }
  k.blob(gold, 0, 4.431, 0, 0.27)
  pennant(k, 0, 4.46, 0, c, 0.756)
}
function smallRide(b, k, group, anims) {
  let c = b.color,
    spin = new Kit(),
    type = b.type,
    r = type === 'drop' ? 1.43 : type === 'tea' ? 2.39 : 3.34
  deck(k, r, b)
  if (type === 'ship') {
    rigging(spin, c)
    for (let z of [-1.13, 1.13]) {
      for (let x of [-2.65, 2.65]) {
        const start = V(x, 0.12, z),
          pivot = V(0, 4.7, z)
        k.beam(wood, start, pivot, 0.245)
        k.box(0x493a38, x, 0.333, z, 0.51, 0.41, 0.476)
        for (let i = 1; i <= 12; i++) {
          const a = start.clone().lerp(pivot, i / 13)
          k.glow(0.91).blob(i % 2 ? 0xff6a34 : 0xffc84d, a.x, a.y, z * 1.115, 0.118)
        }
      }
      k.cyl(gold, 0, 4.7, z, 0.4, 0.38, 0.4, 10, PI / 2)
      k.cyl(dark, 0, 4.7, z * 1.179, 0.3, 0.092, 0.3, 12, PI / 2)
      k.glow().cyl(gold, 0, 4.7, z * 1.237, 0.199, 0.045, 0.2, 10, PI / 2)
      pennant(k, 0, 5, z, red, 0.817)
    }
    spin.box(c, 0, -3.727, 0, 4.11, 0.63, 1.51)
    for (let j of [-1, 1]) {
      spin.box(c, 2.12 * j, -3.397, 0, 1.12, 0.66, 1.545, 0, 0, 0.55 * j)
      spin.box(gold, 2.12 * j, -3.016, 0, 1.16, 0.089, 1.57, 0, 0, 0.55 * j)
      spin.glow(0.45).box(gold, 0, -3.356, 0.73 * j, 3.733, 0.108, 0.082)
      for (let x of [-1.9, 1.9]) spin.beam(wood, V(0, 0, 0.666 * j), V(x, -3.32, 0.674 * j), 0.113)
      for (let x = -1.5; x <= 1.5; x += 0.5) {
        spin.cyl(0x582f27, x, -3.69, 0.778 * j, 0.122, 0.066, 0.122, 9, PI / 2)
        spin.glow().blob(gold, x, -3.69, 0.805 * j, 0.171)
        spin.box(palette[Math.round(x * 2) + 3] || red, x, -3.24, 0.353 * j, 0.245, 0.357, 0.258)
        spin.blob(0xffbb80, x, -2.975, 0.353 * j, 0.227)
        spin.blob(x % 1 ? 0x633022 : 0x292136, x, -2.902, 0.353 * j, 0.232, 0.12, 0.236)
      }
    }
    let m = spin.mesh()
    m.position.y = 4.7
    group.add(m)
    anims.push((t) => (m.rotation.z = 1.12 * Math.sin(t * 1.27)))
    group.userData.seat = { anchor: m, eye: V(-1.54, -2.36, 0.02), look: V(2.41, -3.195, 0.03) }
    return
  }
  if (type === 'drop') {
    // Leave daylight between the four rails. Alternating braces face out on
    // each side of the lift spine, with a running light at every landing.
    k.box(shade(c, 0.53), 0, 4, 0, 0.279, 8, 0.279)
    for (let side = 0; side < 4; side++) {
      k.at(0, 0, 0, (side * PI) / 2)
      k.box(c, -0.333, 4, 0.333, 0.125, 8, 0.125)
      k.closeUp = true
      k.box(white, 0.334, 4, 0.394, 0.063, 8.028, 0.064)
      k.closeUp = false
      for (let i = 0; i < 8; i++) {
        const y = 0.251 + i * 0.96
        const x = i % 2 ? -0.329 : 0.329
        k.beam(i % 2 ? 0xe391ff : white, V(x, y, 0.328), V(-x, y + 0.96, 0.328), 0.091)
        k.glow(4 + (i % 5)).box(gold, -x, y + 0.96, 0.397, 0.137, 0.116, 0.069)
      }
    }
    k.at()
    turned(k, 12, [
      [0, 8.921, gold],
      [0.287, 8.68, (i) => (i % 2 ? c : 0xffebba)],
      [0.757, 8.281, 0xffc357],
      [0.778, 8.195, c],
      [0.842, 7.989, gold],
      [0.85, 7.911, 0x471c51],
      [0.273, 7.892],
    ])
    for (let i = 0; i < 12; i++) {
      const lamp = polar(0.79, (TAU * i) / 12)
      k.glow().blob(white, lamp.x, 8.081, lamp.z, 0.127)
    }
    pennant(k, 0, 8.89, 0)
    turned(spin, 12, [
      [0.645, 0.138, c],
      [1.19, 0.138, 0xffc737],
      [1.21, 0.071, c],
      [1.163, -0.102, 0x682578],
      [0.645, -0.17, dark],
      [0.645, 0.138],
    ])
    for (let i = 0; i < 12; i++) {
      let p = polar(0.91, (i * TAU) / 12)
      spin.glow(0.41).box(gold, p.x, 0.35, p.z, 0.309, 0.52, 0.331, (-i * TAU) / 12)
      spin.closeUp = true
      const seat = polar(0.766, (i * TAU) / 12)
      spin.box(0x47245c, seat.x, 0.446, seat.z, 0.084, 0.632, 0.313, (-i * TAU) / 12)
      const belt = polar(1.049, (i * TAU) / 12)
      spin.box(dark, belt.x, 0.482, belt.z, 0.135, 0.097, 0.352, (-i * TAU) / 12)
      spin.closeUp = false
      spin.blob(0xffab73, p.x, 0.716, p.z, 0.222)
      spin.blob(i % 2 ? 0x503228 : 0x271e2b, p.x, 0.79, p.z, 0.24, 0.147, 0.239)
    }
    let m = spin.mesh()
    group.add(m)
    group.userData.seat = { anchor: m, eye: V(0.16, 0.834, 1.097), look: V(0.9, -0.025, 3.12) }
    anims.push((t) => {
      let a = t % 11
      m.position.y = 0.54 + 6.37 * (a < 6 ? a / 6 : a < 8 ? 1 : a < 8.95 ? 1 - ((a - 8) / 0.95) ** 2 : 0)
    })
    return
  }
  if (type === 'swing') {
    for (const radius of [2.31, 2.955])
      turned(k, 32, [
        [radius - 0.04, 0.27, gold],
        [radius, 0.292, 0xffdf7b],
        [radius + 0.04, 0.27],
      ])
    const stripes = (i) => (i % 2 ? c : 0x99e4d0)
    turned(k, 16, [
      [0.545, 3.712, gold],
      [0.63, 3.38, 0x145278],
      [0.475, 3.14, gold],
      [0.48, 3.032, stripes],
      [0.486, 2.813, 0x194468],
      [0.57, 2.308, gold],
      [0.61, 2.22, stripes],
      [0.614, 1.206, gold],
      [0.697, 1.118, 0x194468],
      [0.717, 0.798, stripes],
      [0.89, 0.547, gold],
      [0.9, 0.245],
    ])
    carnivalRoof(spin, c, true)
    turned(spin, 16, [
      [0, 5.221, gold],
      [0.29, 5.162, 0xffec99],
      [0.29, 5.096, teal],
      [0.55, 4.875, gold],
      [0.574, 4.815, 0x09495a],
      [0.38, 4.725],
    ])
    spin.blob(gold, 0, 5.28, 0, 0.244)
    pennant(spin, 0, 5.32, 0)
    turned(spin, 16, [
      [2.47, 3.91, 0x183958],
      [2.288, 3.671, 0xffd885],
      [2.322, 3.57, gold],
      [2.302, 3.505, stripes],
      [0.442, 3.538],
    ])
    for (let i = 0; i < 16; i++) {
      let a = (i * PI) / 8,
        p = polar(2.925, a)
      for (let j of [-0.048, 0.048])
        spin.beam(dark, polar(2.158, a + j, 3.643), polar(2.925, a + j, 1.143), 0.024)
      spin.box(palette[i % 6], p.x, 1.115, p.z, 0.423, 0.261, 0.416, -a)
      spin.at(p.x, 0, p.z, -a)
      spin.box(palette[i % 6], 0, 1.304, 0.165, 0.421, 0.343, 0.07)
      spin.glow(0.55).box(0xffd462, 0, 1.442, 0.165, 0.438, 0.064, 0.087)
      spin.box(palette[(i + 3) % 6], 0, 1.341, 0, 0.218, 0.284, 0.219)
      spin.blob(0xffbf8c, 0, 1.579, 0, 0.223)
      spin.blob([0x693e24, 0xe88728, 0x33223a][i % 3], 0, 1.642, 0.015, 0.244, 0.144, 0.238)
      spin.closeUp = true
      for (const j of [-1, 1]) {
        spin.box(0xffbe7d, j * 0.134, 1.324, -0.08, 0.072, 0.081, 0.214)
        spin.box(0x353258, j * 0.061, 1.139, -0.198, 0.083, 0.219, 0.085)
      }
      spin.beam(gold, V(-0.198, 1.31, -0.175), V(0.198, 1.31, -0.175), 0.032)
      spin.closeUp = false
      spin.at()
    }
  } else {
    spin.cyl(c, 0, 0.282, 0, 2.22, 0.145, 2.22, 24)
    // A fluted porcelain teapot, with an open brass handle and upturned spout.
    const mint = 0x1dacb1
    turned(spin, 12, [
      [0, 1.831, gold],
      [0.395, 1.612, white],
      [0.373, 1.552, mint],
      [0.477, 1.383, (i) => (i % 2 ? white : 0xffd693)],
      [0.581, 1.136, mint],
      [0.57, 0.927, white],
      [0.427, 0.606, gold],
      [0.23, 0.548, c],
      [0.29, 0.331],
    ])
    spin.blob(c, 0, 1.846, 0, 0.198)
    const spout = [V(0.414, 0.999, 0), V(0.655, 1.143, 0), V(0.751, 1.411, 0), V(0.87, 1.491, 0)]
    for (let i = 0; i < 3; i++)
      spin.beam(i === 2 ? gold : white, spout[i], spout[i + 1], 0.26 - i * 0.04, 0.205, true)
    cupHandle(spin, -0.432, 1.137, -0.328, 0.228)
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3,
        v = polar(1.467, a),
        glaze = i % 2 ? c : mint
      spin.at(v.x, 0, v.z, -a)
      turned(spin, 8, [
        [0, 0.829, shade(glaze, 0.34)],
        [0.455, 0.829, 0xffd997],
        [0.524, 1.042, white],
        [0.614, 1.042, gold],
        [0.605, 0.966, glaze],
        [0.579, 0.812, (j) => (j % 2 ? white : 0xffce88)],
        [0.531, 0.722, glaze],
        [0.344, 0.471, gold],
        [0.296, 0.434, white],
        [0.602, 0.486, gold],
        [0.609, 0.442, white],
        [0.345, 0.337],
      ])
      cupHandle(spin, 0.428, 0.796, 0.261, 0.21, 0.139)
      // The passenger sits on the outer bench, facing the steering wheel.
      const seat = polar(1.626, a)
      spin.at(seat.x, 0, seat.z, -a - PI / 2)
      const shirt = palette[(i + 2) % 6]
      spin.box(shirt, 0, 0.958, 0, 0.24, 0.274, 0.198)
      spin.blob(0xffba8d, 0, 1.167, 0, 0.255)
      spin.blob(i % 2 ? 0xa3562c : 0x271e2b, 0, 1.248, 0, 0.262, 0.165, 0.264)
      spin.closeUp = true
      spin.cyl(steel, 0, 0.94, 0.283, 0.034, 0.235, 0.034, 6)
      spin.cyl(gold, 0, 1.049, 0.283, 0.141, 0.032, 0.141, 8)
      for (const j of [-1, 1]) {
        spin.box(dark, 0.048 * j, 1.177, 0.111, 0.021, 0.031, 0.02)
        spin.box(shirt, 0.135 * j, 1.019, 0.066, 0.074, 0.085, 0.161)
        spin.beam(0xffba8d, V(0.135 * j, 1.026, 0.13), V(0.105 * j, 1.052, 0.231), 0.059)
      }
      spin.closeUp = false
      spin.at()
    }
  }
  let m = spin.mesh()
  group.add(m)
  anims.push((t) => (m.rotation.y = t * (type === 'tea' ? 0.92 : 0.69)))
  group.userData.seat =
    type === 'tea'
      ? { anchor: m, eye: V(1.6, 1.407, 0.08), look: V(2.1, 1.05, -2.5) }
      : { anchor: m, eye: V(2.991, 1.727, -0.156), look: V(3.48, 1.133, -2.5) }
}
function cupHandle(k, x, y, radius, height, flare = 0) {
  const loop = (i, width, z) => {
    const angle = (i / 6 - 0.5) * PI
    return V(
      x + Math.cos(angle) * (radius + width * Math.sign(radius)) + (flare * i) / 6,
      y + Math.sin(angle) * (height + width),
      z,
    )
  }
  for (let i = 0; i < 6; i++) {
    for (const z of [-0.039, 0.039])
      k.face(gold, loop(i, -0.034, z), loop(i + 1, -0.034, z), loop(i + 1, 0.034, z), loop(i, 0.034, z))
    for (const w of [-0.034, 0.034])
      k.face(
        w > 0 ? 0xffda75 : 0xb96526,
        loop(i, w, -0.039),
        loop(i + 1, w, -0.039),
        loop(i + 1, w, 0.039),
        loop(i, w, 0.039),
      )
  }
}
// Five-row enamel lettering, built from runs so it reads from either camera.
const lettering = {
  A: [2, 5, 7, 5, 5],
  B: [6, 5, 6, 5, 6],
  C: [7, 4, 4, 4, 7],
  D: [6, 5, 5, 5, 6],
  E: [7, 4, 6, 4, 7],
  F: [7, 4, 6, 4, 4],
  G: [7, 4, 5, 5, 7],
  I: [7, 2, 2, 2, 7],
  K: [5, 5, 6, 5, 5],
  L: [4, 4, 4, 4, 7],
  M: [5, 7, 7, 5, 5],
  N: [5, 7, 7, 7, 5],
  O: [7, 5, 5, 5, 7],
  P: [6, 5, 6, 4, 4],
  R: [6, 5, 6, 5, 5],
  S: [7, 4, 7, 1, 7],
  T: [7, 2, 2, 2, 2],
  U: [5, 5, 5, 5, 7],
  W: [5, 5, 7, 7, 5],
}
// Reuse a single rectangle for vertical strokes spanning successive rows.
// The same painted pixels still fill each sign without a seam between them.
const strokes = new Map()
function glyph(letter) {
  if (strokes.has(letter)) return strokes.get(letter)
  const rows = lettering[letter].slice()
  const rects = []
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < 3; x++) {
      if (!(rows[y] & (4 >> x))) continue
      const left = x
      let bits = 4 >> x
      while (x < 2 && rows[y] & (4 >> (x + 1))) {
        x++
        bits |= 4 >> x
      }
      let h = 1
      while (y + h < rows.length && (rows[y + h] & bits) === bits) {
        rows[y + h] &= ~bits
        h++
      }
      rects.push([(left + x) / 2, 2 - y - (h - 1) / 2, x - left + 1, h])
    }
  }
  strokes.set(letter, rects)
  return rects
}
function marquee(k, word, c, y, z, width) {
  const unit = Math.min(0.057, (width - 0.27) / (word.length * 4))
  k.box(0x5d2c29, 0, y, z, width, 0.423, 0.104)
  k.box(shade(c, 0.38), 0, y, z + 0.05, width - 0.065, 0.362, 0.039)
  for (const side of [-1, 1]) {
    k.box(gold, 0, y + side * 0.194, z + 0.067, width, 0.036, 0.04)
    k.glow().blob(0xffcb63, side * (width / 2 - 0.081), y, z + 0.084, 0.095)
  }
  for (let n = 0; n < word.length; n++) {
    if (word[n] === ' ') continue
    for (const [col, row, w, h] of glyph(word[n])) {
      const x = unit * (4 * n + col - 2 * word.length + 1)
      inlay(k.glow(0.75), 0xffeab1, x, y + row * unit, z + 0.09, w * unit, h * unit)
    }
  }
}
// Flat enamel and inlaid colour use one front face. The backing, rims and
// supports provide the depth. Each stall still shares one draw across all sides.
const enamel = new T.PlaneGeometry()
function inlay(k, color, x, y, z, width, height) {
  k.add(enamel, color, x, y, z, width, height, 1)
}

function shopRoof(k, c) {
  // Folded sheet panels run from the cornice to a raised sign plinth.
  const base = 1.318,
    cap = 0.699
  const edge = (i, raised = 0) => {
    const x = i / 4 - 1
    return [V(x * base, 1.97 + raised, base), V(x * cap, 2.23 + raised, cap)]
  }
  const rib = shade(c, 1.35)
  for (let i = 0; i < 8; i++) {
    const [a, b] = edge(i)
    const [d, e] = edge(i + 1)
    k.face(shade(c, [0.78, 0.95, 1.1, 0.93][i % 4]), a, d, e, b)
    k.closeUp = i !== 0
    k.beam(i ? rib : gold, ...edge(i, 0.009), 0.033, 0.029)
    k.closeUp = false
  }
  // Keep the light strip below the projecting marquee so lettering stays clear.
  k.box(wood, 0, 1.773, 1.293, 2.326, 0.088, 0.246)
  for (let i = -4; i <= 4; i++) {
    const bulb = i % 2 ? 0xffe9a2 : 0xffa843
    k.closeUp = true
    k.glow().blob(bulb, i * 0.261, 1.774, 1.417, 0.075)
    k.closeUp = false
    inlay(k.far.glow(), bulb, i * 0.261, 1.774, 1.429, 0.063, 0.063)
  }
}

// Each striped panel has a curved drop, a matching cloth valance and a
// contrasting stitched border. The awning is open on the underside.
function awning(k, c) {
  const hem = 0xffda7d
  for (let j = -3; j <= 3; j++) {
    const cloth = j % 2 ? c : white
    const x = j * 0.32
    const across = (y, z) => [V(x - 0.16, y, z), V(x + 0.16, y, z)]
    const [a, b] = across(1.78, 1.14)
    const [d, e] = across(1.705, 1.36)
    const [f, g] = across(1.55, 1.51)
    const [m, n] = across(1.436, 1.51)
    k.face(cloth, a, d, e, b)
    k.face(shade(cloth, 0.9), d, f, g, e)
    k.face(cloth, f, m, n, g)
    k.face(cloth, m, V(x - 0.084, 1.363, 1.51), V(x + 0.084, 1.363, 1.51), n)
    k.closeUp = true
    const l = V(x - 0.084, 1.381, 1.515),
      r = V(x + 0.084, 1.381, 1.515)
    k.face(hem, V(x - 0.16, 1.453, 1.515), V(x - 0.16, 1.435, 1.515), l, l.clone().setY(1.399))
    k.face(hem, l, r, r.clone().setY(1.399), l.clone().setY(1.399))
    k.face(hem, r, V(x + 0.16, 1.435, 1.515), V(x + 0.16, 1.453, 1.515), r.clone().setY(1.399))
    k.closeUp = false
  }
  k.box(gold, 0, 1.55, 1.507, 2.288, 0.036, 0.041)
  for (const side of [-1, 1]) {
    const x = side * 1.088
    k.closeUp = true
    k.beam(wood, V(x, 1.279, 1.205), V(x, 1.514, 1.478), 0.045)
    k.glow(0.8).blob(0xffe395, x, 1.55, 1.536, 0.094)
    k.closeUp = false
  }
}

function menu(k, t) {
  // Painted pictograms keep the menu independent of the player-set price.
  k.box(wood, 0.686, 0.991, 1.083, 0.474, 0.637, 0.05)
  inlay(k, 0x24403e, 0.686, 0.99, 1.113, 0.426, 0.587)
  k.closeUp = true
  const stripe = (color, y, w, h = 0.033) => inlay(k, color, 0.686, y, 1.121, w, h)
  stripe(0xffdb79, 1.225, 0.283, 0.022)
  if (t === 'burger') {
    stripe(0xf2a437, 1.158, 0.16)
    stripe(0xffcb67, 1.126, 0.23)
    stripe(0x9ce94f, 1.088, 0.255)
    stripe(0xe45932, 1.055, 0.224)
    stripe(0xffbf4f, 1.022, 0.2)
  } else if (t === 'ice') {
    stripe(0xff8197, 1.159, 0.093, 0.047)
    stripe(white, 1.107, 0.144, 0.06)
    stripe(gold, 1.056, 0.094, 0.041)
    stripe(gold, 1.014, 0.048, 0.041)
  } else {
    inlay(k, red, 0.719, 1.166, 1.121, 0.022, 0.072)
    stripe(white, 1.128, 0.174, 0.025)
    stripe(gold, 1.087, 0.132, 0.057)
    stripe(0xffe186, 1.028, 0.099, 0.06)
  }
  for (let i = 0; i < 3; i++) {
    const y = 0.92 - i * 0.069
    inlay(k, white, 0.63 - (i % 2) * 0.026, y, 1.121, i % 2 ? 0.164 : 0.217, 0.021)
    inlay(k, gold, 0.821, y, 1.121, 0.056, 0.021)
  }
  k.closeUp = false
}

// The hatch sits well behind the outer trim. Inside, a backlit tiled wall
// and recessed shelves frame the vendor from any of the four path directions.
function servingWindow(k, t, c, skin) {
  const hair = 0x4b2822
  k.glow(0.25).box(0xe49958, 0, 0.955, 1.03, 1.91, 0.925, 0.04)
  for (const sign of [-1, 1]) {
    k.box(0x713330, sign * 0.947, 0.967, 1.132, 0.066, 0.98, 0.197)
    k.box(wood, sign * 0.431, 0.954, 1.094, 0.032, 0.883, 0.102)
  }
  k.closeUp = true
  for (const y of [0.839, 1.081, 1.306]) {
    inlay(k, 0xb25734, 0, y, 1.058, 1.847, 0.018)
  }
  k.closeUp = false
  menu(k, t)
  k.box(wood, -0.688, 0.955, 1.115, 0.457, 0.052, 0.156)
  for (let j = 0; j < 3; j++) {
    const x = -0.831 + j * 0.14
    k.box([0x449ba2, red, gold][j], x, 1.062, 1.119, 0.103, 0.166, 0.108)
    k.closeUp = true
    k.cyl(white, x, 1.175, 1.119, 0.033, 0.065, 0.024, 6)
    inlay(k, white, x, 1.067, 1.18, 0.096, 0.052)
    k.closeUp = false
  }
  k.glow(0.76).box(0xffefb1, 0, 1.338, 1.112, 0.793, 0.058, 0.07)
  const hatch = k.frame.clone()
  k.frame.multiply(new T.Matrix4().makeTranslation(0, 0, -0.142))
  k.box(white, 0, 0.647, 1.306, 0.31, 0.359, 0.127)
  k.box(c, 0, 0.632, 1.377, 0.211, 0.258, 0.025)
  k.box(white, -0.059, 0.724, 1.396, 0.071, 0.043, 0.013)
  const frame = k.frame.clone()
  k.frame.multiply(new T.Matrix4().makeTranslation(0, 0.24, 1.326)).scale(V(1.23, 1.23, 1.23))
  k.far.box(skin, 0, 0.533, 0.016, 0.218, 0.217, 0.22)
  for (const x of [-0.045, 0.045]) inlay(k.far, hair, x, 0.549, 0.139, 0.026, 0.042)
  k.far.box(c, 0, 0.646, 0.032, 0.24, 0.071, 0.268)
  k.closeUp = true
  portrait(k, { skin, hair, c, cap: true })
  k.frame.copy(frame)
  for (const sign of [-1, 1]) {
    k.blob(white, sign * 0.164, 0.718, 1.317, 0.137, 0.205, 0.154)
    k.beam(skin, V(sign * 0.177, 0.695, 1.346), V(sign * 0.183, 0.593, 1.4), 0.088, 0.078, true)
    k.blob(skin, sign * 0.187, 0.589, 1.407, 0.105, 0.092, 0.11)
  }
  k.frame.copy(hatch)
  k.closeUp = false
  k.box(white, 0, 0.505, 1.316, 2.063, 0.082, 0.359)
  k.box(shade(c, 0.62), 0, 0.444, 1.352, 2.07, 0.048, 0.227)
  k.box(gold, 0, 0.492, 1.493, 2.025, 0.024, 0.018)
  k.box(0x392c37, -0.395, 0.677, 1.389, 0.242, 0.257, 0.143)
  k.glow(0.66).box(0x88efbc, -0.395, 0.715, 1.465, 0.185, 0.075, 0.022)
  k.closeUp = true
  for (let i = 0; i < 4; i++) k.box(white, -0.463 + i * 0.046, 0.615, 1.467, 0.03, 0.028, 0.02)
  const x = 0.387,
    z = 1.344
  if (t === 'ice') {
    k.far.cyl(gold, x, 0.683, z, 0.036, 0.254, 0.096, 5)
    k.far.cyl(0xff8cac, x, 0.853, z, 0.112, 0.121, 0.07, 5)
  } else if (t === 'drink') {
    k.far.cyl(gold, x, 0.681, z, 0.072, 0.267, 0.103, 5)
    inlay(k.far, c, x, 0.691, z + 0.091, 0.115, 0.071)
  } else {
    k.far.cyl(0xffb859, x, 0.648, z, 0.119, 0.183, 0.104, 6)
    inlay(k.far, hair, x, 0.647, z + 0.113, 0.205, 0.061)
  }
  k.box(0xcf282d, x, 0.56, z, 0.293, 0.028, 0.235)
  if (t === 'burger') {
    for (const [i, color] of [gold, hair, 0x4ea639, red, 0xf7a032].entries())
      k.cyl(color, x, 0.594 + i * 0.032, z, 0.113, 0.034, i === 4 ? 0.084 : 0.113, 10)
    k.box(0xffe359, x, 0.642, z, 0.189, 0.017, 0.189, 0.35)
  } else if (t === 'drink') {
    k.cyl(0xffc838, x, 0.689, z, 0.073, 0.232, 0.092, 10)
    k.cyl(c, x, 0.684, z, 0.084, 0.071, 0.087, 10)
    k.cyl(white, x, 0.817, z, 0.097, 0.027, 0.097, 10)
    k.beam(red, V(x, 0.82, z), V(x + 0.052, 0.975, z), 0.022)
    k.cyl(gold, x - 0.064, 0.798, z + 0.085, 0.051, 0.02, 0.051, 10, PI / 2)
  } else {
    k.cyl(teal, x, 0.619, z, 0.076, 0.09, 0.049)
    k.cyl(0xef933b, x, 0.738, z, 0.036, 0.172, 0.089)
    k.blob(white, x, 0.833, z, 0.196)
    k.blob(0xff92c8, x, 0.91, z, 0.166)
    k.blob(red, x + 0.018, 0.996, z, 0.057)
  }
  k.closeUp = false
}

function giftWindow(k, c) {
  k.glow(0.22).box(0xe9a858, 0, 0.951, 1.028, 1.91, 0.945, 0.047)
  k.box(white, 0, 0.494, 1.169, 2.011, 0.098, 0.332)
  for (const side of [-1, 1]) {
    k.box(0x713330, 0.949 * side, 0.963, 1.155, 0.048, 0.964, 0.221)
    k.box(wood, 0.612 * side, 0.926, 1.161, 0.556, 0.046, 0.207)
    for (const [i, col] of [0x09a69c, 0xe55561, c, 0x2095bf].entries()) {
      const x = side * (i % 2 ? 0.748 : 0.474)
      const y = i >= 2 ? 1.053 : 0.644
      const bow = i % 2 ? white : gold
      k.box(col, x, y, 1.16, 0.219, 0.21, 0.18)
      inlay(k, bow, x, y, 1.257, 0.046, 0.21)
      k.closeUp = true
      k.box(shade(col, 0.6), x, y + 0.081, 1.16, 0.243, 0.052, 0.181)
      inlay(k, bow, x, y + 0.026, 1.256, 0.218, 0.038)
      k.blob(bow, x, y + 0.126, 1.165, 0.14, 0.082, 0.108)
      k.closeUp = false
    }
  }
  k.box(0x713330, 0, 0.765, 1.258, 0.666, 1.262, 0.141)
  k.glow(0.33).box(0xffce72, 0, 1.028, 1.332, 0.506, 0.536, 0.021)
  k.box(wood, 0, 1.028, 1.35, 0.042, 0.528, 0.029)
  k.box(wood, 0, 1.028, 1.351, 0.512, 0.042, 0.042)
  k.box(c, 0, 0.435, 1.34, 0.505, 0.437, 0.048)
  k.blob(gold, 0.194, 0.706, 1.366, 0.071)
}

function restroomDoors(k, c) {
  k.box(0x1b405d, 0, 0.757, 1.122, 1.942, 1.26, 0.174)
  for (const side of [-1, 1]) {
    const x = 0.462 * side
    k.box(white, x, 0.755, 1.206, 0.846, 1.254, 0.062)
    k.box(shade(c, 0.54), x, 0.73, 1.235, 0.72, 1.196, 0.032)
    k.box(c, x, 0.714, 1.253, 0.658, 1.159, 0.017)
    k.box(gold, x - side * 0.233, 0.707, 1.277, 0.034, 0.151, 0.045)
    k.glow(0.4).blob(white, x, 1.144, 1.281, 0.111)
    k.box(white, x, 0.999, 1.272, 0.124, 0.136, 0.025)
    if (side === 1)
      k.face(white, V(x - 0.123, 0.883, 1.28), V(x + 0.123, 0.883, 1.28), V(x, 1.057, 1.28))
    for (const i of [-1, 1]) k.box(white, x + i * 0.04, 0.881, 1.273, 0.046, 0.128, 0.032)
    k.closeUp = true
    for (let i = 0; i < 4; i++) inlay(k, 0x245b78, x, 0.336 + 0.044 * i, 1.271, 0.383, 0.026)
    k.closeUp = false
  }
}
function shop(b, k) {
  let t = b.type
  if (t === 'gate') {
    for (let i of [-1.24, 2.24]) {
      k.box(0xd55532, i, 1, 0, 0.71, 2, 0.81)
      k.box(white, i, 1.895, 0, 0.846, 0.26, 0.941)
      k.cyl(teal, i, 2.4, 0, 0.763, 0.91, 0.04, 4)
      pennant(k, i, 2.81, 0)
    }
    k.box(teal, 0.5, 1.76, 0, 3.385, 0.63, 0.274)
    for (let i = 0; i < 13; i++) k.glow().blob(gold, i * 0.239 - 0.935, 1.925, 0.135, 0.092)
    for (const side of [-1, 1]) {
      k.at(0.5, 0, 0, side > 0 ? 0 : PI)
      k.facade = true
      marquee(k, gameName.toUpperCase(), teal, 1.682, 0.165, 3.23)
      k.facade = false
      for (let j of [-1, 1]) {
        k.box(0x88412b, j * 1.74, 0.132, 0, 0.874, 0.264, 0.967)
        k.box(0x663d29, j * 1.74, 1, 0.406, 0.389, 0.692, 0.083)
        k.glow(0.66).box(0xffb948, j * 1.74, 1, 0.457, 0.297, 0.549, 0.047)
        k.box(wood, j * 1.74, 1, 0.486, 0.328, 0.046, 0.046)
        k.box(wood, j * 1.74, 1, 0.489, 0.037, 0.586, 0.032)
        k.box(white, j * 1.74, 0.613, 0.42, 0.495, 0.08, 0.223)
      }
    }
    k.at()
    return
  }
  if (t === 'balloons') {
    k.box(red, 0, 0.39, 0, 0.862, 0.509, 0.59)
    k.box(white, 0, 0.653, 0, 0.91, 0.09, 0.687)
    for (const side of [-1, 1]) {
      k.at(0, 0, 0, side > 0 ? 0 : PI)
      for (let i of [-0.29, 0.29]) {
        k.cyl(dark, i, 0.186, 0.301, 0.185, 0.065, 0.185, 8, PI / 2)
        k.closeUp = true
        k.cyl(wood, i, 0.186, 0.337, 0.137, 0.024, 0.137, 8, PI / 2)
        k.blob(gold, i, 0.186, 0.358, 0.093)
        k.closeUp = false
      }
      for (const j of [-2, 0, 2]) inlay(k, white, j * 0.163, 0.47, 0.301, 0.135, 0.271)
      k.box(gold, 0, 0.589, 0.31, 0.846, 0.043, 0.052)
    }
    k.at()
    for (let j = 0; j < 14; j++)
      balloon(
        k,
        0.36 * Math.cos(j * 2.3),
        0.682,
        0.334 * Math.sin(j * 2.3),
        palette[j % 6],
        0.53 + j * 0.07,
      )
    return
  }
  const snacks = ['burger', 'drink', 'ice'].includes(t)
  const c = { ice: 0xee4888, drink: 0x159791, burger: 0xd73e2b, toilet: 0x3098cf, gift: 0x854eb2 }[t]
  const word = { ice: 'ICE', drink: 'LEMON', burger: 'BURGER', toilet: 'WC', gift: 'GIFTS' }[t]
  const trim = shade(c, 0.48)
  k.box(0x958472, 0, 0.062, 0, 2.914, 0.121, 2.914)
  k.box(0x5a332e, 0, 0.972, 0, 2.022, 1.71, 2.022)
  k.box(c, 0, 0.321, 0, 2.4, 0.389, 2.4)
  k.box(trim, 0, 0.189, 0, 2.454, 0.118, 2.454)
  k.box(gold, 0, 0.23, 0, 2.468, 0.021, 2.468)
  k.box(0xffe3ab, 0, 1.624, 0, 2.391, 0.439, 2.391)
  k.box(trim, 0, 1.869, 0, 2.646, 0.137, 2.646)
  k.box(0xffe2ab, 0, 1.945, 0, 2.666, 0.052, 2.666)
  for (const x of [-1.06, 1.06])
    for (const z of [-1.06, 1.06]) {
      k.box(0xffd28b, x, 0.965, z, 0.277, 0.998, 0.277)
    }
  for (let j = 0; j < 4; j++) {
    k.at(0, 0, 0, (j * PI) / 2)
    shopRoof(k, c)
    k.facade = true
    marquee(k, word, c, 2.006, 1.351, 1.728)
    for (const side of [-1, 1]) {
      const x = side * 1.068
      k.box(wood, x, 0.964, 1.213, 0.11, 0.928, 0.078)
      k.box(trim, x, 0.487, 1.236, 0.164, 0.175, 0.142)
      k.box(c, x, 1.344, 1.242, 0.159, 0.135, 0.136)
      k.box(gold, x, 1.276, 1.233, 0.145, 0.046, 0.185)
      for (let i = 0; i < 5; i++) inlay(k, i % 2 ? white : c, x, 0.64 + 0.124 * i, 1.258, 0.089, 0.123)
      k.box(0xfec558, side * 0.917, 2.005, 1.281, 0.082, 0.265, 0.088)
      k.glow().blob(0xffeab4, side * 0.917, 2.169, 1.285, 0.127)
    }
    if (t !== 'toilet') {
      k.closeUp = true
      for (let i = -4; i <= 4; i++) {
        inlay(k, trim, i * 0.212, 0.344, 1.208, 0.019, 0.19)
        inlay(k, shade(c, 1.42), i * 0.212 + 0.018, 0.344, 1.208, 0.014, 0.19)
      }
      k.closeUp = false
    }
    if (snacks) servingWindow(k, t, c, [0xd89566, 0xffbb82, 0x9f5d40][(j + t.length) % 3])
    else if (t === 'gift') giftWindow(k, c)
    else restroomDoors(k, c)
    k.facade = false
    awning(k, c)
  }
  k.at()
  k.box(trim, 0, 2.2, 0, 1.41, 0.089, 1.41)
  if (t === 'burger') k.cyl(0xfddd9b, 0, 2.29, 0, 0.902, 0.126, 0.958, 16)
  else k.box(gold, 0, 2.263, 0, 1.178, 0.059, 1.178)
  k.at(0, 0.223, 0)
  if (t === 'ice') {
    k.cyl(0xe28e3d, 0, 2.557, 0, 0.16, 1.01, 0.56, 12)
    k.blob(white, 0, 3.091, 0, 1.344, 1.017, 1.343)
    k.blob(0xff79a4, 0.063, 3.526, 0, 1.027, 0.906, 1.016)
    for (let i = 0; i < 15; i++) {
      const a = (i * TAU) / 15,
        p = polar(0.52, a, 2.99)
      k.blob(i % 3 === 0 ? 0xffcada : white, p.x, p.y, p.z, 0.26, 0.34 + 0.114 * Math.sin(i * 3), 0.253)
      k.closeUp = true
      k.beam(0xffb75b, polar(0.262, a, 2.24), polar(0.564, a + 0.49, 3.023), 0.041)
      k.beam(0xc77333, polar(0.262, a, 2.24), polar(0.564, a - 0.49, 3.023), 0.035)
      const dot = polar(0.42, a, 3.7 + 0.065 * Math.sin(i * 3.31))
      k.box(palette[i % 6], dot.x, dot.y, dot.z, 0.059, 0.129, 0.052, -a, 0.47)
      k.closeUp = false
    }
    k.blob(red, 0.12, 4.007, 0, 0.274)
    k.beam(0x36742e, V(0.126, 4.078, 0), V(0.215, 4.274, 0.015), 0.036)
    k.blob(0x7ab825, 0.096, 4.182, 0, 0.197, 0.071, 0.118)
  } else if (t === 'burger') {
    k.cyl(0xffad44, 0, 2.271, 0, 0.831, 0.28, 0.928, 16)
    k.cyl(0x753419, 0, 2.459, 0, 0.906, 0.207, 0.901, 16)
    k.box(gold, 0, 2.578, 0, 1.52, 0.099, 1.532, 0.26)
    k.cyl(0x55a62d, 0, 2.701, 0, 0.965, 0.154, 0.988, 13)
    for (let j = 0; j < 22; j++) {
      const v = polar(0.941, (j * TAU) / 22)
      k.blob(j % 2 ? 0x5abc2a : 0x78c636, v.x, 2.702, v.z, 0.253, 0.156, 0.234)
    }
    k.cyl(0xffaa35, 0, 2.944, 0, 0.906, 0.403, 0.754, 16)
    k.cyl(0xffbd46, 0, 3.164, 0, 0.76, 0.141, 0.45, 16)
    for (let j = 0; j < 11; j++) {
      let p = polar(j % 2 ? 0.554 : 0.32, j * 2.39)
      k.blob(white, p.x, j % 2 ? 3.193 : 3.241, p.z, 0.106, 0.065, 0.138)
    }
  } else if (t === 'drink') {
    k.cyl(gold, 0, 2.701, 0, 0.404, 1.301, 0.605, 12)
    k.cyl(red, 0, 2.721, 0, 0.506, 0.357, 0.579, 12)
    k.cyl(white, 0, 3.396, 0, 0.662, 0.155, 0.65, 12)
    k.beam(red, V(0, 3.457, 0), V(0.36, 4.143, 0), 0.143)
    k.cyl(0xffbb19, -0.447, 3.559, 0.115, 0.371, 0.124, 0.371, 14, PI / 2)
    k.cyl(0xffe65e, -0.447, 3.559, 0.115, 0.322, 0.137, 0.322, 14, PI / 2)
    for (const sign of [-1, 1])
      for (let i = 0; i < 8; i++)
        k.beam(
          white,
          V(-0.447, 3.559, 0.115 + sign * 0.073),
          V(
            -0.447 + 0.32 * Math.cos((i * PI) / 4),
            3.559 + 0.32 * Math.sin((i * PI) / 4),
            0.115 + sign * 0.073,
          ),
          0.033,
        )
    for (let i = 0; i < 4; i++)
      k.cyl(white, 0.051 + i * 0.084, 3.554 + 0.158 * i, 0, 0.084, 0.085, 0.084, 10, 0, -0.48)
  } else if (t === 'gift') {
    k.box(0xff7478, 0, 2.613, 0, 1.064, 1.084, 1.073)
    k.box(gold, 0, 2.62, 0, 0.19, 1.1, 1.104)
    k.box(gold, 0, 2.62, 0, 1.12, 1.112, 0.203)
    k.box(0xc53955, 0, 3.066, 0, 1.14, 0.191, 1.14)
    for (let turn = 0; turn < 4; turn++) {
      k.at(0, 0.223, 0, (turn * PI) / 2)
      k.box(gold, 0, 3.069, 0.574, 0.217, 0.201, 0.037)
      k.box(gold, 0, 3.171, 0.329, 0.196, 0.041, 0.461)
      const loop = (i, x = 0) =>
        V(x, 3.32 + 0.171 * Math.sin((i * TAU) / 12), 0.242 + 0.199 * Math.cos((i * TAU) / 12))
      k.closeUp = true
      for (let i = 0; i < 12; i++) k.beam(gold, loop(i), loop(i + 1), 0.12, 0.055)
      for (let i = 0; i < 12; i += 2)
        k.far.face(gold, loop(i, -0.06), loop(i, 0.06), loop(i + 2, 0.06), loop(i + 2, -0.06))
      k.closeUp = false
    }
    k.at(0, 0.223, 0)
    k.blob(0xffb91f, 0, 3.37, 0, 0.31)
  } else {
    k.box(trim, 0, 2.451, 0, 1.128, 0.789, 1.128)
    k.box(white, 0, 2.847, 0, 1.252, 0.127, 1.252)
    k.at(0, 0.223, 0, PI / 4)
    k.cyl(c, 0, 3.106, 0, 0.933, 0.405, 0.076, 4)
    k.glow().blob(gold, 0, 3.364, 0, 0.158)
    for (let j = 0; j < 4; j++) {
      k.at(0, 0.223, 0, (j * PI) / 2)
      k.facade = true
      k.box(c, 0, 2.473, 0.563, 0.998, 0.568, 0.035)
      for (const x of [-0.226, 0.226]) {
        k.glow(0.34).blob(white, x, 2.603, 0.586, 0.109)
        k.box(white, x, 2.46, 0.583, 0.131, 0.144, 0.031)
        if (x > 0)
          k.face(white, V(x - 0.125, 2.347, 0.613), V(x + 0.125, 2.347, 0.613), V(x, 2.521, 0.613))
        for (const i of [-1, 1]) k.box(white, x + i * 0.044, 2.342, 0.581, 0.056, 0.138, 0.03)
      }
      k.facade = false
    }
  }
  k.at()
}
function structure(kit) {
  const m = kit.mesh()
  m.userData.staticShadow = true
  return m
}

// A path or scenery edit shouldn't rebuild the coaster mesh and upload all of
// its vertex buffers again. Keep each model bound to the same simulation object.
// Completing a track edit creates a new ride, even when its numeric ID survives.
const models = new WeakMap()
function designKey(s, b) {
  const stations =
    b.ports &&
    [b, ...(b.stops || [])].map((st, i) => {
      const h = stationHeight(b, i)
      const gates = Object.values(st.ports)
      return [st.ports, h, h < 0 && gates.map((gate) => gate && pathY(s, ...gate))]
    })
  return JSON.stringify([
    b.type,
    b.x,
    b.z,
    b.rot,
    height(s, b.x, b.z),
    b.color,
    b.carColor,
    b.cars,
    b.trainCount,
    stations,
  ])
}
export function retainAttractions(s, world) {
  if (!world) return
  const live = new Set(s.objects),
    retained = new Map()
  for (const group of [...world.children]) {
    const model = models.get(group)
    if (!model) continue
    const b = group.userData.b
    if (!live.has(b) || model.key !== designKey(s, b)) continue
    world.remove(group)
    retained.set(b, model)
  }
  return retained
}
export function attractions(s, scene, anims, trains, retained) {
  const shops = new Map()
  for (let b of s.objects) {
    let g = goods[b.type]
    if (g.group === 'scenery') continue
    const existing = retained?.get(b)
    if (existing) {
      scene.add(existing.group)
      if (existing.animate) anims.push(existing.animate)
      trains.push(...existing.runners)
      if (!g.thrill) shops.set(b.type, existing.body)
      continue
    }
    let group = new T.Group(),
      k = new Kit(),
      motions = [],
      runners = []
    group.position.set(b.x, height(s, b.x, b.z), b.z)
    group.rotation.y = (b.rot * PI) / 2
    if (!g.thrill) {
      if (!shops.has(b.type)) shop(b, k)
    } else if (['rocket', 'junior', 'custom'].includes(b.type)) coaster(b, k, group, motions, runners)
    else if (b.type === 'wheel') wheel(b, k, group, motions)
    else if (b.type === 'carousel') carousel(b, k, group, motions)
    else if (fairground[b.type]) fairground[b.type](b, k, group, motions)
    else smallRide(b, k, group, motions)
    if (b.ports) {
      let gates = new Kit()
      for (const [i, st] of [b, ...(b.stops || [])].entries())
        for (let which of ['in', 'out']) {
          let gate = st.ports[which]
          if (gate) {
            const x = gate[0] - b.x,
              z = gate[1] - b.z,
              h = stationHeight(b, i)
            const y = h < 0 ? pathY(s, ...gate) - group.position.y : 0
            booth(gates, x, y, z, gate[2], which === 'in', h < 0 && y - h <= 1)
            if (h < 0 && y - h > 1) lift(gates, x, z, gate[2], y, h, which === 'in')
          }
        }
      if (gates.vertices) {
        let m = structure(gates)
        m.rotation.y = -group.rotation.y
        group.add(m)
      }
    }
    const animate = motions.length
      ? (time, dt) => {
          for (const f of motions) f(b.elapsed ?? 0, dt, !!b.running)
        }
      : null
    if (animate) anims.push(animate)
    trains.push(...runners)
    // Duplicate stalls share geometry, with separate transforms and picking.
    const body = shops.get(b.type)?.clone() || structure(k)
    if (!g.thrill) shops.set(b.type, body)
    group.add(body)
    group.userData.b = b
    trackDetail(group, body)
    models.set(group, { key: designKey(s, b), group, body, animate, runners })
    scene.add(group)
  }
}
