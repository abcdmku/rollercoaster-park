import { T, V, teal, white, dark, gold, steel, red, shade, fence, pennant } from './kit.js'
import { RideKit as Kit } from './rideKit.js'
import { tree } from './world.js'
import { PI, TAU, key, rng } from './park.js'
import { familyOf } from './families.js'
import { carCount, registerTrack } from './operations.js'
import { railBed, steelRails, trainShed, vehicle, spray } from './railArt.js'
import { platform, brakePost } from './site.js'
import { gateBays, deckRail, steps } from './midway.js'
import { count as trainCount, markers, clearAhead, pitch, headOffset } from './blocks.js'
import { steelSupports } from './supports.js'
import { rideInstances } from './rideInstances.js'
import { steam } from './effects.js'
import { tunnel, stationHall } from './underground.js'
const hill = [
  [-5.8, 0.58, 3.8],
  [-6.82, 1.18, 2.36],
  [-6.65, 2.6, 0.48],
  [-5.7, 4.87, -2.6],
  [-4.13, 5.98, -4.11],
  [-2.75, 6.18, -4.21],
  [-1.29, 5.51, -4.21],
  [1.45, 1.49, -4.19],
  [2.87, 0.63, -4.16],
  [4.31, 0.82, -4.01],
  [6.13, 2.15, -3.16],
  [6.65, 2.5, -1.83],
  [6.23, 2.1, -0.52],
  [4.25, 0.83, 0.61],
  [2.34, 0.59, 0.83],
]
for (let j = 0; j <= 16; j++) {
  let a = (TAU * j) / 16
  hill.push([0.87 - 2.04 * Math.sin(a) - j * 0.028, 0.59 + 2.26 * (1 - Math.cos(a)), 0.97 + 0.116 * j])
}
hill.push([-1.22, 0.61, 3.28], [-2.56, 0.58, 3.8], [-4.24, 0.58, 3.81])
const junior = [
  [-2.8, 0.55, 2.36],
  [-3.7, 1, 1.3],
  [-3.4, 2.3, -1.68],
  [-2, 2.55, -2.5],
  [0.1, 0.97, -2.56],
  [1.79, 0.5, -2.58],
  [3.7, 1.37, -1.26],
  [3.66, 1.42, 0.56],
  [2.5, 0.69, 2.27],
  [0.6, 0.55, 2.37],
]
export function curveFor(b) {
  let points = b.points || (b.type === 'rocket' ? hill : junior)
  let curve = new T.CatmullRomCurve3(
    points.map((p) => V(...p)),
    true,
  )
  curve.arcLengthDivisions = b.blueprint ? Math.max(950, points.length * 3) : 950
  return curve
}
export function trackPlan(points) {
  let curve = curveFor({ points }),
    foot = new Map(),
    samples = [],
    length = curve.getLength(),
    n = Math.ceil(length * 5)
  for (let i = 0; i < n; i++) {
    let v = curve.getPointAt(i / n)
    if (v.y < 0.38) throw Error('Track runs into the ground')
    if (Math.abs(curve.getTangentAt(i / n).y) > 0.84) throw Error('Slope too steep')
    for (let j = 0; j < samples.length; j++) {
      if (Math.min(i - j, n - (i - j)) > 9 && v.distanceTo(samples[j]) < 0.93)
        throw Error('Track crosses at the same height')
    }
    samples.push(v)
    let x = Math.round(v.x),
      z = Math.round(v.z)
    foot.set(key(x, z), [x, z])
  }
  let [x, , z] = points[0]
  return {
    x,
    z,
    options: {
      points: points.map(([a, h, b]) => [a - x, h, b - z]),
      foot: [...foot.values()],
      spent: 1200 + Math.ceil(length * 62),
    },
  }
}
export function coaster(b, k, group, animations, trains) {
  const main = b.type === 'rocket',
    custom = b.type === 'custom'
  let curve = curveFor(b),
    length = curve.getLength(),
    count = Math.ceil(length / 0.235),
    c = b.color,
    deep = shade(c, 0.44)
  // Parallel transport through the inversion keeps the outer rails on the same side.
  let frames = [],
    last = V(0, 0, 1)
  for (let i = 0; i <= count; i++) {
    let u = i / count,
      p = curve.getPointAt(u),
      t = curve.getTangentAt(u),
      right = V(-t.z, 0, t.x).normalize()
    const pointIndex = main ? curve.getUtoTmapping(u) * hill.length : -1
    const loop = pointIndex >= 15 && pointIndex <= 31
    if (loop) right = V(0, 0, -1)
    if (b.blueprint) {
      const sample = b.points[Math.round(curve.getUtoTmapping(u) * b.points.length) % b.points.length]
      if (sample[4] === 'loop') {
        // The track's lateral offset lets an inversion pass over its approach.
        // Hold the loop axis steady as the train crosses vertical.
        const angle = sample[5] % 2
        right = angle ? V(1, 0, 0) : V(0, 0, 1)
      }
    }
    if (right.dot(last) < 0) right.negate()
    right.addScaledVector(t, -t.dot(right)).normalize()
    let up = right.clone().cross(t).normalize()
    last = right
    frames.push({ p, t, right, up, id: loop ? 'loop' : undefined })
  }
  // Orient the first upright segment upward, including circuits drawn clockwise.
  if (frames[0].up.y < 0)
    for (let f of frames) {
      f.up.negate()
      f.right.negate()
    }
  if (b.blueprint) {
    for (let i = 0; i <= count; i++) {
      const f = frames[i],
        p = b.points[Math.round(curve.getUtoTmapping(i / count) * b.points.length) % b.points.length]
      f.id = p[4]
      f.right.applyAxisAngle(f.t, -p[3])
      f.up.applyAxisAngle(f.t, -p[3])
    }
  }
  const family = familyOf(b)
  const bays = custom ? [] : gateBays(b)
  // Lamp housings follow the track frame, including the bank through each bend.
  const radius = family === 'custom' ? 0.281 : family === 'flume' ? 0.46 : 0.368
  for (let i = 0; i < count; i += 3) {
    const { p, right, up, id } = frames[i]
    if (id === 'station' || p.y < 0.16) continue
    for (let j of [-1, 1]) {
      const q = p
        .clone()
        .addScaledVector(right, radius * j)
        .addScaledVector(up, family === 'flume' ? 0.14 : -0.03)
      k.glow(0.95).box(i % 2 ? 0xffc44a : 0xffecca, q.x, q.y, q.z, 0.086, 0.082, 0.086)
    }
  }
  if (family === 'custom') {
    steelRails(k, frames, c, main ? 45 : custom ? 0 : 22)
    steelSupports(k, frames)
  } else railBed(k, frames, family, c)
  if (main) {
    gardens(k, bays)
    // Alternating steps beside the chain lift.
    for (let i = 0; i < 45; i++) {
      let { p, right } = frames[i],
        a = p.clone().addScaledVector(right, -0.43)
      k.box(0xb6af98, a.x, a.y - 0.078, a.z, 0.27, 0.047, 0.285)
      if (i % 4 === 0) {
        let m = a.clone().addScaledVector(right, -0.11)
        k.beam(steel, m, m.clone().add(V(0, 0.36, 0)), 0.043)
        let f = frames[i + 4],
          n = f.p.clone().addScaledVector(f.right, -0.54)
        k.beam(steel, m.clone().add(V(0, 0.36, 0)), n.clone().add(V(0, 0.36, 0)), 0.037)
      }
    }
  }
  if (!custom) {
    let x = main ? -4.1 : -1.3,
      z = main ? 3.8 : 2.37
    k.box(0x775743, x, 0.187, z, 3.32, 0.374, 1.43)
    k.box(0xb28c67, x, 0.413, z, 3.35, 0.094, 1.47)
    trainShed(k, c, x, z, 3.61, 0.765)
    for (let m of [-1, 1]) {
      const column = z + m * 0.585
      k.box(gold, x, 0.463, z + m * 0.393, 3.29, 0.021, 0.062)
      // Centre the front columns between the four available boarding bays.
      const columns =
        m < 0 ? [x - 1.42, x, x + 1.42] : main ? [-5.5, -4.5, -3.5, -2.5] : [-2.5, -1.5, -0.5, 0.38]
      for (const post of columns) {
        k.box(white, post, 1.088, column, 0.098, 1.28, 0.091)
        k.box(deep, post, 0.65, column, 0.139, 0.39, 0.14)
        k.closeUp = true
        k.box(gold, post, 0.831, column, 0.156, 0.047, 0.156)
        k.box(gold, post, 1.506, column, 0.138, 0.071, 0.139)
        for (const sign of [-1, 1]) {
          k.beam(white, V(post, 1.296, column), V(post + sign * 0.319, 1.65, column), 0.069)
        }
        k.closeUp = false
      }
      k.box(white, x, 1.663, column, 3.53, 0.094, 0.105)
      pennant(k, x + 1.54 * m, 2.077, z, gold)
    }
    const apron = main ? -4.5 : -1.5
    k.box(0x987052, apron, 0.221, z + 0.787, 3.82, 0.442, 0.189)
    deckRail(k, bays, V(apron - 1.87, 0.446, z + 0.804), V(apron + 1.87, 0.446, z + 0.804), white)
    for (const bay of bays) steps(k, bay, bay.x, z + 0.86, 0.442, 0.615)
  } else {
    if (b.blueprint) {
      platform(k, b.blueprint, c, 0, 0, -(b.blueprint.depth || 0), b.ports)
      for (const st of b.stops || []) platform(k, st, c, st.x - b.x, st.z - b.z, st.h)
      stationHall(group, b)
      tunnel(group, frames)
      for (const m of group.children) if (m.userData.cover) m.userData.staticShadow = true
    } else k.cyl(steel, 0, b.points[0][1] / 2 - 0.14, 0, 0.46, b.points[0][1] - 0.19)
    if (!b.blueprint) pennant(k, 0.35, b.points[0][1], 0.35, c)
  }
  const offset = headOffset(b) / length
  if (b.blueprint || trainCount(b) > 1)
    for (const [index, line] of markers(b).entries()) {
      if (!line.brake) continue
      const u = (line.u + offset) % 1
      const p = curve.getPointAt(u),
        t = curve.getTangentAt(u)
      const angle = -Math.atan2(t.z, t.x)
      brakePost(k, p.x, p.y, p.z, angle)
      const lenses = [0xf53720, 0x55ff82].map((color, i) => {
        const light = new Kit()
        light.at(p.x, p.y, p.z, angle)
        light.glow().box(color, 0, 1.04 - i * 0.21, 0.61, 0.236, 0.144, 0.158)
        const mesh = light.mesh()
        mesh.castShadow = false
        group.add(mesh)
        return mesh
      })
      animations.push(() => {
        const proceed = (b.testing || (b.open && b.access && !b.broken)) && clearAhead(b, index)
        lenses[0].visible = !proceed
        lenses[1].visible = !!proceed
      })
    }
  const profile = registerTrack(b, frames, length)
  group.userData.seats = []
  // The bank and tangent of each rail sample are fixed over the ride's lifetime.
  const basis = new T.Matrix4()
  const rotations = frames.map(({ t, up, right }) =>
    new T.Quaternion().setFromRotationMatrix(basis.makeBasis(t, up, right)),
  )
  const spacing = pitch(b) / length
  const batches = [],
    passengers = [[], [], [], []],
    heads = []
  let moved = true
  for (let number = 0; number < trainCount(b); number++) {
    const paint =
      b.carColor || [undefined, '#2764be', '#ffc022', '#ad3982', '#138459', '#df6034'][number]
    const train = Array.from({ length: carCount(b) }, (_, j) => {
      const row = new T.Object3D()
      row.matrixAutoUpdate = false
      group.add(row)
      if (family === 'flume' || family === 'railway') {
        if (!j) row.add(vehicle(family, 0, paint).mesh())
      } else {
        passengers[j % 4].push(row)
        if (!j) heads.push(row)
      }
      return row
    })
    if (family === 'railway') {
      batches.push(rideInstances(group, vehicle(family, 1, paint), train.slice(1)))
    } else if (family !== 'flume') {
      const body = paint || (main ? 0xffb600 : family === 'timber' ? 0x067698 : 0xff6439)
      batches.push(rideInstances(group, coasterCar(body, deep), train))
    }
    let runner = { b, number, train, curve, group, frames, u: b.progress ?? 0, length, profile }
    const seat = {
      anchor: train[0],
      rows: train,
      eye:
        family === 'railway'
          ? V(0.18, 1.06, 0.04)
          : family === 'flume'
            ? V(0.37, 0.8, 0)
            : V(0.072, 0.723, 0),
      look: V(3, 0.7, 0),
    }
    group.userData.seats.push(seat)
    if (!number) group.userData.seat = seat
    trains.push(runner)
    let lastProgress
    animations.push(() => {
      const state = number ? b.extraTrains[number - 1] : b
      const progress = state.progress || 0
      if (progress === lastProgress) return
      moved = true
      lastProgress = progress
      runner.u = (progress + offset) % 1
      for (let j = 0; j < train.length; j++) {
        const row = train[j],
          u = (runner.u - j * spacing + 1) % 1,
          i = Math.floor(u * count)
        curve.getPointAt(u, row.position)
        row.quaternion.slerpQuaternions(rotations[i], rotations[i + 1], u * count - i)
        row.updateMatrix()
      }
    })
    if (family === 'railway' && b.id > 0) steam(group, runner, animations)
    if (family === 'flume') spray(group, train[0], runner, animations)
  }
  if (heads.length) {
    const lights = new Kit()
    for (const side of [-1, 1]) {
      lights.cyl(steel, 0.282, 0.392, side * 0.179, 0.058, 0.028, 0.054, 8, 0, PI / 2)
      lights.glow().blob(0xffffbc, 0.298, 0.392, side * 0.179, 0.083)
    }
    batches.push(rideInstances(group, lights, heads))
    for (const [j, rows] of passengers.entries()) {
      if (rows.length) batches.push(rideInstances(group, coasterRiders(j), rows, { passengers: true }))
    }
  }
  if (batches.length)
    animations.push(() => {
      for (const update of batches) update(moved)
      moved = false
    })
}

