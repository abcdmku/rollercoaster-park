import { T, V, Kit, teal, white, dark, gold, steel, red, shade, fence, polar, pennant } from './kit.js'
import { PI, TAU, key, rng } from './park.js'
import { familyOf } from './families.js'
import { carCount, registerTrack } from './operations.js'
import { railBed, vehicle, spray } from './railArt.js'
import { platform, brakePost } from './site.js'
import { count as trainCount, markers, clearAhead, pitch, headOffset } from './blocks.js'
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
    if (main && u > 14 / hill.length && Math.abs(p.x - 0.65) < 2.34 && p.z > 0.83 && p.z < 2.94)
      right = V(0, 0, -1)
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
    frames.push({ p, t, right, up })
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
  let previous
  if (family !== 'custom') railBed(k, frames, family, c)
  else
    for (let i = 0; i < count; i++) {
      let { p, right, up } = frames[i],
        next = frames[i + 1]
      function point(f, x, y) {
        return f.p.clone().addScaledVector(f.right, x).addScaledVector(f.up, y)
      }
      for (let j of [-0.223, 0.223])
        k.beam(c, point(frames[i], j, 0.02), point(next, j, 0.02), 0.087, 0.087, true)
      k.beam(deep, point(frames[i], 0, -0.148), point(next, 0, -0.148), 0.142, 0.142, true)
      k.beam(c, point(frames[i], -0.276, 0), point(frames[i], 0.276, 0), 0.071, 0.078)
      k.beam(c, point(frames[i], 0, -0.131), p, 0.065)
      if (['chain', 'boost', 'brake'].includes(frames[i].id)) {
        const col = { chain: gold, boost: teal, brake: dark }[frames[i].id]
        k.beam(col, p, next.p, 0.139, 0.113)
        k.beam(white, point(frames[i], -0.089, 0.066), point(frames[i], 0.089, 0.066), 0.042)
      }
      if (
        p.y > 0.3 &&
        i % 6 === 0 &&
        frames[i].id !== 'station' &&
        frames[i].id !== 'loop' &&
        up.y > 0.18 &&
        (!main || p.z < 0.83 || p.z > 3.02 || Math.abs(p.x - 0.72) > 2.4)
      ) {
        let top = p.clone().addScaledVector(up, -0.18),
          wide = p.y > 2.6
        let feet = []
        for (let j of wide ? [-1, 1] : [0]) {
          let foot = top.clone().addScaledVector(right, j * (0.28 + p.y * 0.056))
          foot.y = 0.065
          feet.push(foot)
          k.box(0x918e82, foot.x, 0.1, foot.z, 0.328, 0.17, 0.328)
          k.beam(white, foot, top, 0.147, 0.147, true)
          k.cyl(dark, foot.x, 0.182, foot.z, 0.14, 0.035, 0.14, 8)
          k.cyl(steel, foot.x, 0.21, foot.z, 0.106, 0.14)
          if (wide && previous && previous.top.distanceTo(top) < 2.5) {
            k.beam(
              0xdfe7e4,
              previous.feet[j === 1 ? 1 : 0].clone().lerp(previous.top, 0.22),
              top.clone().lerp(foot, 0.14),
              0.078,
            )
            k.beam(
              white,
              foot.clone().lerp(top, 0.23),
              previous.top.clone().lerp(previous.feet[j === 1 ? 1 : 0], 0.15),
              0.065,
            )
          }
        }
        previous = wide ? { top, feet } : null
      }
    }
  if (main) {
    gardens(k)
    for (let x of [-1.28, 2.61]) {
      let z = x > 0 ? 2.44 : 1.35
      for (let side of [-1, 1])
        k.beam(white, V(x + side * 0.85, 0.05, z + side * 0.4), V(x, 2.63, z), 0.138, 0.138, true)
    }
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
    k.box(0xb28c67, x, 0.23, z, 3.35, 0.46, 1.47)
    for (let m of [-1, 1]) {
      for (let n of [-1, 0, 1]) k.box(white, x + 1.42 * n, 1.088, z + m * 0.585, 0.098, 1.28, 0.091)
      k.box(c, x, 1.813, z + m * 0.365, 3.61, 0.124, 0.959, 0, m * 0.425)
      for (let i = -7; i <= 7; i++) {
        k.box(shade(c, 0.63), x + i * 0.234, 1.879, z + m * 0.365, 0.029, 0.036, 0.96, 0, m * 0.425)
        k.glow().blob(i % 2 ? 0xffd259 : 0xffe1a6, x + i * 0.234, 1.592, z + m * 0.752, 0.099)
      }
      k.box(white, x, 1.657, z + m * 0.736, 3.59, 0.114, 0.082)
      pennant(k, x + 1.54 * m, 1.95, z, gold)
    }
    k.box(deep, x, 2, z, 3.68, 0.13, 0.145)
    fence(k, V(x - 1.57, 0.46, z + 0.69), V(x + 1.57, 0.46, z + 0.69), white)
  } else {
    if (b.blueprint) {
      platform(k, b.blueprint, c, 0, 0, -(b.blueprint.depth || 0))
      for (const st of b.stops || []) platform(k, st, c, st.x - b.x, st.z - b.z, st.h)
      stationHall(group, b)
      tunnel(group, frames)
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
  for (let number = 0; number < trainCount(b); number++) {
    let train = [],
      cars = carCount(b)
    const paint =
      b.carColor || [undefined, '#2764be', '#ffc022', '#ad3982', '#138459', '#df6034'][number]
    for (let j = 0; j < cars; j++) {
      if (family === 'flume' || family === 'railway') {
        const obj = vehicle(family, j, paint)
        group.add(obj)
        train.push(obj)
        continue
      }
      let car = new Kit(),
        riders = new Kit(),
        body = paint || (main ? 0xffb600 : family === 'timber' ? 0x067698 : 0xff6439)
      car.box(dark, 0, 0.122, 0, 0.57, 0.134, 0.52)
      car.box(body, 0, 0.235, 0, 0.56, 0.192, 0.55)
      for (let v of [-1, 1]) {
        if (!j) car.glow().blob(0xffffbc, 0.29, 0.392, v * 0.179, 0.083)
        car.glow(0.23).box(0xffdc23, 0, 0.374, v * 0.247, 0.595, 0.154, 0.081)
        car.box(deep, 0, 0.312, v * 0.288, 0.56, 0.064, 0.02)
        car.box(0x343348, -0.18, 0.4, v * 0.123, 0.12, 0.365, 0.217)
        riders.box(
          [teal, red, 0x2674d1, white][(j + (v + 1)) % 4],
          0,
          0.472,
          v * 0.115,
          0.181,
          0.214,
          0.194,
        )
        riders.blob(0xffb574, 0.022, 0.65, v * 0.115, 0.199, 0.223, 0.202)
        riders.blob(j % 2 ? 0x522e26 : 0x4d271d, 0.003, 0.709, v * 0.115, 0.21, 0.145, 0.21)
      }
      car.box(body, 0.228, 0.38, 0, 0.113, 0.222, 0.513)
      // A continuous crash pad with separate grips for the two seats.
      car.box(body, 0.258, 0.516, 0, 0.067, 0.093, 0.512)
      car.box(gold, 0.253, 0.563, 0, 0.075, 0.019, 0.507)
      for (const side of [-1, 1]) {
        const at = (z, y) => V(0.265, y, side * z)
        for (const z of [0.04, 0.211]) {
          car.beam(steel, at(z, 0.555), at(z, 0.617), 0.018, 0.018, true)
          car.blob(white, 0.265, 0.617, side * z, 0.023)
        }
        car.beam(dark, at(0.043, 0.617), at(0.208, 0.617), 0.026, 0.026, true)
        for (const z of [0.054, 0.194])
          car.beam(gold, at(z, 0.617), at(z + 0.007, 0.617), 0.028, 0.028, true)
      }
      let obj = car.mesh()
      obj.userData.passengers = riders.mesh()
      obj.add(obj.userData.passengers)
      group.add(obj)
      train.push(obj)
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
            : V(0.106, 0.723, 0),
      look: V(3, 0.7, 0),
    }
    group.userData.seats.push(seat)
    if (!number) group.userData.seat = seat
    trains.push(runner)
    animations.push(() => {
      const state = number ? b.extraTrains[number - 1] : b
      runner.u = ((state.progress || 0) + offset) % 1
      train.forEach((o, j) => {
        let u = (runner.u - (j * pitch(b)) / length + 1) % 1,
          i = Math.floor(u * count)
        let f = frames[i],
          next = frames[i + 1]
        o.position.copy(curve.getPointAt(u))
        o.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(f.t, f.up, f.right))
        o.quaternion.slerp(
          new T.Quaternion().setFromRotationMatrix(
            new T.Matrix4().makeBasis(next.t, next.up, next.right),
          ),
          u * count - i,
        )
      })
    })
    if (family === 'railway' && b.id > 0) steam(group, runner, animations)
    if (family === 'flume') spray(group, train[0], runner, animations)
  }
}

