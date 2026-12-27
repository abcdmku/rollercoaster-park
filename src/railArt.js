import { T, V, white, steel, gold, wood, dark, red, palette } from './kit.js'
import { RideKit as Kit } from './rideKit.js'
import { supportClearance } from './supports.js'
import { PI } from './park.js'

// Construct planks and channel walls from the same moving frame as the vehicle.
export function railBed(k, frames, family, c) {
  const water = family === 'flume',
    rail = family === 'railway',
    side = water ? 0.43 : 0.34
  const timber = rail ? 0x775743 : 0xa96539
  const clear = supportClearance(frames, family)
  const brace = (color, a, b, size) => {
    if (clear(a, b, size * 0.72)) k.beam(color, a, b, size)
  }
  let last
  function at(f, x, h) {
    return f.p.clone().addScaledVector(f.right, x).addScaledVector(f.up, h)
  }
  for (let i = 0; i < frames.length - 1; i++) {
    const f = frames[i],
      next = frames[i + 1]
    for (let j of [-1, 1]) {
      if (water) {
        k.face(
          i % 8 === 1 ? 0x54d4eb : 0x2ab8e4,
          at(f, 0, 0.013),
          at(f, side * j, 0.013),
          at(next, side * j, 0.013),
          at(next, 0, 0.013),
        )
        k.face(
          c,
          at(f, j * side, -0.153),
          at(f, j * side, 0.161),
          at(next, j * side, 0.161),
          at(next, j * side, -0.153),
        )
        k.beam(white, at(f, j * side, 0.164), at(next, j * side, 0.164), 0.05)
        if (i % 4 === 1) k.beam(white, at(f, 0.26 * j, 0.023), at(next, 0.28 * j, 0.023), 0.031)
      } else {
        k.beam(rail ? steel : 0xffecc7, at(f, j * 0.225, 0.025), at(next, j * 0.225, 0.025), 0.068)
        k.beam(rail ? wood : c, at(f, j * 0.245, -0.105), at(next, j * 0.245, -0.105), 0.144)
      }
    }
    if (water)
      k.face(
        0x235767,
        at(f, -side, -0.15),
        at(f, side, -0.15),
        at(next, side, -0.15),
        at(next, -side, -0.15),
      )
    else k.beam(timber, at(f, -side, -0.042), at(f, side, -0.042), 0.089, 0.14)
    if (f.id === 'chain' || f.id === 'brake') k.beam(f.id === 'chain' ? gold : dark, f.p, next.p, 0.128)
    if (f.p.y < 0.3 || f.id === 'station' || i % (water ? 6 : 4) !== 0) continue
    const top = f.p.y - 0.14,
      start = at(f, -side, -0.155),
      end = at(f, side, -0.155)
    const posts = [-1, 1].map((j) => at(f, j * (side - 0.048), -0.16))
    if (
      posts.some((a) => {
        const foot = a.clone().setY(0.04)
        return a.y < 0.13 || !clear(foot, a, 0.074, i) || !clear(foot, foot, 0.18, i)
      }) ||
      !clear(start, end, 0.084, i)
    ) {
      last = null
      continue
    }
    k.beam(timber, start, end, 0.117)
    for (const [index, a] of posts.entries()) {
      const foot = a.clone().setY(0.04)
      k.box(0x9f957e, foot.x, 0.063, foot.z, 0.244, 0.137, 0.244)
      k.beam(timber, foot, a, 0.102)
      if (!water && last && last.index === i - 4) {
        const prev = last.posts[index],
          low = prev.clone()
        low.y = 0.06
        const n = Math.max(1, Math.ceil(top / 1.25))
        for (let q = 0; q < n; q++) {
          const pick = (x, y, offset) => x.clone().lerp(y, (q + offset) / n)
          brace(0x653f2a, pick(low, prev, 0.02), pick(foot, a, 0.96), 0.065)
          brace(0xc08b57, pick(foot, a, 0.04), pick(low, prev, 0.98), 0.066)
          brace(wood, pick(low, prev, 0.98), pick(foot, a, 0.98), 0.071)
        }
      }
    }
    last = { posts, index: i }
  }
}
export function vehicle(family, index, paint) {
  const k = new Kit()
  if (family === 'flume') {
    k.box(0x7d3e1c, 0, 0.084, 0, 1.32, 0.162, 0.481)
    for (let j of [-1, 1]) {
      k.cyl(wood, 0, 0.19, j * 0.229, 0.132, 1.43, 0.132, 9, 0, PI / 2)
      k.cyl(0xf9c079, 0.72, 0.19, j * 0.229, 0.11, 0.016, 0.11, 9, 0, PI / 2)
      k.box(gold, 0, 0.28, j * 0.254, 1.29, 0.041, 0.076)
      k.box(paint || 0xee5124, j * 0.585, 0.23, 0, 0.14, 0.21, 0.48)
    }
    for (let j = 0; j < 3; j++) {
      let x = 0.37 - 0.37 * j
      k.box(palette[j * 2], x, 0.329, 0, 0.213, 0.31, 0.25)
      k.blob(0xffc08d, x, 0.55, 0, 0.237)
      k.blob(dark, x - 0.021, 0.634, 0, 0.24, 0.127, 0.246)
    }
  } else {
    const c = paint || 0xc12823
    k.box(dark, 0, 0.192, 0, 0.923, 0.114, 0.59)
    for (let j of [-1, 1])
      for (let x of [-0.32, 0, 0.32]) {
        k.cyl(dark, x, 0.159, j * 0.236, 0.125, 0.069, 0.125, 10, PI / 2)
        k.cyl(red, x, 0.159, j * 0.281, 0.088, 0.034, 0.088, 10, PI / 2)
        k.cyl(gold, x, 0.159, j * 0.302, 0.035, 0.024, 0.035, 7, PI / 2)
      }
    if (!index) {
      k.cyl(c, 0.161, 0.44, 0, 0.211, 0.687, 0.211, 12, 0, PI / 2)
      for (let x of [0.483, 0.197, -0.121]) k.cyl(gold, x, 0.44, 0, 0.219, 0.04, 0.219, 12, 0, PI / 2)
      k.cyl(dark, 0.524, 0.44, 0, 0.194, 0.061, 0.194, 12, 0, PI / 2)
      k.glow().cyl(0xffd069, 0.56, 0.44, 0, 0.092, 0.025, 0.092, 12, 0, PI / 2)
      k.cyl(dark, 0.317, 0.746, 0, 0.092, 0.284, 0.133, 10)
      k.cyl(gold, 0.317, 0.887, 0, 0.146, 0.052)
      k.box(c, -0.317, 0.445, 0, 0.371, 0.385, 0.548)
      k.glow(0.54).box(0xffce84, -0.317, 0.694, 0, 0.346, 0.175, 0.519)
      k.box(dark, -0.317, 0.839, 0, 0.479, 0.082, 0.686)
    } else {
      k.box(c, 0, 0.338, 0, 0.893, 0.21, 0.565)
      for (let j of [-1, 1]) {
        k.box(gold, 0, 0.42, j * 0.284, 0.865, 0.057, 0.032)
        for (let x of [-0.392, 0.392]) k.box(white, x, 0.613, j * 0.259, 0.039, 0.404, 0.042)
        k.blob(0xffc394, j * 0.186, 0.551, 0, 0.221)
      }
      k.box(c, 0, 0.837, 0, 0.958, 0.097, 0.676)
      k.box(white, 0, 0.786, 0, 0.959, 0.049, 0.687)
    }
  }
  return k
}
export function spray(group, boat, runner, animations) {
  const k = new Kit()
  k.blob(0xffffff, 0, 0, 0, 0.073, 0.134, 0.071)
  const { geometry, material } = k.mesh()
  const drops = new T.InstancedMesh(geometry, material, 24)
  drops.instanceMatrix.setUsage(T.DynamicDrawUsage)
  drops.receiveShadow = true
  for (let i = 0; i < drops.count; i++) drops.setColorAt(i, new T.Color(i % 3 ? 0xebffff : 0x67d9fa))
  group.add(drops)
  const p = V(),
    matrix = new T.Matrix4()
  animations.push((t) => {
    const f = runner.frames[Math.floor(runner.u * (runner.frames.length - 1))]
    if (f.t.y < -0.19) runner.splashUntil = t + 0.52
    drops.visible = f.t.y < -0.16 || (runner.splashUntil || 0) > t
    if (!drops.visible) return
    for (let i = 0; i < drops.count; i++) {
      const v = (t * 1.88 + i * 0.247) % 1
      p.copy(boat.position)
        .addScaledVector(f.right, (i % 2 ? 1 : -1) * (0.28 + v * 0.68))
        .addScaledVector(f.t, 0.39 - v)
      p.y += 0.16 + v * (1 - v) * (2 + (i % 5) * 0.42)
      drops.setMatrixAt(i, matrix.setPosition(p))
    }
    drops.instanceMatrix.needsUpdate = true
    drops.computeBoundingSphere()
  })
}