function passengerHead(k, skin, hair, z) {
  // A flat central facet holds both eyes, even when the train banks.
  const band = (y, center, radius) =>
    Array.from({ length: 6 }, (_, i) => {
      const a = ((i - 0.5) * PI) / 3
      return V(center + Math.cos(a) * radius, y, z + Math.sin(a) * radius)
    })
  const chin = band(0.583, 0.018, 0.079)
  const face = band(0.605, 0.019, 0.103)
  const brow = band(0.689, 0.019, 0.103)
  const fringe = band(0.703, 0.007, 0.12)
  const crown = band(0.749, -0.005, 0.097)
  for (let i = 0; i < 6; i++) {
    const next = (i + 1) % 6
    const side = (c, lower, upper) => k.face(c, lower[i], upper[i], upper[next], lower[next])
    k.face(skin, chin[i], chin[next], V(0, 0.527, z))
    side(skin, chin, face)
    side(i === 2 || i === 3 || i === 4 ? hair : skin, face, brow)
    side(hair, brow, fringe)
    side(hair, fringe, crown)
    k.face(shade(hair, 1.24), crown[next], crown[i], V(0, 0.778, z))
  }
  const dot = (c, dz, y, w, h) => {
    const p = (dx, dy) => V(0.111, y + dy, z + dz + dx)
    k.face(c, p(-w, -h), p(-w, h), p(w, h), p(w, -h))
  }
  for (const s of [-1, 1]) dot(0x281e31, 0.034 * s, 0.655, 0.008, 0.013)
  dot(0x7a3b2c, 0, 0.62, 0.017, 0.005)
  // The same silhouette and hairline can be read from twelve triangles at map scale.
  for (let i = 0; i < 6; i++) {
    const next = (i + 1) % 6
    k.far.face(skin, brow[i], brow[next], V(0, 0.518, z))
    k.far.face(hair, brow[next], brow[i], V(0, 0.798, z))
  }
}