// Plant the inside of the circuit while keeping the inversion and station clear.
function gardens(k) {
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
    k.cyl(0x6d3622, x, h * 0.16, z, 0.074, h * 0.32, 0.053, 6)
    for (let i = 0; i < 4; i++)
      k.cyl(
        [0x14603c, 0x1b713f, 0x21843d, 0x349643][i],
        x,
        h * (0.396 + 0.158 * i),
        z,
        h * (0.286 - i * 0.044),
        h * 0.41,
        0,
        8,
      )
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
    [-6.5, 4.44],
  ])
    shrub(x, z, 0.68 + r() * 0.5)
  for (let i = 0; i < 37; i++) {
    let x = r() * 11 - 5.5,
      z = r() * 7 - 3.46
    for (let j = 0; j < 4; j++)
      k.blob(j % 2 ? white : gold, x + r() * 0.38, 0.068, z + r() * 0.39, 0.082, 0.12, 0.082)
  }
  for (let i = 0; i < 9; i++) k.blob(0x989985, 3.35 + r() * 1.918, 0.126, 3 + r(), 0.579, 0.57, 0.562)
  fence(k, V(-5.78, 0, 5.367), V(7.32, 0, 5.367), white, 0.447, 21)
  fence(k, V(7.32, 0, 5.367), V(7.32, 0, -5.36), white, 0.447, 18)
  fence(k, V(-7.32, 0, -5.36), V(7.32, 0, -5.36), white, 0.447, 23)
  for (let [x, z] of [
    [-5.81, 5.36],
    [7.32, 5.36],
    [7.32, -5.36],
    [7.32, 0.25],
  ])
    pennant(k, x, 0, z, red, 1.42)
  let start = V(-5.68, 1.8, 5.09),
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
