import {
  T,
  V,
  white,
  red,
  teal,
  steel,
  gold,
  dark,
  shade,
  canopy,
  ring,
  polar,
  pennant,
  palette,
  fence,
} from './kit.js'
import { RideKit as Kit } from './rideKit.js'
import { rideInstances } from './rideInstances.js'
import { PI, TAU } from './park.js'

function rider(k, x, y, z, i) {
  k.box(palette[(i + 2) % 6], x, y, z, 0.24, 0.276, 0.207)
  k.blob(0xffba79, x, y + 0.235, z, 0.238)
  k.blob(i % 2 ? 0x66392a : 0x362136, x, y + 0.315, z, 0.244, 0.14, 0.231)
}
function base(k, r, c) {
  k.cyl(steel, 0, 0.096, 0, r, 0.192, r, 32)
  k.cyl(white, 0, 0.215, 0, r, 0.058, r, 32)
  k.cyl(0xe3b26e, 0, 0.271, 0, r - 0.12, 0.08, r - 0.12, 32)
  for (let j = 0; j < 24; j++) {
    let a = (j * TAU) / 24,
      v = polar(r - 0.06, a)
    k.cyl(c, v.x, 0.494, v.z, 0.047, 0.48)
    k.glow().blob(j % 2 ? red : gold, v.x, 0.746, v.z, 0.14)
  }
  ring(k, c, r - 0.06, 0.64, 0.055)
}
function planes(b, k, group, anims) {
  let c = b.color
  base(k, 3.43, c)
  k.cyl(teal, 0, 1.27, 0, 0.59, 2.21, 0.34, 12)
  k.cyl(white, 0, 2.216, 0, 0.692, 0.35, 0.67, 12)
  k.cyl(c, 0, 2.454, 0, 0.657, 0.137, 0.602, 12)
  canopy(k, c, 2.61, 0.983, 0.551, 10)
  pennant(k, 0, 3.142, 0)
  const hub = new T.Group()
  group.add(hub)
  const strut = new Kit(),
    trim = new Kit(),
    fuselage = new Kit(),
    prop = new Kit(),
    shirts = new Kit(),
    hair = new Kit()
  strut.box(white, 1.234, 0, 0, 2.48, 0.114, 0.124)
  strut.beam(steel, V(0.47, -0.29, 0), V(2.276, 0, 0), 0.094)
  fuselage.blob(0xffffff, 0, 0.08, 0, 0.526, 0.397, 1.5)
  fuselage.box(0xffffff, 0, 0.295, 0.557, 0.083, 0.432, 0.268)
  trim.cyl(dark, 0, 0.111, -0.624, 0.198, 0.211, 0.17, 10, PI / 2)
  trim.box(white, 0, 0.194, 0.52, 0.865, 0.076, 0.249)
  shirts.box(0xffffff, 0, 0.231, 0.052, 0.24, 0.276, 0.207)
  trim.blob(0xffba79, 0, 0.466, 0.052, 0.238)
  hair.blob(0xffffff, 0, 0.546, 0.052, 0.244, 0.14, 0.231)
  for (const y of [0.013, 0.52]) {
    fuselage.box(0xffffff, 0, y, -0.158, 1.539, 0.064, 0.369)
    for (const x of [-0.585, 0.585]) trim.glow(0.39).box(white, x, y + 0.008, -0.16, 0.129, 0.077, 0.376)
  }
  for (const x of [-0.585, 0.585]) trim.box(gold, x, 0.26, -0.163, 0.043, 0.529, 0.044)
  prop.box(white, 0, 0, 0, 0.061, 0.74, 0.051)
  prop.blob(gold, 0, 0, 0, 0.149)

  const arms = [],
    fleet = [],
    props = [],
    pivots = []
  for (let i = 0; i < 8; i++) {
    pivots.push(new T.Matrix4().makeRotationY((-i * TAU) / 8).setPosition(0, 1.87, 0))
    arms.push(new T.Object3D())
    fleet.push(new T.Object3D())
    props.push(new T.Object3D())
  }
  fleet[0].matrixAutoUpdate = false
  hub.add(fleet[0])
  group.userData.seat = { anchor: fleet[0], eye: V(0, 0.649, -0.197), look: V(0.23, 0.32, -3) }
  const bounds = new T.Sphere(V(0, 1.87, 0), 4)
  const batches = [
    rideInstances(hub, strut, arms, { bounds }),
    rideInstances(hub, prop, props, { bounds }),
    rideInstances(hub, trim, fleet, { bounds }),
    rideInstances(hub, fuselage, fleet, {
      bounds,
      colors: [0xffae13, c, 0x258ec4, c, 0x69bd41, c, 0xf5567b, c],
    }),
    rideInstances(hub, shirts, fleet, { bounds, colors: [...palette.slice(2), ...palette.slice(0, 2)] }),
    rideInstances(hub, hair, fleet, { bounds, colors: [0x362136, 0x66392a] }),
  ]
  const blade = new T.Matrix4()
  let lastTime
  anims.push((t) => {
    if (lastTime === t) return
    lastTime = t
    hub.rotation.y = t * 0.761
    blade.makeRotationZ(t * 14).setPosition(0, 0.109, -0.756)
    for (let i = 0; i < fleet.length; i++) {
      const angle = 0.303 * Math.sin(t * 1.62 + (3 * i * TAU) / 8)
      const arm = arms[i].matrix.makeRotationZ(angle).premultiply(pivots[i])
      // The plane counter-rotates to stay level as its arm rises and dips.
      const plane = fleet[i].matrix
        .makeRotationZ(0.127 - angle)
        .setPosition(2.45, 0, 0)
        .premultiply(arm)
      props[i].matrix.multiplyMatrices(plane, blade)
    }
    fleet[0].matrixWorldNeedsUpdate = true
    for (const update of batches) update(true)
  })
}
function lookout(b, k, group, anims) {
  const c = b.color
  base(k, 2.36, c)
  k.cyl(white, 0, 5.74, 0, 0.524, 11.23, 0.391, 12)
  for (let i = 0; i < 6; i++) {
    let v = polar(0.425, (i * PI) / 3)
    k.box(c, v.x, 5.733, v.z, 0.109, 11.33, 0.109)
  }
  for (let i = 0; i < 14; i++)
    k.glow(0.61).cyl(i % 2 ? gold : c, 0, 0.785 + i * 0.8, 0, 0.556, 0.121, 0.556, 12)
  k.cyl(c, 0, 11.491, 0, 0.97, 0.374, 0.741, 16)
  k.cyl(gold, 0, 11.993, 0, 0.705, 0.694, 0.077, 12)
  pennant(k, 0, 12.29, 0, red, 0.93)
  const cabin = new Kit()
  cabin.cyl(c, 0, -0.595, 0, 1.047, 0.45, 1.952, 24)
  cabin.cyl(white, 0, -0.33, 0, 1.949, 0.113, 1.945, 24)
  cabin.cyl(0x237590, 0, 0, 0, 1.779, 0.648, 1.875, 24)
  cabin.cyl(c, 0, 0.382, 0, 2.007, 0.165, 1.979, 24)
  cabin.cyl(white, 0, 0.667, 0, 1.963, 0.433, 0.824, 24)
  for (let i = 0; i < 24; i++) {
    let a = (i * TAU) / 24,
      v = polar(1.813, a)
    cabin.box(white, v.x, 0, v.z, 0.081, 0.672, 0.089, -a)
    let bulb = polar(1.951, a)
    cabin.glow().blob(i % 2 ? gold : red, bulb.x, 0.372, bulb.z, 0.149)
    let window = polar(1.844, a + 0.139)
    cabin.glow(0.38).box(0xffce7f, window.x, 0.019, window.z, 0.043, 0.42, 0.213, -a - 0.139, 0, -0.12)
  }
  const m = cabin.mesh()
  group.add(m)
  group.userData.seat = { anchor: m, eye: V(2.016, 0.09, 0), look: V(5, -1.19, -0.67) }
  anims.push((t) => {
    m.rotation.y = 0.349 * t
    m.position.y = 1.322 + 4.363 * (1 - Math.cos((t * TAU) / 22))
  })
}
function orbit(b, k, group, anims) {
  const c = b.color
  k.box(steel, 0, 0.097, 0, 10.41, 0.196, 5.881)
  k.box(0xdac7a1, 0, 0.224, 0, 10.22, 0.088, 5.76)
  for (let side of [-1, 1]) {
    fence(k, V(-5, 0.26, side * 2.762), V(5, 0.26, side * 2.762), c)
    fence(k, V(5 * side, 0.26, -2.76), V(5 * side, 0.26, 2.76), c)
    for (let j of [-1, 1]) {
      const foot = V(3.11 * j, 0.28, side * 2.41),
        apex = V(0, 5.637, side * 1.794)
      k.beam(c, foot, apex, 0.336, 0.33, true)
      for (let m = 0; m < 8; m++)
        k.glow(0.84).beam(
          0xffdb84,
          foot.clone().lerp(apex, m / 8),
          foot.clone().lerp(apex, m / 8 + 0.034),
          0.344,
          0.344,
          true,
        )
      k.box(gold, foot.x, 0.525, foot.z, 0.592, 0.512, 0.653)
    }
    k.cyl(c, 0, 5.65, side * 1.835, 0.689, 0.406, 0.689, 16, PI / 2)
    k.cyl(gold, 0, 5.65, side * 2.057, 0.54, 0.132, 0.54, 12, PI / 2)
    k.cyl(red, 0, 5.65, side * 2.149, 0.281, 0.134, 0.281, 8, PI / 2)
  }
  k.cyl(steel, 0, 5.65, 0, 0.214, 3.77, 0.214, 10, PI / 2)
  const pivot = new T.Group(),
    strut = new Kit()
  pivot.position.y = 5.65
  group.add(pivot)
  strut.cyl(gold, 0, -1.877, 0, 0.29, 3.923, 0.197, 12)
  strut.box(c, 0, 0.714, 0, 0.699, 1.618, 0.587)
  strut.box(red, 0, 1.433, 0, 1.017, 0.633, 1.154)
  for (let i = 0; i < 9; i++) strut.cyl(c, 0, -0.355 - i * 0.378, 0, 0.309, 0.162, 0.309)
  pivot.add(strut.mesh())
  const disc = new Kit()
  disc.cyl(c, 0, 0, 0, 1.18, 0.282, 1.421, 24)
  ring(disc, white, 1.397, 0.153, 0.098, 24)
  for (let i = 0; i < 16; i++) {
    const a = (i * PI) / 8,
      p = polar(1.421, a)
    disc.at(p.x, 0, p.z, -a - PI / 2)
    disc.box(gold, 0, 0.026, 0, 0.447, 0.454, 0.352)
    disc.box(red, 0, 0.202, -0.172, 0.422, 0.646, 0.118)
    rider(disc, 0, 0.353, 0.102, i)
    disc.box(dark, 0, 0.395, 0.24, 0.414, 0.054, 0.049)
    disc.blob(white, 0, -0.193, 0.142, 0.173)
  }
  const m = disc.mesh()
  m.position.y = -4.19
  pivot.add(m)
  anims.push((t) => {
    pivot.rotation.z = 1.093 * Math.sin((t * TAU) / 4)
    m.rotation.y = (-t * TAU) / 4
  })
  group.userData.seat = { anchor: m, eye: V(1.707, 0.777, 0), look: V(4, 0.497, -0.153) }
}
export const fairground = { planes, orbit, lookout }
