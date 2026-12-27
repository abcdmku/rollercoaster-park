import * as T from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { surface } from './lighting.js'
import { finishFor, timber } from './finishes.js'
import { PI, TAU } from './park.js'
export { T }
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
export const white = 0xfffae4,
  dark = 0x313148,
  wood = 0x904721,
  gold = 0xffb414,
  steel = 0x677288,
  red = 0xf73b32,
  teal = 0x008d91
export const lit = surface(
  new T.MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
    side: T.DoubleSide,
  }),
)
// Kit supplies its own UVs. Share vertices across coplanar triangles, keeping
// sharp edges separate so the shadow normal bias stays on the correct face.
function indexed(geometry) {
  geometry.deleteAttribute('uv')
  return mergeVertices(geometry, 1e-6)
}
const base = new T.BoxGeometry(),
  ball = indexed(new T.DodecahedronGeometry(0.5, 0)),
  tube = indexed(new T.CylinderGeometry(0.5, 0.5, 1, 6)),
  shapes = new Map(),
  colors = new Map()
let mat = new T.Matrix4(),
  nm = new T.Matrix3(),
  pt = V(),
  n = V(),
  size = V(),
  dir = V(),
  spin = new T.Quaternion(),
  angles = new T.Euler(),
  up = V(0, 1, 0)
