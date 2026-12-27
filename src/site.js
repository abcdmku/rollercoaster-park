import { Kit, T, V, white, steel, gold, red, wood, dark, teal, shade, pennant } from './kit.js'
import { PI, height, key, pathY, pathLink } from './park.js'
import { families } from './families.js'
import { vectors, design } from './track.js'
import { trainShed } from './railArt.js'

export function stationDoor(b, ports, t, side) {
  const [dx, dz] = vectors[b.dir]
  const x = b.x + t * dx - side * dz,
    z = b.z + t * dz + side * dx
  return [ports?.in, ports?.out].some((gate) => gate && gate[0] === x && gate[1] === z)
}
export function platform(k, b, c, x = 0, z = 0, y = 0, ports = b.ports) {
  const n = b.size,
    q = (n - 1) / 2
  k.at(x, y, z, (-b.dir * PI) / 2)
  k.box(0x764b3e, q, 0.243, 0, n, 0.486, 1.22)
  k.box(0xdfaf73, q, 0.492, 0, n, 0.09, 1.24)
  // Put the shed columns between boarding bays, clear of gate centres.
  for (let t = 0; t <= n; t++) {
    const post = t === n ? n - 0.53 : t - 0.47
    for (let offset of [-1, 1]) {
      if (t < n) k.box(0xffde71, t, 0.548, 0.4 * offset, 0.85, 0.027, 0.07)
      k.box(white, post, 1.052, offset * 0.58, 0.091, 1.17, 0.091)
      k.box(teal, post, 0.692, offset * 0.58, 0.135, 0.32, 0.135)
      k.box(gold, post, 1.565, offset * 0.58, 0.139, 0.129, 0.139)
    }
  }
  if (b.depth || b.h < 0) {
    // Tiled vault, striped platforms and continuous warm lighting underground.
    for (let side of [-1, 1]) {
      k.box(0x28596c, q, 1.59, 0.686 * side, n, 0.172, 0.155)
      k.box(0xeeb73d, q, 1.675, 0.71 * side, n, 0.07, 0.17)
      k.box(0x6096a3, q, 1.889, 0.48 * side, n, 0.104, 0.68, 0, 0.58 * side)
      k.glow(0.78).box(0xffedac, q, 1.785, 0.51 * side, n - 0.06, 0.072, 0.095)
      for (let t = 0; t < n; t++) {
        if (stationDoor(b, ports, t, side)) continue
        k.box(0x2d667d, t, 0.671, 0.61 * side, 0.79, 0.22, 0.14)
        k.glow(0.38).box(0xffe18d, t, 0.81, 0.61 * side, 0.72, 0.045, 0.156)
        k.box(0x235369, t - 0.48, 1.964, 0.45 * side, 0.067, 0.125, 0.69, 0, 0.58 * side)
      }
    }
    k.box(0x28596c, q, 2.102, 0, n, 0.115, 0.49)
    k.box(0xe7b635, q, 2.17, 0, n, 0.045, 0.18)
    k.at()
    return
  }
  trainShed(k, c, q, 0, n + 0.21, 0.653)
  pennant(k, 0, 2.03, 0, gold)
  pennant(k, n - 1, 2.03, 0, c)
  k.at()
}
// Queue ownership is directional. Adjacent stretches of a switchback and
// neighbouring exits can share an edge without sharing an opening.
export function queueEdges(net) {
  const result = new Map()
  function add([x, z, dir], before, after, mouth, exit = false) {
    const open = new Set()
    if (before) open.add(key(...before))
    if (after) open.add(key(...after))
    let inward
    if (dir != null) {
      const [dx, dz] = vectors[dir]
      inward = key(x - dx, z - dz)
      open.add(inward)
    }
    result.set(key(x, z), { open, inward, exit, mouth })
  }
  for (const [stop, line] of net?.trails || []) {
    const { in: entry, out: exit } = stop.ports
    for (let i = 0; i < line.length; i++) {
      const mouth = i === line.length - 1 ? stop.queueMouth : undefined
      add(i ? line[i] : entry, line[i - 1], line[i + 1] || mouth, mouth)
    }
    if (exit) add(exit, null, net.links[key(...exit)]?.[0], null, true)
  }
  return result
}

