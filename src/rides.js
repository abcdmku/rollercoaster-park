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
  fence,
  ring,
  pennant,
  canopy,
  polar,
  palette,
  balloon,
} from './kit.js'
import { goods, height, pathY, PI, TAU } from './park.js'
import { booth, lift } from './site.js'
import { stationHeight } from './blocks.js'
import { boardwalk, sunWheel, deck, rigging } from './midway.js'
import { portrait } from './people.js'
import { gameName } from './identity.js'
import { fairground } from './fairground.js'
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
  for (let s of [-1, 1]) {
    fence(k, V(3.56 * s, 0.2, -1.67), V(3.56 * s, 0.2, 1.67), white)
    pennant(k, s * 3.47, 0.25, 1.58, red, 1.22)
  }
  boardwalk(k, c)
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
      rim.beam(white, p(i, r, z), p(i + 0.5, outer, z), 0.068)
      rim.beam(white, p(i + 0.5, outer, z), p(i + 1, r, z), 0.068)
      rim.beam(i % 2 ? white : c, p(i, inner, z), V(0, 0, z), 0.118)
      rim.beam(i % 2 ? c : white, p(i, inner, z), p(i + 1.2, 1.12, z), 0.052)
      for (let j = 0; j < 5; j++) {
        const v = p(i, r - 0.362, z + sign * 0.047).lerp(p(i + 1, r - 0.362, z + sign * 0.047), j / 5)
        rim.glow(4 + j).blob(j % 2 ? 0xffdc4a : white, v.x, v.y, v.z, 0.137)
      }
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
  cab.cyl(steel, 0, 0, -0.396, 0.092, 0.088, 0.092, 10, PI / 2)
  cab.box(dark, 0, -0.029, -0.388, 0.085, 0.47, 0.083)
  // Build a hollow tub, with a rolled lip and a padded seat inside.
  function band(kit, paint, r0, y0, r1, y1) {
    const at = (j, r, y) => V(r * Math.sin((j * TAU) / 10), y, r * Math.cos((j * TAU) / 10))
    for (let j = 0; j < 10; j++)
      kit.face(paint, at(j, r0, y0), at(j + 1, r0, y0), at(j + 1, r1, y1), at(j, r1, y1))
  }
  band(enamel, co, 0.348, -0.562, 0.453, -0.199)
  band(cab, 0xffecaa, 0.441, -0.27, 0.459, -0.218)
  band(enamel, shade(co, 0.65), 0.453, -0.199, 0.421, -0.199)
  band(enamel, shade(co, 0.8), 0.421, -0.199, 0.335, -0.5)
  cab.box(dark, 0, -0.335, 0.117, 0.54, 0.067, 0.26)
  enamel.box(shade(co, 0.57), 0, -0.225, 0.015, 0.55, 0.22, 0.072)
  const riders = new Kit()
  enamel.cyl(shade(co, 0.46), 0, -0.57, 0, 0.244, 0.093, 0.346, 10)
  cab.cyl(gold, 0, -0.516, 0, 0.361, 0.04, 0.376, 10)
  enamel.cyl(co, 0, 0.252, 0, 0.519, 0.179, 0.21, 10)
  cab.cyl(white, 0, 0.168, 0, 0.504, 0.072, 0.504, 10)
  cab.cyl(gold, 0, 0.336, 0, 0.133, 0.064, 0.069, 8)
  for (let j of [-1, 1]) {
    cab.box(0xffe6ad, 0, -0.38, 0.401 * j, 0.19, 0.117, 0.043)
    cab.glow().blob(0xffb341, 0, -0.38, 0.427 * j, 0.095)
  }
  for (let m of [-1, 1]) {
    // The front sill and the brass handrail curve around the rider.
    const grip = V(m * 0.146, -0.183, 0.41)
    cab.closeUp = true
    cab.beam(gold, V(0, -0.183, 0.434), grip, 0.023, 0.023, true)
    cab.beam(gold, grip, V(m * 0.271, -0.183, 0.327), 0.023, 0.023, true)
    enamel.beam(co, V(0, -0.219, 0.435), V(m * 0.147, -0.219, 0.41), 0.052, 0.034)
    cab.cyl(dark, grip.x, -0.209, grip.z, 0.012, 0.074, 0.012, 6)
    cab.blob(0xffeab6, grip.x, grip.y, grip.z, 0.034)
    cab.closeUp = false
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
  deck(k, 3.11, c, 'carousel')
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
      horses.at(p.x, 0, p.z, -a - PI / 2)
      horses.cyl(gold, 0, 1.46, 0, 0.042, 2.14, 0.04, 6)
      let col = [white, 0xffc376, white, 0xab4a21][(i + j) % 4],
        y = 1.023 + Math.sin(i * 1.9) * 0.137
      horses.blob(col, 0, y, 0, 0.862, 0.423, 0.359)
      horses.box(col, 0.285, y + 0.199, 0, 0.199, 0.44, 0.198, 0, 0, -0.4)
      horses.blob(col, 0.42, y + 0.356, 0, 0.36, 0.226, 0.224)
      for (let side of [-1, 1]) {
        horses.blob(dark, 0.432, y + 0.38, side * 0.101, 0.038)
        horses.cyl(col, 0.346, y + 0.48, side * 0.065, 0.047, 0.147, 0.006, 5)
        horses.closeUp = true
        horses.beam(0xd52f24, V(0.5, y + 0.265, side * 0.088), V(0.5, y + 0.42, side * 0.088), 0.031)
        horses.beam(0xdba92f, V(0.51, y + 0.31, side * 0.1), V(0.07, y + 0.27, side * 0.131), 0.022)
        horses.closeUp = false
      }
      horses.box(0x6c3929, 0.239, y + 0.33, 0, 0.093, 0.329, 0.23, 0, 0, -0.41)
      horses.box(palette[i % 6], 0, y + 0.125, 0, 0.29, 0.168, 0.37)
      horses.beam(col, V(0.211, y, 0), V(0.396, y - 0.29, 0), 0.105)
      horses.beam(col, V(-0.234, y, 0), V(-0.401, y - 0.27, 0), 0.117)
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
  k.cyl(c, 0, 2.433, 0, 2.953, 0.395, 3.06, 32)
  ring(k, gold, 2.98, 2.226, 0.127, 32)
  for (let i = 0; i < 32; i++) {
    let a = (i * TAU) / 32,
      p = polar(3, a)
    k.glow().blob(i % 2 ? 0xffb531 : 0xffedbd, p.x, 2.406, p.z, 0.194)
    let v = polar(3.007, a + 0.09)
    k.glow(0.81).blob(gold, v.x, 2.403, v.z, 0.1)
  }
  canopy(k, c, 2.785, 3.18, 1.36, 24)
  for (let i = 0; i < 24; i++) {
    let a = (TAU * i) / 24,
      p = polar(3.133, a, 2.8)
    k.beam(0xffbd23, p, V(0, 4.164, 0), 0.044)
    k.glow().blob(gold, p.x, p.y, p.z, 0.141)
    for (let j = 1; j < 7; j++) {
      let v = p.clone().lerp(V(0, 4.184, 0), j / 8)
      k.glow(0.9).box(0xffdc71, v.x, v.y + 0.012, v.z, 0.086, 0.083, 0.086)
    }
    const mid = polar(3.014, a + TAU / 48, 2.38)
    k.box(0x8e362f, mid.x, 2.427, mid.z, 0.106, 0.31, 0.451, -a - TAU / 48)
    k.glow(0.52).box(0xffb52a, mid.x * 1.017, 2.425, mid.z * 1.017, 0.049, 0.183, 0.262, -a - TAU / 48)
    k.blob(0xa32c3f, mid.x * 1.032, 2.428, mid.z * 1.032, 0.136)
  }
  ring(k, 0xffcd44, 1.223, 3.632, 0.079, 24)
  k.cyl(0x9b302a, 0, 4.076, 0, 0.662, 0.237, 0.589, 16)
  ring(k, gold, 0.62, 4.017, 0.079, 24)
  for (let i = 0; i < 16; i++) {
    const p = polar(0.612, (i * TAU) / 16)
    k.glow().blob(0xffbf34, p.x, 4.126, p.z, 0.132)
  }
  k.cyl(gold, 0, 4.239, 0, 0.446, 0.313, 0.12, 12)
  k.blob(gold, 0, 4.431, 0, 0.27)
  pennant(k, 0, 4.46, 0, c, 0.756)
}
function smallRide(b, k, group, anims) {
  let c = b.color,
    spin = new Kit(),
    type = b.type,
    r = type === 'drop' ? 1.43 : type === 'tea' ? 2.39 : 3.34
  k.cyl(0x807169, 0, 0.092, 0, r, 0.184, r, 24)
  deck(k, r, c, type)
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
    k.box(c, 0, 4, 0, 0.71, 8, 0.71)
    for (let i of [-1, 1])
      for (let j of [-1, 1]) k.box(white, 0.347 * i, 4, 0.347 * j, 0.097, 8.1, 0.097)
    for (let i = 0; i < 10; i++) k.glow(0.62).cyl(gold, 0, i * 0.78 + 0.41, 0, 0.53, 0.13, 0.53, 8)
    k.cyl(c, 0, 8.08, 0, 0.82, 0.52, 0.65)
    k.cyl(gold, 0, 8.583, 0, 0.7, 0.5, 0)
    pennant(k, 0, 8.8, 0)
    spin.cyl(c, 0, 0, 0, 1.18, 0.29, 1.18, 12)
    for (let i = 0; i < 12; i++) {
      let p = polar(0.91, (i * TAU) / 12)
      spin.glow(0.41).box(gold, p.x, 0.35, p.z, 0.309, 0.52, 0.331, (-i * TAU) / 12)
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
    ring(k, 0xfcaf33, 3.09, 0.263, 0.078, 32)
    ring(k, 0xffdf7b, 2.31, 0.265, 0.049, 32)
    k.cyl(c, 0, 1.86, 0, 0.714, 3.47, 0.346, 16)
    for (let i = 0; i < 5; i++)
      k.cyl(gold, 0, i * 0.65 + 0.62, 0, 0.732 - i * 0.068, 0.23, 0.712 - i * 0.068, 16)
    canopy(spin, c, 3.88, 2.47, 1.04, 20)
    for (let i = 0; i < 20; i++) {
      const a = (TAU * i) / 20,
        p = polar(2.468, a, 3.925)
      spin.beam(0xf9b637, p, V(0, 4.965, 0), 0.037)
      for (let j = 1; j <= 5; j++) {
        const v = p.clone().lerp(V(0, 4.94, 0), j * 0.15)
        spin.glow(0.89).box(i % 2 ? 0xff9c38 : 0x91fcfe, v.x, v.y, v.z, 0.089, 0.085, 0.089)
      }
      spin.glow().blob(i % 2 ? 0xffcb42 : 0xff7f66, p.x, p.y, p.z, 0.166)
    }
    ring(spin, gold, 0.874, 4.59, 0.075, 20)
    spin.cyl(teal, 0, 4.99, 0, 0.48, 0.324, 0.249, 12)
    spin.cyl(gold, 0, 5.16, 0, 0.29, 0.072, 0.295, 12)
    spin.blob(gold, 0, 5.28, 0, 0.244)
    pennant(spin, 0, 5.32, 0)
    spin.cyl(gold, 0, 3.626, 0, 2.26, 0.24, 2.444, 20)
    for (let i = 0; i < 16; i++) {
      let a = (i * PI) / 8,
        p = polar(2.925, a)
      for (let j of [-0.048, 0.048])
        spin.beam(dark, polar(2.158, a + j, 3.643), polar(2.925, a + j, 1.143), 0.024)
      spin.box(palette[i % 6], p.x, 1.115, p.z, 0.423, 0.261, 0.416, -a)
      spin.at(p.x, 0, p.z, -a)
      spin.box(palette[i % 6], 0, 1.304, 0.165, 0.421, 0.343, 0.07)
      spin.glow(0.55).box(0xffd462, 0, 1.442, 0.165, 0.438, 0.064, 0.087)
      spin.box(0x184170, 0, 1.341, 0, 0.218, 0.284, 0.219)
      spin.blob(0xffbf8c, 0, 1.579, 0, 0.223)
      spin.blob([0x693e24, 0xe88728, 0x33223a][i % 3], 0, 1.642, 0.015, 0.244, 0.144, 0.238)
      for (const j of [-1, 1]) {
        spin.box(0xffbe7d, j * 0.134, 1.324, -0.08, 0.072, 0.081, 0.214)
        spin.box(0x353258, j * 0.061, 1.139, -0.198, 0.083, 0.219, 0.085)
      }
      spin.beam(gold, V(-0.198, 1.31, -0.175), V(0.198, 1.31, -0.175), 0.032)
      spin.at()
    }
  } else {
    spin.cyl(c, 0, 0.282, 0, 2.22, 0.145, 2.22, 24)
    spin.cyl(gold, 0, 0.87, 0, 0.382, 1.14, 0.231)
    canopy(spin, c, 1.49, 0.84, 0.54, 10)
    for (let i = 0; i < 6; i++) {
      let a = (i * PI) / 3,
        v = polar(1.467, a)
      spin.cyl(i % 2 ? c : 0x0cb9cf, v.x, 0.728, v.z, 0.327, 0.66, 0.591)
      spin.glow(0.54).cyl(0xffdfa5, v.x, 1.04, v.z, 0.618, 0.088)
      spin.cyl(0x962563, v.x, 1.09, v.z, 0.478, 0.043)
      spin.blob(0xffba8d, v.x, 1.167, v.z, 0.255)
      spin.blob(i % 2 ? 0xa3562c : 0x271e2b, v.x, 1.248, v.z, 0.262, 0.165, 0.264)
      spin.blob(gold, v.x + 0.56, 0.857, v.z, 0.303, 0.39, 0.243)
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
function marquee(k, word, c, y, z, width) {
  const unit = Math.min(0.057, (width - 0.27) / (word.length * 4))
  k.box(0x5d2c29, 0, y, z, width, 0.423, 0.104)
  k.box(shade(c, 0.38), 0, y, z + 0.05, width - 0.065, 0.362, 0.039)
  for (const side of [-1, 1]) {
    k.box(gold, 0, y + side * 0.194, z + 0.067, width, 0.036, 0.04)
    k.glow().blob(0xffcb63, side * (width / 2 - 0.081), y, z + 0.084, 0.095)
  }
  for (let n = 0; n < word.length; n++)
    for (let row = 0; row < 5; row++) {
      if (word[n] === ' ') continue
      const bits = lettering[word[n]][row]
      for (let j = 0; j < 3; j++) {
        if (!(bits & (4 >> j))) continue
        const from = j
        while (j < 2 && bits & (4 >> (j + 1))) j++
        const x = unit * (4 * n + (from + j) / 2 - 2 * word.length + 1)
        k.glow(0.75).box(0xffeab1, x, y + (2 - row) * unit, z + 0.08, (j - from + 1) * unit, unit, 0.032)
      }
    }
}
// The serving hatch is seen at eye level. Build the attendant and tray in
// the local frame of each counter so rotated stalls work from every side.
function servingWindow(k, t, c, skin) {
  const hair = 0x4b2822
  k.box(0x452932, 0, 0.92, 1.202, 1.95, 1.035, 0.06)
  k.glow(0.34).box(0xffb859, 0, 0.924, 1.236, 1.85, 0.902, 0.015)
  for (const sign of [-1, 1]) {
    k.box(wood, sign * 0.49, 0.903, 1.248, 0.045, 0.93, 0.06)
    k.box(0x642d23, sign * 0.697, 0.965, 1.273, 0.414, 0.058, 0.112)
    for (let j = 0; j < 3; j++) {
      const x = sign * (0.563 + j * 0.13)
      k.box([0x5eafba, red, gold][j], x, 1.073, 1.266, 0.104, 0.168, 0.093)
      k.box(white, x, 1.167, 1.266, 0.08, 0.023, 0.086)
      k.box(white, x, 1.065, 1.318, 0.081, 0.052, 0.015)
    }
  }
  k.glow(0.76).box(0xffefb1, 0, 1.338, 1.274, 0.793, 0.058, 0.07)
  k.box(white, 0, 0.647, 1.306, 0.31, 0.359, 0.127)
  k.box(c, 0, 0.632, 1.377, 0.211, 0.258, 0.025)
  k.box(white, -0.059, 0.724, 1.396, 0.071, 0.043, 0.013)
  const frame = k.frame.clone()
  k.frame.multiply(new T.Matrix4().makeTranslation(0, 0.24, 1.326)).scale(V(1.23, 1.23, 1.23))
  k.far.box(skin, 0, 0.533, 0.016, 0.218, 0.217, 0.22)
  for (const x of [-0.045, 0.045]) k.far.box(hair, x, 0.549, 0.131, 0.026, 0.042, 0.015)
  k.far.box(c, 0, 0.646, 0.032, 0.24, 0.071, 0.268)
  k.closeUp = true
  portrait(k, { skin, hair, c, cap: true })
  k.closeUp = false
  k.frame.copy(frame)
  for (const sign of [-1, 1]) {
    k.blob(white, sign * 0.164, 0.718, 1.317, 0.137, 0.205, 0.154)
    k.beam(skin, V(sign * 0.177, 0.695, 1.346), V(sign * 0.183, 0.593, 1.4), 0.088, 0.078, true)
    k.blob(skin, sign * 0.187, 0.589, 1.407, 0.105, 0.092, 0.11)
  }
  k.box(white, 0, 0.505, 1.32, 2.063, 0.082, 0.333)
  k.box(c, 0, 0.444, 1.443, 2.07, 0.048, 0.082)
  k.box(0x392c37, -0.395, 0.677, 1.389, 0.242, 0.257, 0.143)
  k.glow(0.66).box(0x88efbc, -0.395, 0.715, 1.465, 0.185, 0.075, 0.022)
  for (let i = 0; i < 4; i++) k.box(white, -0.463 + i * 0.046, 0.615, 1.467, 0.03, 0.028, 0.02)
  const x = 0.32,
    z = 1.379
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
    for (let i of [-0.29, 0.29]) k.cyl(dark, i, 0.186, 0.301, 0.185, 0.065, 0.185, 10, PI / 2)
    for (let j = 0; j < 14; j++)
      balloon(
        k,
        0.36 * Math.cos(j * 2.3),
        0.72,
        0.334 * Math.sin(j * 2.3),
        palette[j % 6],
        0.53 + j * 0.07,
      )
    return
  }
  const snacks = ['burger', 'drink', 'ice'].includes(t)
  let c = { ice: 0xff548f, drink: 0x159791, burger: 0xec4324, toilet: 0x3098cf, gift: 0x854eb2 }[t]
  k.facade = true
  for (let j = 0; j < 4; j++) {
    k.at(0, 0, 0, (j * PI) / 2)
    const word = { ice: 'ICE', drink: 'LEMON', burger: 'BURGER', toilet: 'WC', gift: 'GIFTS' }[t]
    marquee(k, word, c, 1.99, 1.327, 1.728)
    k.box(shade(c, 0.62), 0, 0.191, 1.195, 2.495, 0.116, 0.102)
    k.box(0xffce7d, 0, 0.51, 1.195, 2.433, 0.036, 0.046)
    for (let i = -4; i <= 4; i++) {
      k.box(shade(c, 0.62), i * 0.23, 0.375, 1.178, 0.018, 0.228, 0.019)
      k.glow().blob(i % 2 ? 0xffd992 : 0xff9940, i * 0.265, 1.828, 1.352, 0.089)
    }
    for (const side of [-1, 1]) {
      const x = side * 1.075
      k.box(0xffd184, x, 1, 1.231, 0.098, 1.32, 0.129)
      k.box(shade(c, 0.5), x, 0.487, 1.29, 0.164, 0.175, 0.142)
      k.box(c, x, 1.344, 1.262, 0.159, 0.135, 0.136)
      k.box(gold, x, 1.276, 1.253, 0.145, 0.046, 0.185)
      for (let i = 0; i < 5; i++)
        k.box(i % 2 ? white : c, x, 0.64 + 0.124 * i, 1.291, 0.098, 0.122, 0.045)
      k.box(0xfec558, side * 0.937, 2.005, 1.281, 0.082, 0.265, 0.088)
      k.glow().blob(0xffeab4, side * 0.937, 2.169, 1.285, 0.127)
    }
    if (snacks) {
      servingWindow(k, t, c, [0xd89566, 0xffbb82, 0x9f5d40][(j + t.length) % 3])
      continue
    }
    k.glow(0.34).box(0xff9347, 0, 1.109, 1.188, 1.887, 0.621, 0.02)
    k.box(0x543337, 0, 1.025, 1.213, 1.868, 0.048, 0.03)
    for (let sign of [-1, 1]) {
      k.box(0x713330, sign * 0.942, 1.104, 1.221, 0.066, 0.747, 0.082)
      k.box(wood, sign * 0.352, 1.104, 1.208, 0.042, 0.714, 0.049)
      k.box(0xffd793, sign * 1.117, 1.068, 1.183, 0.119, 1.26, 0.131)
      k.box(c, sign * 1.117, 0.732, 1.183, 0.152, 0.129, 0.17)
      for (let j = 0; j < 3; j++) {
        const x = sign * (0.46 + j * 0.173)
        k.cyl([0xec4542, 0xffdc5e, 0x35bcbc][j], x, 1.127, 1.242, 0.045, 0.157)
        k.cyl(white, x, 1.225, 1.242, 0.025, 0.045)
      }
    }
    k.box(dark, 0.82, 0.884, 1.314, 0.22, 0.22, 0.167)
    k.glow(0.5).box(0x78ffb8, 0.82, 0.902, 1.405, 0.153, 0.064, 0.027)
  }
  k.facade = false
  k.at()
  k.box(0xafa091, 0, 0.062, 0, 2.922, 0.121, 2.886)
  k.box(0xffe3ab, 0, 0.91, 0, 2.335, 1.655, 2.26)
  k.box(c, 0, 0.368, 0, 2.415, 0.45, 2.341)
  for (let i = 0; i < 4; i++) {
    let a = (i * PI) / 2,
      p = polar(1.155, a)
    k.box(dark, p.x, 1.163, p.z, 0.061, 0.869, 1.957, -a)
    if (!snacks) k.box(white, p.x * 1.07, 0.696, p.z * 1.07, 0.36, 0.137, 2.029, -a)
    for (let j = -3; j <= 3; j++) {
      let x = Math.cos(a) * 1.275 - Math.sin(a) * j * 0.337,
        z = Math.sin(a) * 1.275 + Math.cos(a) * j * 0.337
      const cloth = j % 2 ? c : white
      const lipX = x + 0.297 * Math.cos(a),
        lipZ = z + 0.297 * Math.sin(a)
      k.blob(cloth, lipX, 1.407, lipZ, i % 2 ? 0.322 : 0.117, 0.186, i % 2 ? 0.117 : 0.322)
      k.box(gold, lipX, 1.546, lipZ, 0.03, 0.035, 0.336, -a)
      k.box(j % 2 ? c : white, x, 1.633, z, 0.581, 0.125, 0.344, -a, 0, -0.406)
      k.box(
        j % 2 ? c : white,
        x * 1.0 + 0.253 * Math.cos(a),
        1.453,
        z + 0.253 * Math.sin(a),
        0.094,
        0.196,
        0.34,
        -a,
      )
    }
    if (snacks) continue
    for (let j of [-0.65, -0.42, 0.53]) {
      let m = p
        .clone()
        .multiplyScalar(1.099)
        .add(polar(j, a + PI / 2))
      k.cyl(j < -0.5 ? gold : 0x6bd3ea, m.x, 0.87, m.z, 0.078, 0.18)
    }
    k.blob(0xffbb7a, p.x * 1.066, 1.216, p.z * 1.066, 0.253)
    k.box(c, p.x * 1.062, 1.04, p.z * 1.062, 0.233, 0.296, 0.248)
    k.blob(white, p.x * 1.06, 1.348, p.z * 1.06, 0.294, 0.152, 0.292)
  }
  k.box(white, 0, 1.883, 0, 2.698, 0.166, 2.694)
  k.box(c, 0, 2.023, 0, 2.518, 0.145, 2.505)
  if (t === 'ice') {
    k.cyl(0xe28e3d, 0, 2.557, 0, 0.16, 1.01, 0.56, 12)
    k.blob(white, 0, 3.091, 0, 1.344, 1.017, 1.343)
    k.blob(0xff79a4, 0.063, 3.526, 0, 1.027, 0.906, 1.016)
    for (let i = 0; i < 15; i++) {
      const a = (i * TAU) / 15,
        p = polar(0.52, a, 2.99)
      k.blob(i % 3 === 0 ? 0xffcada : white, p.x, p.y, p.z, 0.26, 0.34 + 0.114 * Math.sin(i * 3), 0.253)
      k.beam(0xffb75b, polar(0.262, a, 2.24), polar(0.564, a + 0.49, 3.023), 0.041)
      k.beam(0xc77333, polar(0.262, a, 2.24), polar(0.564, a - 0.49, 3.023), 0.035)
      const dot = polar(0.42, a, 3.7 + 0.065 * Math.sin(i * 3.31))
      k.box(palette[i % 6], dot.x, dot.y, dot.z, 0.059, 0.129, 0.052, -a, 0.47)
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
    k.cyl(gold, 0, 2.716, 0, 0.404, 1.271, 0.605, 12)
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
      k.at(0, 0, 0, (turn * PI) / 2)
      k.box(gold, 0, 3.069, 0.574, 0.217, 0.201, 0.037)
      k.box(gold, 0, 3.171, 0.268, 0.196, 0.041, 0.583)
      for (let i = 0; i < 12; i++) {
        const p = (j) =>
          V(0, 3.32 + 0.171 * Math.sin((j * TAU) / 12), 0.242 + 0.199 * Math.cos((j * TAU) / 12))
        k.beam(gold, p(i), p(i + 1), 0.12, 0.055)
      }
    }
    k.at()
    k.blob(0xffb91f, 0, 3.37, 0, 0.31)
  } else {
    for (let j of [-1, 1]) {
      k.box(c, 0, 2.497, j * 0.62, 1.754, 0.891, 0.134)
      for (let i of [-0.354, 0.354]) {
        k.blob(white, i, 2.722, j * 0.707, 0.203)
        k.box(white, i, 2.389, j * 0.707, 0.22, 0.351, 0.058)
      }
    }
  }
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
            booth(gates, x, y, z, gate[2], which === 'in')
            if (h < 0 && y - h > 1) lift(gates, x, z, gate[2], y, h, which === 'in')
          }
        }
      let m = structure(gates)
      m.rotation.y = -group.rotation.y
      group.add(m)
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
