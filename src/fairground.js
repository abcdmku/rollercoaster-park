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
} from './kit.js'
import { RideKit as Kit } from './rideKit.js'
import { rideInstances } from './rideInstances.js'
import { PI, TAU } from './park.js'
import { deckBays, deckRail, roundGates } from './midway.js'

// Turn a painted profile around the centre. Consecutive panels meet at
// exactly the same edge, without hidden cylinder lids or overlapping trim.
// Each entry gives radius, height and the finish down to the next entry.
export function turned(k, count, profile) {
  const at = (i, r, y) => polar(r, (TAU * (i % count)) / count, y)
  for (let j = 1; j < profile.length; j++) {
    const [r, y, finish] = profile[j - 1]
    const [s, h] = profile[j]
    for (let i = 0; i < count; i++) {
      const color = typeof finish === 'function' ? finish(i) : finish
      if (!r) k.face(color, V(0, y, 0), at(i + 1, s, h), at(i, s, h))
      else if (!s) k.face(color, at(i, r, y), at(i + 1, r, y), V(0, h, 0))
      else k.face(color, at(i, r, y), at(i + 1, r, y), at(i + 1, s, h), at(i, s, h))
    }
  }
}

// A fluted striped tent for the gallopers and a pagoda with overlapping
// green and cream gores for the chair swings. The valance hangs in folds
// below the actual roof edge, with a contrasting hem and a light per fold.
export function carnivalRoof(k, c, swing) {
  const n = swing ? 16 : 20
  const r = swing ? 2.47 : 3.18
  const eave = swing ? 3.91 : 2.806
  const height = swing ? 1.05 : 1.341
  const underside = swing ? 0x174060 : 0x74203b
  const trim = swing ? 0xffbf50 : 0xfca834
  const darkPaint = shade(c, 0.57)
  const edge = (i, radius, y) => polar(radius, (i * TAU) / n, y)
  for (let i = 0; i < n; i++) {
    const color = i % 2 ? (swing ? 0x76dfc3 : 0xffe7b5) : c
    const waist = (v) => edge(v, r * 0.52, eave + height * (swing ? 0.286 : 0.39))
    const top = (v) => edge(v, r * 0.155, eave + height * 0.92)
    const rim = (v) => edge(v, r, eave)
    const point = edge(i + 0.5, r * 0.75, eave + (swing ? 0.106 : 0.215))
    const left = waist(i),
      right = waist(i + 1),
      a = rim(i),
      b = rim(i + 1)
    // Silhouette and stripe breaks are all cut into the canvas itself.
    k.face(shade(color, 0.89), top(i), top(i + 1), right, left)
    k.face(swing ? 0xfff1c3 : color, left, right, point)
    k.face(color, left, point, a)
    k.face(shade(color, 0.87), point, right, b)
    k.face(swing ? darkPaint : color, a, point, b)
    k.beam(trim, top(i), left, 0.047)
    k.beam(trim, left, a, 0.046)
    const hem = (t, dy) => {
      const drop = [0.077, 0.186, 0.232, 0.186, 0.077][t]
      return edge(i + t / 4, r - 0.035, eave - drop + dy)
    }
    for (let j = 0; j < 4; j++) {
      const first = a.clone().lerp(b, j / 4)
      const second = a.clone().lerp(b, (j + 1) / 4)
      k.face(j < 2 ? color : shade(color, 0.77), first, second, hem(j + 1, 0), hem(j, 0))
      k.face(trim, hem(j, 0), hem(j + 1, 0), hem(j + 1, -0.048), hem(j, -0.048))
    }
    const lamp = hem(2, -0.03)
    k.glow().blob(i % 2 ? 0xffcc57 : 0xffefd4, lamp.x, lamp.y, lamp.z, 0.148)
    k.glow().blob(0xffc746, a.x, a.y, a.z, 0.145)
    // Brass buttons set on the ribs. Keep the tiny ones for close views.
    for (let j = 1; j <= 3; j++) {
      const v = left.clone().lerp(a, j / 4)
      k.closeUp = j !== 2
      k.glow(0.86).blob(0xffe7a0, v.x, v.y + 0.021, v.z, 0.105)
    }
    k.closeUp = false
  }
  turned(k, n, [
    [0, eave + height, trim],
    [r * 0.155, eave + height * 0.92, underside],
    [0, eave + height * 0.9],
  ])
}