// One batch with the surrounding scenery, including the striped start posts
// and a painted chevron. On ramps both rails follow the grade of the paving.
export function queueRails(k, x, y, z, access, deck) {
  const paint = access.exit ? 0xab4936 : 0x215e9b
  const [dx, dz] = deck ? vectors[deck.dir] : [0, 0]
  const point = (u, v, h) => V(x + u, y + h + (dx * u + dz * v) * (deck?.rise || 0) * 0.38, z + v)
  for (const [a, b] of vectors) {
    if (access.open.has(key(x + a, z + b))) continue
    const side = (t, h) => point(a * 0.451 + b * t, b * 0.451 - a * t, h)
    const post = side(0, 0.195)
    k.box(paint, post.x, post.y, post.z, 0.077, 0.415, 0.077)
    k.beam(paint, side(-0.473, 0.139), side(0.473, 0.139), 0.054)
    k.beam(white, side(-0.473, 0.347), side(0.473, 0.347), 0.051)
  }
  if (!access.mouth) return
  const a = access.mouth[0] - x,
    b = access.mouth[1] - z
  const at = (u, v) => point(a * u + b * v, b * u - a * v, 0.017)
  for (const sign of [-1, 1]) {
    const post = at(0.399, sign * 0.376)
    k.box(paint, post.x, post.y + 0.21, post.z, 0.115, 0.51, 0.115)
    k.box(white, post.x, post.y + 0.311, post.z, 0.121, 0.069, 0.121)
    k.glow(0.54).box(gold, post.x, post.y + 0.495, post.z, 0.133, 0.079, 0.133)
  }
  k.face(paint, at(-0.199, 0), at(0.037, -0.242), at(0.199, -0.242), at(-0.037, 0))
  k.face(paint, at(-0.199, 0), at(-0.037, 0), at(0.199, 0.242), at(0.037, 0.242))
}