function color(c) {
  if (!colors.has(c)) colors.set(c, new T.Color(c))
  return colors.get(c)
}
export function shade(c, f) {
  return color(c).clone().multiplyScalar(f).getHex()
}
function grow(buffer, length) {
  const next = new buffer.constructor(Math.max(256, length, buffer.length * 2))
  next.set(buffer)
  return next
}
export class Kit {
  constructor() {
    this.positions = new Float32Array()
    this.c = new Uint16Array()
    this.n = new Int16Array()
    this.idx = new Uint32Array()
    this.vertices = 0
    this.indices = 0
    this.frame = new T.Matrix4()
  }
  get p() {
    return this.positions.subarray(0, this.vertices * 3)
  }
  reserve(vertices, indices) {
    const length = (this.vertices + vertices) * 3
    if (length > this.positions.length) {
      this.positions = grow(this.positions, length)
      this.c = grow(this.c, length)
      this.n = grow(this.n, length)
      if (this.finish) this.finish = grow(this.finish, length)
    }
    if (this.indices + indices > this.idx.length) this.idx = grow(this.idx, this.indices + indices)
  }
  // Keep positions at full precision. Normalized 16-bit channels preserve the
  // dark linear colours and shadow offsets while cutting vertex bandwidth.
  vertex(col) {
    const i = 3 * this.vertices++
    this.positions[i] = pt.x
    this.positions[i + 1] = pt.y
    this.positions[i + 2] = pt.z
    this.c[i] = Math.round(col.r * 65535)
    this.c[i + 1] = Math.round(col.g * 65535)
    this.c[i + 2] = Math.round(col.b * 65535)
    this.n[i] = Math.round(n.x * 32767)
    this.n[i + 1] = Math.round(n.y * 32767)
    this.n[i + 2] = Math.round(n.z * 32767)
  }
  at(x = 0, y = 0, z = 0, yaw = 0, s = 1) {
    this.frame.makeRotationY(yaw).scale(size.setScalar(s)).setPosition(x, y, z)
    return this
  }
  // Illuminate only the next primitive. Ordinary meshes need no extra buffer.
  glow(power = 1) {
    this.brightness = power
    return this
  }
  // Only batches with specialty finishes need this channel. Record grain
  // before rotating or instancing a part so it follows the length of its beam.
  coat(kind, w, h, d) {
    const out = (this.finish ??= new Uint8Array(this.c.length))
    const i = 3 * this.vertices
    out[i] = kind
    if (kind !== timber) return
    const x = pt.x * w,
      y = pt.y * h,
      z = pt.z * d
    const along = h >= w && h >= d ? y : w >= d ? x : z
    const across = x + y + z - along
    out[i + 1] = Math.round(128 + Math.max(-127, Math.min(127, along * 20)))
    out[i + 2] = Math.round(128 + Math.max(-127, Math.min(127, across * 56)))
  }
  add(g, c, x, y, z, w, h, d, q) {
    let { position, normal } = g.attributes,
      k = this.vertices,
      kind = finishFor(c),
      col = color(c)
    this.reserve(position.count, g.index?.count ?? position.count)
    if (q) mat.makeRotationFromQuaternion(q).scale(size.set(w, h, d))
    else mat.makeScale(w, h, d)
    mat.setPosition(x, y, z).premultiply(this.frame)
    nm.getNormalMatrix(mat)
    for (let i = 0; i < position.count; i++) {
      pt.fromBufferAttribute(position, i)
      if (kind) this.coat(kind, w, h, d)
      pt.applyMatrix4(mat)
      n.fromBufferAttribute(normal, i).applyMatrix3(nm).normalize()
      this.vertex(col)
    }
    if (this.brightness) {
      this.bulbs ??= []
      this.bulbs.push([k, k + position.count, this.brightness])
      this.brightness = 0
    }
    if (g.index) for (let i of g.index.array) this.idx[this.indices++] = k + i
    else for (let i = 0; i < position.count; i++) this.idx[this.indices++] = k + i
    return this
  }
  box(c, x, y, z, w, h, d, yaw = 0, pitch = 0, roll = 0) {
    return this.add(
      base,
      c,
      x,
      y,
      z,
      w,
      h,
      d,
      yaw || pitch || roll ? spin.setFromEuler(angles.set(pitch, yaw, roll, 'YXZ')) : null,
    )
  }
  blob(c, x, y, z, w, h = w, d = w) {
    return this.add(ball, c, x, y, z, w, h, d)
  }
  cyl(c, x, y, z, r, h, top = r, count = 10, rx = 0, rz = 0) {
    let k = top / r + ',' + count
    if (!shapes.has(k)) shapes.set(k, indexed(new T.CylinderGeometry(top / r, 1, 1, count)))
    return this.add(
      shapes.get(k),
      c,
      x,
      y,
      z,
      r,
      h,
      r,
      rx || rz ? spin.setFromEuler(angles.set(rx, 0, rz, 'XYZ')) : null,
    )
  }
  beam(c, a, b, w, d = w, round = false) {
    const m = pt.copy(a).lerp(b, 0.5),
      l = dir.subVectors(b, a).length()
    if (!l) return this
    return this.add(
      round ? tube : base,
      c,
      m.x,
      m.y,
      m.z,
      w,
      l + 0.003,
      d,
      spin.setFromUnitVectors(up, dir.normalize()),
    )
  }
  face(c, ...vs) {
    let f = this.vertices,
      kind = finishFor(c),
      co = color(c)
    this.reserve(vs.length, vs.length === 4 ? 6 : 3)
    n.crossVectors(pt.subVectors(vs[1], vs[0]), dir.subVectors(vs[2], vs[0]))
      .normalize()
      .transformDirection(this.frame)
    for (let v of vs) {
      pt.copy(v)
      if (kind) this.coat(kind, 1, 1, 1)
      pt.applyMatrix4(this.frame)
      this.vertex(co)
    }
    this.idx[this.indices++] = f
    this.idx[this.indices++] = f + 1
    this.idx[this.indices++] = f + 2
    if (vs.length === 4) {
      this.idx[this.indices++] = f
      this.idx[this.indices++] = f + 2
      this.idx[this.indices++] = f + 3
    }
  }
  mesh(material = lit) {
    let g = new T.BufferGeometry()
    const length = this.vertices * 3
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('color', new T.Uint16BufferAttribute(this.c.subarray(0, length), 3, true))
    g.setAttribute('normal', new T.Int16BufferAttribute(this.n.subarray(0, length), 3, true))
    if (this.finish && material === lit)
      g.setAttribute('coat', new T.Uint8BufferAttribute(this.finish.subarray(0, length), 3))
    if (this.bulbs) {
      const bulb = new Float32Array(this.vertices)
      for (const [start, end, power] of this.bulbs) bulb.fill(power, start, end)
      g.setAttribute('bulb', new T.BufferAttribute(bulb, 1))
    }
    const Index = this.vertices >= 65536 ? T.Uint32BufferAttribute : T.Uint16BufferAttribute
    g.setIndex(new Index(this.idx.subarray(0, this.indices), 1))
    let m = new T.Mesh(g, material)
    m.castShadow = m.receiveShadow = true
    return m
  }
}
export const polar = (r, a, y = 0) => V(r * Math.cos(a), y, r * Math.sin(a))
export function ring(k, c, r, y, w, count = 24, x = 0, z = 0) {
  for (let j = 0; j < count; j++)
    k.beam(
      c,
      polar(r, (j * TAU) / count, y).add(V(x, 0, z)),
      polar(r, ((j + 1) * TAU) / count, y).add(V(x, 0, z)),
      w,
    )
}
export function canopy(k, c, y, r, h, count = 16, x = 0, z = 0, trim = gold) {
  for (let j = 0; j < count; j++) {
    let a = (j * TAU) / count,
      b = ((j + 1) * TAU) / count,
      col = j % 2 ? white : c
    let l = polar(r, a, y).add(V(x, 0, z)),
      m = polar(r, b, y).add(V(x, 0, z))
    k.face(col, l, V(x, y + h, z), m)
    k.beam(trim, l, m, 0.065)
    let center = l.clone().lerp(m, 0.5)
    if (r > 1) k.glow().blob(j % 2 ? 0xffecaa : 0xffb035, center.x, y - 0.156, center.z, 0.154)
    k.cyl(col, center.x, y - 0.075, center.z, (r * PI) / count, 0.15, (r * PI) / count, 8)
  }
}
export function pennant(k, x, y, z, c = red, h = 0.72) {
  k.cyl(dark, x, y + h / 2, z, 0.024, h, 0.021, 5)
  k.blob(gold, x, y + h, z, 0.116)
  k.face(c, V(x, y + h - 0.03, z), V(x + 0.53, y + h - 0.12, z + 0.05), V(x, y + h - 0.32, z))
}
export function fence(k, a, b, c = white, h = 0.43, sections = 0) {
  let n = sections || Math.ceil(a.distanceTo(b) * 1.5)
  for (let j = 0; j <= n; j++) {
    let p = a.clone().lerp(b, j / n)
    k.box(c, p.x, p.y + h * 0.5, p.z, 0.074, h, 0.074)
  }
  for (let j of [0.32, 0.85])
    k.beam(c, a.clone().add(V(0, j * h, 0)), b.clone().add(V(0, j * h, 0)), 0.047)
}
export const palette = [0xef392c, 0xffaf02, 0x08a58f, 0x206bd9, 0xf54587, 0x7c48cc]
export function balloon(k, x, y, z, c, h = 0.62) {
  k.beam(0x655051, V(x, y, z), V(x + 0.065, y + h, z), 0.014)
  k.blob(c, x + 0.065, y + h + 0.065, z, 0.25, 0.32, 0.25)
  k.blob(0xffeeb9, x + 0.08, y + h + 0.14, z + 0.085, 0.065)
}