function rider(k, x, y, z, i) {
  k.box(palette[(i + 2) % 6], x, y, z, 0.24, 0.276, 0.207)
  k.blob(0xffba79, x, y + 0.235, z, 0.238)
  k.blob(i % 2 ? 0x66392a : 0x362136, x, y + 0.315, z, 0.244, 0.14, 0.231)
}
function base(k, r, b) {
  const c = b.color
  const gap = roundGates(k, b, r, 0.311)
  turned(k, 24, [
    [0, 0.311, (i) => (i % 2 ? 0xf0bd7c : 0xe3a665)],
    [r - 0.41, 0.311, c],
    [r - 0.163, 0.311, gold],
    [r - 0.098, 0.288, white],
    [r, 0.216, steel],
    [r, 0],
  ])
  for (let j = 0; j < 24; j++) {
    let a = (j * TAU) / 24,
      v = polar(r - 0.06, a)
    if (!gap(a, 0)) {
      k.cyl(c, v.x, 0.494, v.z, 0.047, 0.48)
      k.glow().blob(j % 2 ? red : gold, v.x, 0.746, v.z, 0.14)
    }
    if (!gap(a + PI / 24, TAU / 24))
      k.beam(c, polar(r - 0.06, a, 0.64), polar(r - 0.06, a + TAU / 24, 0.64), 0.055)
  }
}
function planes(b, k, group, anims) {
  let c = b.color
  base(k, 3.43, b)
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
  base(k, 2.36, b)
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
  // The observation lounge wraps around the mast. A recessed waist and
  // angled blue window band catch the light above a warm lower sill.
  const panes = [0x246a91, 0x2c8caf, 0x409cbe, 0x247aa1]
  turned(cabin, 24, [
    [0.625, 0.884, white],
    [0.986, 0.829, (i) => (i % 2 ? white : 0xfad09b)],
    [1.952, 0.477, gold],
    [2.043, 0.411, c],
    [2.008, 0.302, 0x133755],
    [1.873, 0.267, 0x87d9de],
    [1.85, 0.139, (i) => panes[i % 4]],
    [1.789, -0.229, 0x143552],
    [1.79, -0.285, white],
    [1.949, -0.317, gold],
    [1.932, -0.401, c],
    [1.041, -0.825, 0x234157],
    [0.625, -0.815, steel],
    [0.625, 0.884],
  ])
  for (let i = 0; i < 24; i++) {
    const a = (i * TAU) / 24
    cabin.beam(white, polar(1.792, a, -0.298), polar(1.879, a, 0.311), 0.069)
    const lamp = polar(2.008, a)
    cabin.glow().blob(i % 2 ? gold : red, lamp.x, 0.371, lamp.z, 0.135)
    if (i % 3 === 0) {
      const angle = a + PI / 24
      const reflection = polar(1.839, angle)
      cabin
        .glow(0.42)
        .box(0xffde99, reflection.x, -0.058, reflection.z, 0.043, 0.32, 0.138, -angle, 0, -0.158)
    }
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
  const bays = deckBays(k, b, 5, 2.76, 0.268)
  for (let side of [-1, 1]) {
    deckRail(k, bays, V(-5, 0.26, side * 2.762), V(5, 0.26, side * 2.762), c)
    deckRail(k, bays, V(5 * side, 0.26, -2.76), V(5 * side, 0.26, 2.76), c)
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
    const badge = (j, radius, depth) =>
      V(Math.sin((j * PI) / 5) * radius, 5.65 + Math.cos((j * PI) / 5) * radius, side * depth)
    for (let i = 0; i < 10; i++) {
      const tip = i % 2 === 0
      k.face(
        tip ? 0xffec88 : 0xf8911c,
        badge(i, tip ? 0.438 : 0.178, 2.238),
        badge(i + 1, tip ? 0.178 : 0.438, 2.238),
        badge(0, 0, 2.343),
      )
    }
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