export function booth(k, x, y, z, dir, entry, underground = false) {
  k.at(x, y, z, (-dir * PI) / 2)
  const c = entry ? 0x008653 : 0xc03925
  for (let j of [-1, 1]) {
    if (underground) {
      k.box(c, -0.34, 0.428, 0.394 * j, 0.146, 0.809, 0.11)
      k.glow().box(white, -0.34, 0.48, 0.394 * j, 0.16, 0.081, 0.13)
      continue
    }
    // Cantilever the gate over the path, with supports along the ride edge.
    k.box(white, -0.39, 0.638, 0.401 * j, 0.133, 1.123, 0.11)
    k.box(wood, -0.39, 0.301, 0.401 * j, 0.175, 0.478, 0.158)
    k.box(c, -0.39, 0.499, 0.401 * j, 0.205, 0.088, 0.182)
    k.beam(white, V(-0.39, 0.84, 0.401 * j), V(-0.07, 1.11, 0.401 * j), 0.071)
    k.box(c, 0, 1.21, 0.219 * j, 0.956, 0.1, 0.552, 0, j * 0.44)
    k.box(white, 0, 1.126, 0.452 * j, 0.983, 0.083, 0.082)
    k.box(entry ? 0x084034 : 0x991f19, 0.371 * j, 0.976, 0, 0.08, 0.258, 0.817)
    if (entry) {
      for (const m of [-1, 1])
        k.glow().beam(0x73ff7e, V(0.427 * j, 0.903, 0), V(0.427 * j, 1.048, 0.154 * m), 0.052)
    } else k.glow().box(0xfff5d6, 0.421 * j, 0.976, 0, 0.028, 0.066, 0.41)
  }
  if (underground) {
    k.box(c, -0.34, 0.795, 0, 0.152, 0.136, 0.88)
    k.glow().box(white, -0.253, 0.793, 0, 0.028, 0.045, 0.372)
  } else {
    k.box(gold, 0, 1.353, 0, 0.978, 0.085, 0.067)
    if (entry) pennant(k, -0.27, 1.341, 0, gold, 0.5)
  }
  k.at()
}
export function lift(k, x, z, dir, top, base, entry) {
  const c = entry ? 0x127f62 : 0xae3535
  k.at(x, base, z, (-dir * PI) / 2)
  const rise = top - base
  k.box(0x244254, 0, rise / 2, 0, 0.62, rise, 0.65)
  for (const side of [-1, 1]) {
    k.box(0x7fc9d7, side * 0.324, rise * 0.5, 0, 0.036, rise - 0.2, 0.48)
    k.box(0x367384, 0, rise * 0.5, side * 0.342, 0.59, rise - 0.2, 0.05)
    for (const m of [-1, 1]) k.box(0xefd691, 0.32 * m, rise * 0.5, side * 0.35, 0.062, rise, 0.062)
  }
  for (let y = 0.11; y < rise; y += 0.42) k.box(0x194452, 0, y, 0, 0.74, 0.064, 0.758)
  k.box(c, 0, rise - 0.09, 0, 0.91, 0.19, 0.9)
  k.box(gold, 0, 0.19, 0, 0.85, 0.15, 0.81)
  k.box(0xdeae70, -0.14, 0.4, 0, 1.13, 0.12, 0.82)
  k.box(c, 0, rise + 1.51, 0, 0.52, 0.3, 0.59)
  for (let v of [-1, 1])
    for (let side of [-1, 1])
      k.glow().beam(0xffed97, V(0.28 * v, rise + 1.44, 0), V(0.28 * v, rise + 1.57, 0.166 * side), 0.048)
  k.at()
}
export function brakePost(k, x, y, z, angle) {
  k.at(x, y, z, angle)
  k.box(0x25374b, 0, -0.09, 0, 0.94, 0.16, 0.83)
  for (const side of [-1, 1]) {
    k.box(0xf2ab25, 0, 0.03, side * 0.317, 0.84, 0.14, 0.078)
    for (const j of [-1, 0, 1]) k.box(0x382a2a, j * 0.29, 0.106, side * 0.317, 0.113, 0.019, 0.089)
  }
  k.box(0x153047, 0, 0.45, 0.61, 0.093, 1.12, 0.093)
  for (const h of [0.19, 0.41, 0.63]) k.box(gold, 0, h, 0.61, 0.108, 0.1, 0.108)
  k.box(0x252c32, 0, 0.94, 0.61, 0.19, 0.49, 0.29)
  k.box(0xffc64b, 0, 1.211, 0.61, 0.29, 0.054, 0.36)
  k.at()
}
export function railDraft(k, samples, base, color) {
  let last
  for (let i = 0; i < samples.length; i++) {
    let [x, y, z, bank, id] = samples[i],
      p = V(x, y + base + 0.65, z)
    let [a, , b] = samples[Math.min(i + 1, samples.length - 1)]
    let u = V(z - b, 0, a - x).normalize()
    if (last && last.u.dot(u) < 0) u.negate()
    if (!u.lengthSq()) u = last?.u.clone() || V(0, 0, 1)
    let side = u.clone().multiplyScalar(0.23 * Math.cos(bank || 0))
    side.y = 0.23 * Math.sin(bank || 0)
    let l = p.clone().sub(side),
      r = p.clone().add(side)
    if (last) {
      k.beam(color, l, last.l, 0.085)
      k.beam(color, r, last.r, 0.085)
      k.beam(id === 'chain' ? gold : shade(color, 0.57), p, last.p, 0.102)
    }
    if (i % 2 === 0) k.beam(color, l, r, 0.066)
    if (y >= 0 && i % 8 === 1 && id !== 'loop' && id !== 'station') {
      k.beam(white, V(x, base, z), p, 0.125)
      k.box(steel, x, base + 0.063, z, 0.26, 0.126, 0.26)
    }
    last = { l, r, p, u }
  }
}
export function pointer(k, x, y, z, dir) {
  k.at(x, y, z, (-PI * dir) / 2)
  k.box(dark, 0, 0, 0, 0.88, 0.104, 0.254)
  k.box(0xffe939, 0, 0.044, 0, 0.84, 0.11, 0.165)
  for (let a of [-1, 1]) {
    k.beam(dark, V(0.11, 0, 0.31 * a), V(0.498, 0, 0), 0.201)
    k.beam(0xffe939, V(0.11, 0.064, 0.31 * a), V(0.498, 0.064, 0), 0.129)
  }
  k.at()
}
export function drawDraft(view, b, next, active, invalid = false, focus = -1, trace) {
  // Only an actual edit can change which trees are under a construction site.
  // Moving the pointer used to force a full static shadow pass on every tile.
  const reservations = view.s.draft?.reserved
  if (view.draftWorld !== view.world || view.draftReservations !== reservations) {
    view.draftWorld = view.world
    view.draftReservations = reservations
    view.treesDirty = true
  }
  // The unbuilt layout moves as a unit. Terrain and clearance are still tested
  // at each new location, including transitions into and out of error red.
  const preview = b && active && !next && focus < 0
  const shape = preview && JSON.stringify([b.family, b.dir, b.size, b.depth, b.pieces, invalid])
  const prior = view.site?.userData.preview
  if (preview && prior?.shape === shape) {
    view.site.position.set(b.x - prior.x, b.base - prior.base, b.z - prior.z)
    view.dirty = true
    return
  }
  view.clear(view.site)
  view.site = null
  if (!b) return
  trace ??= design(b)
  let k = new Kit(),
    base = b.base
  const paint = invalid ? red : families[trace.family].color
  platform(k, b, paint, b.x, b.z, base + trace.start.h)
  for (const line of (next?.trace || trace).blocks)
    if (line.brake) brakePost(k, line.x, base + line.h + 0.65, line.z, (-line.dir * PI) / 2)
  for (const st of trace.stops) platform(k, st, paint, st.x, st.z, base + st.h)
  if (next?.trace?.stops.length > trace.stops.length) {
    const st = next.trace.stops.at(-1)
    platform(k, st, next.error ? red : gold, st.x, st.z, base + st.h)
  }
  railDraft(k, trace.samples, base, paint)
  if (focus >= 0)
    trace.sites.forEach((site, i) => {
      const { x, z, h, dir } = site
      const y = base + h + 0.65
      if (i === focus) {
        pointer(k, x, y + 0.79, z, dir)
        k.box(0xffdb18, x, y - 0.07, z, 0.93, 0.065, 0.93)
      } else k.cyl(site.kind === 'block' ? 0xf36d2c : 0xfff9ad, x, y + 0.14, z, 0.105, 0.11, 0.105, 8)
    })
  if (active) {
    if (next)
      railDraft(k, [trace.samples.at(-1), ...next.samples], base, next.error ? 0xec2920 : 0xffd91d)
    let p = next?.end || trace.end
    pointer(k, p.x, base + p.h + 1.13, p.z, p.dir)
    let start = trace.start
    if (!trace.closed) k.cyl(0xafff2d, start.x, base + start.h + 1.18, start.z, 0.173, 0.212, 0, 6, PI)
  }
  view.site = k.mesh()
  if (preview) view.site.userData.preview = { shape, x: b.x, base, z: b.z }
  view.site.castShadow = false
  view.scene.add(view.site)
  view.dirty = true
}
export function drawGrid(view, on) {
  if (view.grid && view.grid.parent === view.world) {
    view.grid.visible = on
    view.dirty = true
    return
  }
  if (!on) return
  let vertices = []
  for (let i = -32; i <= 32; i++)
    for (let j = -32; j <= 32; j++) {
      let h = height(view.s, i, j) + 0.036
      for (let d of [-0.5, 0.5])
        vertices.push(i + d, h, j - 0.5, i + d, h, j + 0.5, i - 0.5, h, j + d, i + 0.5, h, j + d)
    }
  let geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  let m = new T.LineBasicMaterial({
    color: 0x193323,
    opacity: 0.28,
    transparent: true,
    depthWrite: false,
  })
  m.userData.temp = true
  view.grid = new T.LineSegments(geo, m)
  view.world.add(view.grid)
  view.dirty = true
}
function tileGuide(capacity) {
  const guide = new T.Group(),
    outline = new Kit()
  for (const f of [-0.47, 0.47]) {
    outline.box(white, f, 0, 0, 0.048, 0.05, 0.988)
    outline.box(white, 0, 0, f, 0.988, 0.05, 0.048)
  }
  for (const [geo, opacity] of [
    [outline.mesh().geometry, 1],
    [new T.BoxGeometry(0.946, 0.03, 0.946), 0.21],
  ]) {
    const m = new T.MeshBasicMaterial({
      transparent: true,
      opacity,
      depthTest: false,
      depthWrite: false,
    })
    m.userData.temp = true
    const mesh = new T.InstancedMesh(geo, m, capacity)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.renderOrder = 7
    guide.add(mesh)
  }
  return guide
}
export function highlight(view, tiles, ok, model) {
  // A dragged path or terrain brush changes only tile positions and tint.
  let guide = view.guide
  if (!guide || tiles.length > guide.children[0].instanceMatrix.count) {
    view.clear(guide)
    view.guide = guide = tileGuide(T.MathUtils.ceilPowerOfTwo(Math.max(8, tiles.length)))
    view.scene.add(guide)
  } else if (guide.children[2]) {
    const old = guide.children[2]
    guide.remove(old)
    view.clear(old)
  }
  const matrix = new T.Matrix4()
  for (let i = 0; i < tiles.length; i++) {
    const [x, z] = tiles[i]
    matrix.makeTranslation(x, pathY(view.s, x, z) + 0.129, z)
    for (const mesh of guide.children) mesh.setMatrixAt(i, matrix)
  }
  for (const mesh of guide.children) {
    mesh.material.color.setHex(ok ? 0xfff761 : 0xff3434)
    mesh.count = tiles.length
    mesh.instanceMatrix.needsUpdate = true
  }
  if (model) {
    let mesh = model.mesh()
    mesh.castShadow = false
    guide.add(mesh)
  }
  view.dirty = true
}
export function trestle(k, x, z, deck, color, groundY, s, access) {
  let { dir, low, rise } = deck
  let y = (low + rise * 0.5) * 0.38 + 0.067,
    angle = Math.atan(0.38 * rise)
  k.at(x, y, z, (-PI * dir) / 2)
  k.box(0x674635, 0, -0.079, 0, Math.hypot(1, 0.38 * rise), 0.127, 1, 0, 0, angle)
  k.box(color, 0, 0, 0, Math.hypot(1, 0.38 * rise), 0.055, 0.986, 0, 0, angle)
  for (let i = -2; i <= 2; i++)
    k.box(shade(color, 0.67), i * 0.2, i * 0.076 * rise + 0.03, 0, 0.016, 0.012, 0.971)
  for (let j of [-1, 1]) {
    const [dx, dz] = vectors[dir]
    const a = x - dz * j,
      b = z + dx * j
    if (access ? access.open.has(key(a, b)) : s && pathLink(s, x, z, a, b)) continue
    if (!access)
      for (let h of [0.19, 0.39])
        k.beam(white, V(-0.5, h - 0.19 * rise, 0.47 * j), V(0.5, h + 0.19 * rise, 0.47 * j), 0.048)
    let top = rise * 0.16
    k.beam(steel, V(0.42, groundY - y, 0.43 * j), V(0.42, top + (access ? 0 : 0.405), 0.43 * j), 0.077)
    k.beam(wood, V(-0.42, -top, 0.43 * j), V(0.42, groundY - y, 0.43 * j), 0.072)
  }
  k.at()
  if (access) queueRails(k, x, y + 0.03, z, access, deck)
}