function coasterRiders(j) {
  const riders = new Kit()
  for (const v of [-1, 1]) {
    const outfit = (j + v + 1) % 4
    const top = [teal, red, 0x2674d1, white][outfit]
    const skin = [0xffb574, 0xb96a43, 0xf8c690, 0xdf935e][outfit]
    const hair = [0x512929, 0x281e31, 0xb66427, 0x4a3025][outfit]
    const z = v * 0.117
    riders.box(top, -0.016, 0.472, z, 0.164, 0.214, 0.163)
    riders.closeUp = true
    passengerHead(riders, skin, hair, z)
    for (const s of [-1, 1]) {
      const hand = V(0.252, 0.609, z + s * 0.045)
      const elbow = V(0.109, 0.511, z + s * 0.075)
      riders.beam(top, V(-0.016, 0.538, z + s * 0.078), elbow, 0.072)
      riders.beam(skin, elbow, hand, 0.052)
      riders.box(skin, hand.x, hand.y, hand.z, 0.062, 0.055, 0.053)
    }
    riders.closeUp = false
  }
  return riders
}

function coasterCar(body, deep) {
  const car = new Kit()
  const base = shade(body, 0.49),
    rim = shade(body, 1.42)
  car.box(dark, 0, 0.142, 0, 0.523, 0.144, 0.492)
  car.box(base, 0, 0.254, 0, 0.548, 0.139, 0.454)
  for (const v of [-1, 1]) {
    // Folded enamel side panels flare above the running wheels. The racing
    // stripe is part of the panel itself, so it cannot fight with its depth.
    const p = (x, y, z) => V(x, y, z * v)
    const back = (y, z) => p(-0.268, y, z)
    const nose = (y, z) => p(0.275, y, z)
    car.face(base, back(0.179, 0.221), nose(0.179, 0.221), nose(0.244, 0.281), back(0.244, 0.281))
    car.face(body, back(0.244, 0.281), nose(0.244, 0.281), nose(0.31, 0.291), back(0.283, 0.291))
    car.face(deep, back(0.283, 0.291), nose(0.31, 0.291), nose(0.35, 0.291), back(0.353, 0.291))
    car.face(body, back(0.353, 0.291), nose(0.35, 0.291), nose(0.414, 0.291), back(0.472, 0.291))
    car.face(rim, back(0.472, 0.291), nose(0.414, 0.291), nose(0.446, 0.252), back(0.504, 0.252))
    car.face(body, back(0.504, 0.252), nose(0.446, 0.252), nose(0.31, 0.211), back(0.31, 0.211))
    car.face(base, back(0.244, 0.281), back(0.472, 0.291), back(0.504, 0.252), back(0.246, 0.206))
    car.face(body, nose(0.244, 0.281), nose(0.414, 0.291), nose(0.446, 0.252), nose(0.246, 0.206))
    car.box(0x343348, -0.18, 0.416, v * 0.119, 0.127, 0.363, 0.22)
    car.closeUp = true
    car.box(0x535577, -0.152, 0.567, v * 0.119, 0.085, 0.109, 0.194)
    for (const x of [-0.178, 0.178]) {
      car.cyl(dark, x, 0.134, 0.227 * v, 0.073, 0.071, 0.073, 6, PI / 2)
      car.cyl(steel, x, 0.134, 0.264 * v, 0.04, 0.014, 0.04, 6, PI / 2)
    }
    car.closeUp = false
  }
  car.box(body, 0.232, 0.361, 0, 0.102, 0.258, 0.539)
  car.box(base, -0.256, 0.348, 0, 0.052, 0.231, 0.545)
  // A continuous crash pad with separate grips for the two seats.
  car.box(body, 0.258, 0.516, 0, 0.067, 0.093, 0.512)
  car.box(gold, 0.253, 0.563, 0, 0.075, 0.019, 0.507)
  car.closeUp = true
  car.box(deep, 0.283, 0.27, 0, 0.024, 0.053, 0.498)
  car.box(0x343348, 0.216, 0.508, 0, 0.037, 0.095, 0.473)
  for (const side of [-1, 1]) {
    const at = (z, y) => V(0.265, y, side * z)
    car.face(
      white,
      V(0.286, 0.317, 0),
      V(0.286, 0.412, side * 0.116),
      V(0.286, 0.449, side * 0.116),
      V(0.286, 0.385, 0),
    )
    for (const z of [0.04, 0.211]) {
      car.beam(steel, at(z, 0.555), at(z, 0.617), 0.018)
      car.box(0xbfcbd2, 0.265, 0.617, side * z, 0.031, 0.031, 0.024)
    }
    car.beam(dark, at(0.043, 0.617), at(0.208, 0.617), 0.026, 0.026, true)
    for (const z of [0.054, 0.194]) car.box(gold, 0.265, 0.617, side * (z + 0.004), 0.029, 0.029, 0.008)
  }
  car.closeUp = false
  return car
}

