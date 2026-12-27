import { T, V, white, steel, gold, wood, dark, red, shade, teal } from './kit.js'
import { RideKit as Kit } from './rideKit.js'
import { supportClearance } from './supports.js'
import { PI } from './park.js'

function at(f, x, h) {
  return f.p.clone().addScaledVector(f.right, x).addScaledVector(f.up, h)
}

// Check every skipped tie's position and banking. This lets distant straight
// runs span more ties without changing the error bound through tight bends.
function railSections(frames, tolerance, span = 2) {
  const sections = [frames[0]]
  const mid = V()
  function withinBound(start, end) {
    const a = frames[start],
      c = frames[end]
    for (let i = start + 1; i < end; i++) {
      const b = frames[i],
        t = (i - start) / (end - start)
      const error =
        mid.lerpVectors(a.p, c.p, t).distanceTo(b.p) +
        mid.lerpVectors(a.right, c.right, t).distanceTo(b.right) * 0.33 +
        mid.lerpVectors(a.up, c.up, t).distanceTo(b.up) * 0.22
      if (error >= tolerance) return false
    }
    return true
  }
  for (let start = 0; start < frames.length - 1;) {
    let end = Math.min(frames.length - 1, start + span)
    while (end > start + 1 && !withinBound(start, end)) end--
    sections.push(frames[end])
    start = end
  }
  return sections
}

// Sweep a painted cross-section through the banked track. Adjacent segments
// share the same ring of points, even across the loop and the closing joint.
// The third entry colours the face leading to the next point in the ring.
function sweep(k, frames, x, section) {
  const ring = (f) => section.map(([dx, y]) => at(f, x + dx, y))
  const start = ring(frames[0])
  let prev = start
  for (let i = 1; i < frames.length; i++) {
    const next = i === frames.length - 1 ? start : ring(frames[i])
    for (let j = 0; j < section.length; j++) {
      const end = (j + 1) % section.length
      k.face(section[j][2], prev[j], next[j], next[end], prev[end])
    }
    prev = next
  }
}

// Taper the tie into the spine. A single folded rib replaces the two
// intersecting rectangular beams, with the top seat inside the rail foot.
function saddle(k, f, c, deep, close) {
  const edge = (x, y) => at(f, x, y)
  if (!close) {
    // The foot is hidden inside the spine. Taper the rib to one vertex
    // there, keeping the full-width seat and both rail attachments.
    const left = edge(-0.272, 0),
      right = edge(0.272, 0)
    const a = left.clone().addScaledVector(f.t, 0.03)
    const b = right.clone().addScaledVector(f.t, 0.03)
    const d = left.addScaledVector(f.t, -0.03)
    const e = right.addScaledVector(f.t, -0.03)
    const foot = edge(0, -0.161)
    k.face(c, a, d, e, b)
    k.face(c, a, b, foot)
    k.face(c, e, d, foot)
    k.face(deep, d, a, foot)
    k.face(deep, b, e, foot)
    return
  }
  const outline = [
    edge(-0.272, 0),
    edge(0.272, 0),
    edge(0.272, -0.036),
    edge(0.047, -0.144),
    edge(-0.047, -0.144),
    edge(-0.272, -0.036),
  ]
  const side = (dx) => outline.map((p) => p.clone().addScaledVector(f.t, dx))
  const front = side(0.03),
    back = side(-0.03)
  for (let i = 0; i < outline.length; i++) {
    const j = (i + 1) % outline.length
    if (i !== outline.length / 2) k.face(i === 0 ? c : deep, front[i], back[i], back[j], front[j])
  }
  k.face(c, front[0], front[1], front[2], front[5])
  k.face(deep, front[5], front[2], front[3], front[4])
  k.face(c, back[5], back[2], back[1], back[0])
  k.face(deep, back[4], back[3], back[2], back[5])
}

