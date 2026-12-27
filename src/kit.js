import * as T from 'three'
import { surface } from './lighting.js'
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
const base = new T.BoxGeometry(),
  ball = new T.DodecahedronGeometry(0.5, 0),
  shapes = new Map(),
  colors = new Map()
let mat = new T.Matrix4(),
  nm = new T.Matrix3(),
  pt = V(),
  n = V(),
  up = V(0, 1, 0)
function color(c) {
  if (!colors.has(c)) colors.set(c, new T.Color(c))
  return colors.get(c)
}
export function shade(c, f) {
  return color(c).clone().multiplyScalar(f).getHex()
}
export class Kit {
  constructor() {
    this.p = []
    this.c = []
    this.n = []
    this.idx = []
    this.frame = new T.Matrix4()
  }
  at(x = 0, y = 0, z = 0, yaw = 0, s = 1) {
    this.frame
      .makeRotationY(yaw)
      .scale(V(s, s, s))
      .setPosition(x, y, z)
    return this
  }
  // Illuminate only the next primitive. Ordinary meshes need no extra buffer.
  glow(power = 1) {
    this.brightness = power
    return this
  }
  add(g, c, x, y, z, w, h, d, q) {
    let { position, normal } = g.attributes,
      k = this.p.length / 3,
      col = color(c)
    mat
      .makeRotationFromQuaternion(q || identity)
      .scale(V(w, h, d))
      .setPosition(x, y, z)
      .premultiply(this.frame)
    nm.getNormalMatrix(mat)
    for (let i = 0; i < position.count; i++) {
      pt.fromBufferAttribute(position, i).applyMatrix4(mat)
      n.fromBufferAttribute(normal, i).applyMatrix3(nm).normalize()
      this.p.push(pt.x, pt.y, pt.z)
      this.c.push(col.r, col.g, col.b)
      this.n.push(n.x, n.y, n.z)
    }
    if (this.brightness) {
      this.bulbs ??= []
      this.bulbs.push([k, k + position.count, this.brightness])
      this.brightness = 0
    }
    if (g.index) for (let i of g.index.array) this.idx.push(k + i)
    else for (let i = 0; i < position.count; i++) this.idx.push(k + i)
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
      yaw || pitch || roll
        ? new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, roll, 'YXZ'))
        : null,
    )
  }
  blob(c, x, y, z, w, h = w, d = w) {
    return this.add(ball, c, x, y, z, w, h, d)
  }
  cyl(c, x, y, z, r, h, top = r, count = 10, rx = 0, rz = 0) {
    let k = top / r + ',' + count
    if (!shapes.has(k)) shapes.set(k, new T.CylinderGeometry(top / r, 1, 1, count))
    return this.add(
      shapes.get(k),
      c,
      x,
      y,
      z,
      r,
      h,
      r,
      rx || rz ? new T.Quaternion().setFromEuler(new T.Euler(rx, 0, rz)) : null,
    )
  }
  beam(c, a, b, w, d = w, round = false) {
    let m = a.clone().lerp(b, 0.5),
      dir = b.clone().sub(a),
      l = dir.length()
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
      new T.Quaternion().setFromUnitVectors(up, dir.normalize()),
    )
  }
  face(c, ...vs) {
    let f = this.p.length / 3,
      co = color(c)
    n.crossVectors(vs[1].clone().sub(vs[0]), vs[2].clone().sub(vs[0]))
      .normalize()
      .transformDirection(this.frame)
    for (let v of vs) {
      pt.copy(v).applyMatrix4(this.frame)
      this.p.push(pt.x, pt.y, pt.z)
      this.c.push(co.r, co.g, co.b)
      this.n.push(n.x, n.y, n.z)
    }
    this.idx.push(f, f + 1, f + 2)
    if (vs.length === 4) this.idx.push(f, f + 2, f + 3)
  }
  mesh(material = lit) {
    let g = new T.BufferGeometry()
    for (let [a, v] of [
      ['position', this.p],
      ['color', this.c],
      ['normal', this.n],
    ])
      g.setAttribute(a, new T.Float32BufferAttribute(v, 3))
    if (this.bulbs) {
      const bulb = new Float32Array(this.p.length / 3)
      for (const [start, end, power] of this.bulbs) bulb.fill(power, start, end)
      g.setAttribute('bulb', new T.BufferAttribute(bulb, 1))
    }
    g.setIndex(this.idx)
    let m = new T.Mesh(g, material)
    m.castShadow = m.receiveShadow = true
    return m
  }
}
const tube = new T.CylinderGeometry(0.5, 0.5, 1, 6),
  identity = new T.Quaternion()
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