// Plant the inside of the circuit while keeping the inversion and station clear.
function gardens(k, bays) {
  let r = rng(154)
  function shrub(x, z, size) {
    for (let j = 0; j < 6; j++) {
      let a = (j * TAU) / 6
      k.blob(
        [0x277737, 0x498b1e, 0x5aad26][j % 3],
        x + Math.cos(a) * size * 0.26,
        size * (0.24 + j * 0.023),
        z + Math.sin(a) * size * 0.26,
        size * 0.64,
        size * 0.68,
        size * 0.64,
      )
    }
    for (let j = 0; j < 6; j++)
      k.blob(
        j % 3 ? 0xffde26 : white,
        x + r() * size - size * 0.5,
        size * (0.56 + r() * 0.11),
        z + r() * size - size * 0.5,
        0.103,
      )
  }
  function fir(x, z, h) {
    // These trees line the path at the entrance. Keep the detailed boughs
    // for walkers and bake simpler silhouettes into the map batch.
    const seed = Math.round(h * 113)
    k.at(x, 0, z, seed, h / 2.72)
    k.closeUp = true
    tree(k, 'pine', seed)
    k.closeUp = false
    if (k.far) tree(k.far, 'pine', seed, false, 'normal')
    k.at()
  }
  for (let [x, z, h] of [
    [-4.7, -1.77, 2.64],
    [-3.41, -1.34, 2.11],
    [-4.15, -0.64, 1.54],
    [-1.944, -2.44, 2.42],
    [-5.5, 0.45, 1.76],
    [2.94, -1.64, 1.741],
    [4.28, -1.8, 2.323],
    [4.293, -0.75, 1.419],
    [6.015, 2.54, 2.57],
    [4.847, 3.747, 1.93],
    [6.57, 4.29, 2.231],
  ])
    fir(x, z, h)
  for (let [x, z] of [
    [-4, 1],
    [-4.6, 1.3],
    [-3.7, -0.04],
    [-2.6, 1.75],
    [-2.37, -1.44],
    [0.346, -1.839],
    [1.51, -0.919],
    [3.842, -0.3],
    [4.6, -2.81],
    [5.2, 3.31],
    [3.273, 3.68],
    [4.242, 2.46],
    [5.5, 4.43],
    [2.684, 4.43],
    [-6.88, 4.44],
  ])
    shrub(x, z, 0.68 + r() * 0.5)
  for (let i = 0; i < 37; i++) {
    let x = r() * 11 - 5.5,
      z = r() * 7 - 3.46
    for (let j = 0; j < 4; j++)
      k.blob(j % 2 ? white : gold, x + r() * 0.38, 0.068, z + r() * 0.39, 0.082, 0.12, 0.082)
  }
  for (let i = 0; i < 9; i++) k.blob(0x989985, 3.35 + r() * 1.918, 0.126, 3 + r(), 0.579, 0.57, 0.562)
  deckRail(k, bays, V(-6.54, 0, 5.367), V(7.32, 0, 5.367), white, 0.447)
  fence(k, V(7.32, 0, 5.367), V(7.32, 0, -5.36), white, 0.447, 18)
  fence(k, V(-7.32, 0, -5.36), V(7.32, 0, -5.36), white, 0.447, 23)
  for (let [x, z] of [
    [-6.54, 5.36],
    [7.32, 5.36],
    [7.32, -5.36],
    [7.32, 0.25],
  ])
    pennant(k, x, 0, z, red, 1.42)
  let start = V(-6.51, 1.8, 5.09),
    end = V(1.232, 1.8, 5.09)
  for (let p of [start, end]) k.cyl(0x80391c, p.x, 0.9, p.z, 0.053, 1.8)
  for (let i = 0; i < 13; i++) {
    let pos = (j) => {
      let p = start.clone().lerp(end, j / 13)
      p.y -= Math.sin((PI * j) / 13) * 0.57
      return p
    }
    k.beam(0x643b2e, pos(i), pos(i + 1), 0.024)
    k.face(
      i % 3 === 0 ? gold : i % 3 === 1 ? red : 0x1c99f5,
      pos(i + 0.13),
      pos(i + 0.83),
      pos(i + 0.48).add(V(0.025, -0.394, 0.034)),
    )
  }
}