export function steelRails(k, frames, c, lift) {
  const deep = shade(c, 0.48),
    shadow = shade(c, 0.27),
    highlight = shade(c, 1.42)
  const build = (target, close) => {
    const profile = close
      ? [
          [-0.043, 0.009, deep],
          [-0.022, -0.024, shadow],
          [0.022, -0.024, deep],
          [0.043, 0.009, c],
          [0.036, 0.045, highlight],
          [0.014, 0.063, 0xbfcbd2],
          [-0.014, 0.063, highlight],
          [-0.036, 0.045, c],
        ]
      : [
          [-0.048, 0.014, deep],
          [0, -0.031, deep],
          [0.048, 0.014, c],
          [0, 0.066, c],
        ]
    const sections = close ? railSections(frames, 0.002) : railSections(frames, 0.014, 5)
    for (const x of [-0.223, 0.223]) sweep(target, sections, x, profile)
    sweep(target, sections, 0, [
      [-0.049, -0.215, shadow],
      [0.049, -0.215, deep],
      [0.07, -0.085, c],
      [-0.07, -0.085, deep],
    ])
    for (let i = 0; i < frames.length - 1; i++) saddle(target, frames[i], c, deep, close)
  }
  // The map only needs the outer silhouette. Both variants are baked into
  // the ride's existing geometry and use the same number of draw calls.
  const old = k.closeUp
  k.closeUp = true
  build(k, true)
  k.closeUp = old
  if (k.far && !old) build(k.far, false)
  for (let i = 0; i < frames.length - 1; i++) {
    const f = frames[i],
      next = frames[i + 1]
    const id = i < lift ? 'chain' : f.id
    if (id !== 'chain' && id !== 'brake' && id !== 'boost') continue
    const color = id === 'chain' ? 0x485673 : id === 'boost' ? teal : dark
    k.beam(color, f.p, next.p, 0.127, 0.112)
    k.closeUp = true
    const tooth = id === 'chain' ? (i % 2 ? 0xbfcbd2 : steel) : id === 'brake' ? gold : white
    k.beam(tooth, at(f, -0.074, 0.066), at(f, 0.074, 0.066), 0.038)
    k.closeUp = old
  }
}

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
  if (!water) {
    const sections = railSections(frames, 0.005)
    const bed = rail ? wood : c
    const railTop = rail ? 0xbfcbd2 : 0xffecc7
    for (const j of [-1, 1]) {
      sweep(k, sections, j * 0.225, [
        [-0.034, -0.01, steel],
        [0.034, -0.01, steel],
        [0.034, 0.059, railTop],
        [-0.034, 0.059, steel],
      ])
      sweep(k, sections, j * 0.245, [
        [-0.072, -0.177, shade(bed, 0.56)],
        [0.072, -0.177, bed],
        [0.072, -0.033, shade(bed, 1.34)],
        [-0.072, -0.033, bed],
      ])
    }
  }
  for (let i = 0; i < frames.length - 1; i++) {
    const f = frames[i],
      next = frames[i + 1]
    if (water) {
      for (let j of [-1, 1]) {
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
      }
      k.face(
        0x235767,
        at(f, -side, -0.15),
        at(f, side, -0.15),
        at(next, side, -0.15),
        at(next, -side, -0.15),
      )
    } else k.beam(timber, at(f, -side, -0.042), at(f, side, -0.042), 0.089, 0.14)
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
// An open train shed with a louvred gable and standing seams. Each sheet
// meets its neighbours edge to edge, leaving no flat decal over the roof.
export function trainShed(k, c, x, z, length, width) {
  const panels = Math.ceil(length * 4)
  const left = x - length / 2
  const step = length / panels
  const accent = shade(c, 0.51)
  const close = k.closeUp
  for (const side of [-1, 1]) {
    const eave = z + side * width
    const ridgeAt = (i, h = 0) => V(left + step * i, 2.055 + h, z)
    const edgeAt = (i, h = 0) => V(left + step * i, 1.694 + h, eave)
    const panel = (col, a, b, y1, y2) => {
      const sheet = [ridgeAt(a, y1), edgeAt(a, y1), edgeAt(b, y2), ridgeAt(b, y2)]
      k.face(col, ...(side === 1 ? sheet : sheet.reverse()))
    }
    for (let i = 0; i < panels; i++) {
      const col = i === 0 || i === panels - 1 ? accent : i % 2 ? c : shade(c, 0.82)
      panel(col, i, i + 0.82, 0, 0)
      panel(accent, i + 0.82, i + 0.9, 0, 0.021)
      panel(c, i + 0.9, i + 1, 0.021, 0)
      k.glow().blob(i % 2 ? 0xffd259 : 0xffe1a6, left + (i + 0.5) * step, 1.562, eave, 0.091)
    }
    k.box(white, x, 1.649, eave, length + 0.023, 0.112, 0.074)
    k.box(accent, x, 1.6, eave, length + 0.032, 0.042, 0.092)
    const end = x + (length / 2) * side
    const gable = (dx, y, dz) => V(end + side * dx, y, z + dz)
    k.face(0x245263, gable(0, 1.63, -side * width), gable(0, 2.04, 0), gable(0, 1.63, side * width))
    k.box(white, end, 1.627, z, 0.078, 0.092, width * 2)
    k.closeUp = true
    for (let j = 0; j < 3; j++) {
      const span = 0.476 - j * 0.114
      k.box(teal, end + side * 0.014, 1.712 + j * 0.074, z, 0.024, 0.035, span * 2)
    }
    k.closeUp = close
    for (const dir of [-1, 1]) {
      k.beam(white, gable(0, 2.033, 0), gable(0, 1.67, dir * width), 0.079)
      k.closeUp = true
      k.beam(gold, gable(0.036, 1.66, dir * 0.31), gable(0.036, 1.849, dir * 0.14), 0.037)
      k.closeUp = close
    }
    // Brass-rimmed clock facing the train on entry.
    k.cyl(gold, end + side * 0.044, 1.81, z, 0.155, 0.085, 0.155, 12, 0, PI / 2)
    k.closeUp = true
    k.glow(0.26).cyl(white, end + side * 0.092, 1.81, z, 0.119, 0.024, 0.119, 12, 0, PI / 2)
    k.beam(dark, gable(0.116, 1.81, 0), gable(0.116, 1.87, -0.052), 0.021)
    k.beam(dark, gable(0.116, 1.81, 0), gable(0.116, 1.84, 0.049), 0.021)
    k.closeUp = close
  }
  k.box(accent, x, 2.041, z, length + 0.093, 0.105, 0.143)
  k.box(gold, x, 2.091, z, length + 0.105, 0.037, 0.081)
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
      k.box(dark, x, 0.174, 0, 0.282, 0.053, 0.344)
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
      // An open tub with back-to-back benches along the middle.
      k.box(wood, 0, 0.289, 0, 0.84, 0.08, 0.21)
      for (let j of [-1, 1]) {
        k.box(c, 0, 0.32, j * 0.268, 0.893, 0.16, 0.029)
        k.box(c, j * 0.432, 0.32, 0, 0.029, 0.16, 0.507)
        k.box(gold, 0, 0.42, j * 0.284, 0.865, 0.057, 0.032)
        for (let x of [-0.392, 0.392]) k.box(white, x, 0.613, j * 0.259, 0.039, 0.404, 0.042)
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
