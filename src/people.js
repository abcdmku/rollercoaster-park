import { Kit, V, T, palette, white, dark, gold, shade, balloon } from './kit.js'
import { weather, height, pathY, TAU } from './park.js'
import { disc, shadeMaterial } from './world.js'
import { guestPosition, walkHeightAt } from './walk.js'

// Little turned shapes with a flat face towards the camera. Each ring is
// [height, half-width, half-depth, forward offset] in the character's frame.
function shape(k, c, rings, n = 8, x = 0) {
  let last
  for (const [y, w, d, z = 0] of rings) {
    const row = []
    for (let i = 0; i < n; i++) {
      const a = (TAU * (i - 0.5)) / n
      row.push(V(x + w * Math.sin(a), y, z + d * Math.cos(a)))
    }
    if (last)
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        k.face(c, last[i], last[j], row[j], row[i])
      }
    last = row
  }
}
const ink = 0x291b28
const skins = [0xffbd82, 0xffd2a3, 0xed9d69, 0xbf7448, 0xffb77f]
const styles = [
  0x582924, 0x472431, 0xe5902b, 0x291b28, 0x933c25, 0xffc342, 0x2c2132, 0xb45229, 0x462d25, 0x2b1c20,
  0x78402b, 0xffcb66, 0x803e20, 0x402531, 0x522a21, 0x783d2b, 0x2b2028, 0x973624,
]
const shirts = [
  ...palette,
  0xfff2ae,
  0x73ba27,
  0x0cbdb4,
  0xe92e26,
  0xff771d,
  0x4eacec,
  0x9851da,
  0x1061b9,
  0xf45b9e,
  0x1aad7f,
  0x3072f4,
  0xdf245e,
]

// All guests share these proportions so accessories, the first-person eye
// point and the seated head pivot continue to line up at every scale.
export function portrait(k, { skin, hair, c, cap = false, style = 0, glasses = false }) {
  shape(
    k,
    skin,
    [
      [0.434, 0, 0, 0.025],
      [0.451, 0.071, 0.067, 0.018],
      [0.483, 0.107, 0.107, 0.015],
      [0.531, 0.12, 0.116, 0.012],
      [0.611, 0.114, 0.117, 0.009],
      [0.658, 0.083, 0.075],
      [0.672, 0, 0],
    ],
    10,
  )
  for (const side of [-1, 1]) {
    k.blob(skin, 0.115 * side, 0.535, 0.003, 0.052, 0.067, 0.053)
    k.blob(shade(skin, 0.68), 0.126 * side, 0.535, 0.018, 0.023, 0.039, 0.025)
    k.blob(hair, 0.102 * side, 0.591, -0.001, 0.049, 0.097, 0.095)
    k.box(ink, 0.045 * side, 0.551, 0.122, 0.021, 0.039, 0.011)
    k.box(white, 0.045 * side - 0.002, 0.561, 0.13, 0.01, 0.012, 0.006)
    if (!glasses) {
      k.box(hair, 0.046 * side, 0.587, 0.118, 0.033, 0.009, 0.007, 0, 0, 0.14 * side)
      k.blob(shade(skin, 0.82), side * 0.065, 0.514, 0.105, 0.036, 0.016, 0.011)
    }
    k.box(0x60242a, side * 0.025, 0.488, 0.116, 0.012, 0.012, 0.009)
  }
  k.blob(skin, 0, 0.521, 0.133, 0.046, 0.04, 0.043)
  k.box(0x60242a, 0, 0.481, 0.116, 0.044, 0.012, 0.01)
  if (glasses) {
    k.box(ink, 0, 0.559, 0.131, 0.209, 0.012, 0.01)
    for (const side of [-1, 1]) {
      k.blob(0x14263a, side * 0.05, 0.549, 0.133, 0.096, 0.071, 0.036)
      k.box(0x6eb7c2, side * 0.05 - 0.012, 0.558, 0.15, 0.026, 0.012, 0.007, 0, 0, 0.3)
      k.box(ink, side * 0.102, 0.562, 0.069, 0.011, 0.012, 0.132, side * -0.08)
    }
  }
  shape(k, hair, [
    [0.461, 0, 0, -0.018],
    [0.478, 0.083, 0.065, -0.058],
    [0.52, 0.115, 0.086, -0.05],
    [0.614, 0.132, 0.116, -0.028],
    [0.661, 0.114, 0.095, -0.004],
    [0.688, 0, 0],
  ])
  if (cap) {
    shape(
      k,
      c,
      [
        [0.604, 0.114, 0.114],
        [0.619, 0.14, 0.14],
        [0.683, 0.129, 0.126],
        [0.717, 0.085, 0.086],
        [0.731, 0, 0],
      ],
      10,
    )
    k.blob(shade(c, 0.47), 0, 0.617, 0.112, 0.253, 0.031, 0.211)
    k.blob(c, 0, 0.627, 0.114, 0.258, 0.031, 0.213)
    k.blob(gold, 0, 0.731, 0, 0.042, 0.036, 0.042)
    k.blob(white, 0, 0.665, 0.126, 0.061, 0.062, 0.015)
    k.box(c, 0, 0.664, 0.135, 0.024, 0.023, 0.008, 0, 0, 0.78)
    return
  }
  shape(
    k,
    hair,
    [
      [0.593, 0.114, 0.112],
      [0.628, 0.134, 0.132],
      [0.682, 0.107, 0.111],
      [0.701, 0.054, 0.067],
      [0.704, 0, 0],
    ],
    9,
  )
  for (let j = 0; j < 3; j++) {
    const side = style % 2 ? 1 : -1
    k.blob(
      j === 1 ? shade(hair, 1.23) : hair,
      (0.072 - j * 0.058) * side,
      0.619 + 0.014 * j,
      0.092,
      0.092 + 0.017 * j,
      0.092,
      0.087,
    )
  }
  if (style === 1 || style === 4) {
    k.blob(hair, 0, 0.605, -0.148, 0.137, 0.156, 0.159)
    k.blob(c, 0, 0.574, -0.153, 0.116, 0.068, 0.131)
    k.blob(hair, 0, 0.489, -0.15, 0.13, 0.196, 0.109)
  } else if (style === 2) {
    for (const sign of [-1, 1]) {
      k.blob(hair, sign * 0.094, 0.517, -0.061, 0.112, 0.225, 0.141)
      k.blob(c, sign * 0.124, 0.585, 0.053, 0.045, 0.048, 0.041)
    }
  } else if (style === 3) {
    for (let j = -2; j <= 2; j++) k.blob(hair, j * 0.05, 0.67 - 0.01 * j * j, 0.021, 0.11, 0.134, 0.202)
  }
}

export function outfit(k, { c, skin, style = 0, pack = false, job }) {
  const belt = style === 2 ? 0x95324f : style === 3 ? 0x544567 : 0x29375a
  shape(k, belt, [
    [0.155, 0, 0],
    [0.163, 0.096, 0.078],
    [0.241, 0.096, 0.077],
    [0.25, 0.083, 0.069],
  ])
  shape(k, skin, [
    [0.399, 0.059, 0.059],
    [0.462, 0.055, 0.051],
  ])
  shape(k, c, [
    [0.216, 0.092, 0.079],
    [0.234, 0.109, 0.091],
    [0.326, 0.099, 0.082],
    [0.384, 0.116, 0.082],
    [0.419, 0.089, 0.067],
    [0.43, 0.05, 0.047],
  ])
  shape(k, shade(c, 0.58), [
    [0.216, 0.096, 0.08],
    [0.228, 0.11, 0.093],
  ])
  shape(k, style === 1 ? white : shade(c, 0.55), [
    [0.416, 0.076, 0.062],
    [0.434, 0.057, 0.052],
  ])
  if (style === 1 || style === 4) {
    for (const y of [0.276, 0.336])
      shape(k, white, [
        [y, 0.109, 0.092],
        [y + 0.022, 0.109, 0.092],
      ])
  } else if (style === 2) {
    shape(k, belt, [
      [0.158, 0.126, 0.094],
      [0.25, 0.104, 0.084],
    ])
    k.box(belt, 0, 0.286, 0.08, 0.126, 0.118, 0.019)
    for (const j of [-1, 1]) {
      k.box(belt, j * 0.057, 0.36, 0.073, 0.025, 0.115, 0.022, 0, 0, -0.11 * j)
      k.blob(gold, j * 0.06, 0.324, 0.096, 0.023)
    }
  } else {
    k.box(white, -0.042, 0.36, 0.081, 0.057, 0.036, 0.014)
    k.box(0xffad2d, -0.042, 0.363, 0.09, 0.027, 0.015, 0.006)
  }
  for (const side of [-1, 1]) {
    k.blob(c, side * 0.113, 0.358, 0.002, 0.104, 0.137, 0.141)
    if (pack) k.box(0x532b27, side * 0.075, 0.357, 0.002, 0.025, 0.12, 0.146)
  }
  if (pack) {
    k.box(0x573425, 0, 0.319, -0.099, 0.155, 0.175, 0.098)
    k.blob(0xb96029, 0, 0.345, -0.131, 0.169, 0.172, 0.094)
    k.box(0xda853c, 0, 0.293, -0.156, 0.132, 0.074, 0.048)
    k.box(0xffd785, 0, 0.298, -0.184, 0.044, 0.023, 0.011)
  }
  uniform(k, job)
}

function uniform(k, job) {
  if (job === 15) {
    k.beam(0x994b22, V(0.144, 0.094, 0.314), V(0.139, 0.54, -0.172), 0.028)
    k.box(0xe7a537, 0.144, 0.064, 0.331, 0.21, 0.109, 0.076)
  }
  if (job === 16)
    for (const side of [-1, 1]) k.box(0x542e29, side * 0.069, 0.233, 0.059, 0.056, 0.055, 0.043)
  if (job === 17) for (const side of [-1, 1]) k.blob(gold, 0.102 * side, 0.72, 0, 0.115)
}
export function armShape(k, skin, band = false) {
  k.beam(skin, V(0, 0, 0), V(0, -0.098, 0), 0.064, 0.073, true)
  k.beam(skin, V(0, -0.095, 0), V(0, -0.159, 0.031), 0.061, 0.064, true)
  if (band) k.cyl(white, 0, -0.134, 0.017, 0.036, 0.023, 0.036, 7, -0.4)
  k.blob(skin, 0, -0.163, 0.037, 0.074, 0.079, 0.082)
}
export function legShape(k) {
  k.cyl(0x343656, 0, -0.045, 0, 0.04, 0.117, 0.049, 7)
  k.cyl(white, 0, -0.113, 0, 0.034, 0.056, 0.036, 7)
  k.cyl(0x356199, 0, -0.101, 0, 0.036, 0.011, 0.037, 7)
  k.blob(0x3b2530, 0, -0.154, 0.016, 0.094, 0.082, 0.145)
  k.box(0xffedc9, 0, -0.172, 0.017, 0.088, 0.023, 0.127)
}

// At park-map scale an eye is a single pixel. Keep the same silhouettes,
// clothes, hair and joint pivots, but drop the sub-pixel trim and seams.
function smallGuest(k, { c, skin, hair, cap, glasses, pack, style, job }) {
  const belt = style === 2 ? 0x95324f : style === 3 ? 0x544567 : 0x29375a
  shape(
    k,
    belt,
    [
      [0.158, 0.096, 0.077],
      [0.24, 0.105, 0.084],
    ],
    6,
  )
  shape(
    k,
    c,
    [
      [0.22, 0.11, 0.093],
      [0.345, 0.16, 0.092],
      [0.394, 0.146, 0.088],
      [0.43, 0.065, 0.052],
    ],
    6,
  )
  if (style === 1 || style === 4)
    for (const y of [0.28, 0.34]) k.box(white, 0, y, 0, 0.192, 0.022, 0.166)
  if (style === 2) k.box(belt, 0, 0.28, 0.08, 0.126, 0.116, 0.019)
  if (pack) k.box(0xb96029, 0, 0.31, -0.122, 0.164, 0.179, 0.114)
  shape(
    k,
    skin,
    [
      [0.406, 0.055, 0.056],
      [0.454, 0.077, 0.073, 0.014],
      [0.502, 0.13, 0.123, 0.009],
      [0.62, 0.136, 0.123, 0.009],
    ],
    8,
  )
  k.blob(hair, 0, 0.578, -0.049, 0.277, 0.213, 0.205)
  shape(
    k,
    cap ? c : hair,
    [
      [0.604, 0.143, 0.14],
      [0.663, 0.14, 0.134],
      [cap ? 0.716 : 0.69, 0.088, 0.09],
      [cap ? 0.734 : 0.706, 0, 0],
    ],
    8,
  )
  if (cap) k.box(c, 0, 0.62, 0.127, 0.234, 0.026, 0.169)
  else if (style === 1 || style === 4) k.blob(hair, 0, 0.543, -0.15, 0.135, 0.286, 0.128)
  else if (style === 3) k.blob(hair, 0, 0.659, 0.021, 0.31, 0.149, 0.226)
  for (const x of [-0.045, 0.045])
    if (glasses) k.box(ink, x, 0.55, 0.129, 0.08, 0.057, 0.017)
    else
      k.face(
        ink,
        V(x - 0.013, 0.53, 0.124),
        V(x + 0.013, 0.53, 0.124),
        V(x + 0.013, 0.57, 0.124),
        V(x - 0.013, 0.57, 0.124),
      )
  uniform(k, job)
}

function smallLeg(k) {
  k.box(0x343656, 0, -0.045, 0, 0.076, 0.11, 0.082)
  k.box(white, 0, -0.115, 0, 0.063, 0.055, 0.067)
  k.box(0x3b2530, 0, -0.157, 0.016, 0.085, 0.062, 0.127)
}

export function avatar(f) {
  const root = new T.Group(),
    body = new Kit(),
    face = new Kit().at(0, -0.49, 0)
  const costume = {
    skin: [0xffc08b, 0xc37751, 0xf2a679, 0xe2905a][f.slot % 4],
    hair: styles[f.slot],
    c: f.color,
    cap: true,
    pack: true,
    style: 1,
  }
  portrait(face, costume)
  outfit(body, costume)
  const head = face.mesh()
  head.position.y = 0.49
  root.add(body.mesh(), head)
  const arms = [],
    legs = []
  for (const side of [-1, 1]) {
    const leg = new Kit(),
      arm = new Kit()
    armShape(arm, costume.skin, true)
    legShape(leg)
    const l = leg.mesh(),
      a = arm.mesh()
    l.position.set(side * 0.05, 0.19, 0)
    a.position.set(side * 0.13, 0.363, 0)
    arms.push(a)
    legs.push(l)
    root.add(l, a)
  }
  return { root, head, legs, arms, stride: 0 }
}

function parasol(k, c) {
  k.beam(dark, V(0.129, 0.22, 0.04), V(0.133, 0.953, 0.04), 0.016)
  k.blob(gold, 0.133, 0.959, 0.04, 0.054)
  const point = (i, r, h) =>
    V(0.133 + r * Math.sin((i * TAU) / 10), h, 0.04 + r * Math.cos((i * TAU) / 10))
  for (let i = 0; i < 10; i++) {
    const a = point(i, 0.219, 0.904),
      b = point(i + 1, 0.219, 0.904),
      l = point(i, 0.378, 0.795),
      r = point(i + 1, 0.378, 0.795)
    const panel = i % 2 ? c : shade(c, 1.4)
    k.face(panel, point(i, 0, 0.956), a, b)
    k.face(panel, a, l, r, b)
    k.face(shade(c, 0.58), l, point(i + 0.5, 0.39, 0.754), r)
  }
}

// The head is about 0.26 tiles across. Start fading only when the viewer
// is within arm's reach and finish just before the lens enters the head.
export function guestOpacity(observer, x, floor, z) {
  if (!observer || Math.abs(floor - observer.floor) > 0.72) return 1
  const dx = x - observer.x,
    dz = z - observer.z
  if (dx * dx + dz * dz >= 0.69 ** 2) return 1
  if (observer.descending) {
    const distance = Math.hypot(dx, dz, floor - observer.floor)
    return T.MathUtils.smoothstep(distance, 0.31, 0.69)
  }
  return T.MathUtils.smoothstep(Math.hypot(dx, dz), 0.17, 0.39)
}

export function guests(scene, park) {
  const layers = []
  // Use the guest's distance for the whole outfit. Limb origins can be much
  // closer to the walking camera than the face as the guest strides past.
  let opacity = 1
  function batch(draw, slots = 760) {
    const kit = new Kit()
    const object = draw(kit) || kit.mesh()
    const inst = new T.InstancedMesh(object.geometry, object.material, slots)
    inst.instanceMatrix.setUsage(T.DynamicDrawUsage)
    inst.receiveShadow = object.geometry !== disc
    inst.frustumCulled = false
    inst.count = 0
    const fade =
      object.geometry !== disc && new T.InstancedBufferAttribute(new Float32Array(slots).fill(1), 1)
    if (fade) object.geometry.setAttribute('guestOpacity', fade)
    else inst.userData.noMirror = true
    layers.push(inst)
    scene.add(inst)
    return (m) => {
      if (inst.count === inst.instanceMatrix.count) return
      if (fade && fade.getX(inst.count) !== opacity) {
        fade.setX(inst.count, opacity)
        fade.needsUpdate = true
      }
      inst.setMatrixAt(inst.count++, m)
    }
  }
  const looks = shirts.map((c, i) => ({
    c,
    skin: skins[i % 5],
    hair: styles[i],
    style: i % 5,
    cap: i % 3 === 0 || i >= 15,
    glasses: i === 7 || i === 11,
    pack: i % 4 === 0 && i < 15,
    job: i,
  }))
  const full = {
    bodies: looks.map((look) =>
      batch((k) => {
        portrait(k, look)
        outfit(k, look)
      }),
    ),
    leg: batch(legShape, 1520),
    arms: skins.map((skin, i) => batch((k) => armShape(k, skin, i % 2), 1520)),
  }
  const small = {
    bodies: looks.map((look) => batch((k) => smallGuest(k, look))),
    leg: batch(smallLeg, 1520),
    arms: skins.map((skin) =>
      batch((k) => {
        k.box(skin, 0, -0.089, 0.014, 0.065, 0.199, 0.073)
      }, 1520),
    ),
  }
  const balloons = palette.map((c) => batch((k) => balloon(k, 0.13, 0.22, 0.034, c, 0.8)))
  const umbrellas = palette.map((c) => batch((k) => parasol(k, c)))
  const bag = batch((k) => {
    for (const side of [-1, 1])
      k.beam(white, V(-0.129, 0.211, 0.038), V(-0.144, 0.154, 0.043 + side * 0.04), 0.012)
    k.box(0xdf3822, -0.156, 0.121, 0.048, 0.084, 0.103, 0.139)
    k.box(gold, -0.156, 0.119, 0.048, 0.088, 0.021, 0.145)
  })
  const litter = batch((k) => {
    k.box(0xefe8b2, 0, 0.1, 0, 0.14, 0.046, 0.111)
    k.box(0xdb4028, 0.035, 0.126, 0, 0.041, 0.046, 0.087)
  })
  const shadow = batch(() => new T.Mesh(disc, shadeMaterial))
  const matrix = new T.Matrix4(),
    joint = new T.Matrix4(),
    part = new T.Matrix4(),
    size = V()
  function limb(draw, angle, x, y) {
    joint.makeRotationX(angle).setPosition(x, y, 0)
    draw(part.multiplyMatrices(matrix, joint))
  }
  const jobs = { cleaner: 15, mechanic: 16, host: 17 }
  const projection = new T.Matrix4(),
    frustum = new T.Frustum(),
    bounds = new T.Sphere(),
    position = []
  return (t, walker, multiplayer, camera, viewportHeight, cut, waterLevel) => {
    for (const layer of layers) {
      layer.count = 0
      if (cut) layer.visible = false
    }
    if (cut) return
    const s = typeof park === 'function' ? park() : park
    if (camera) {
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      frustum.setFromProjectionMatrix(projection)
    }
    const clip = projection.elements
    const pixels = camera ? camera.projectionMatrix.elements[5] * viewportHeight * 0.5 : Infinity
    const rain = weather(s).sky === 'rain'
    const passes = multiplayer ? 0 : s.passes?.length || 0
    for (let index = 0; index < s.people.length + passes; index++) {
      const p = index < s.people.length ? s.people[index] : s.passes[index - s.people.length]
      if (index >= s.people.length && !p.queuing) continue
      if (p.wait > 0 || walker?.watch === p.id || walker?.own === p.id) continue
      const next = p.route[0],
        [x, z] = guestPosition(p, position)
      let floor = p.line ? walkHeightAt(s, x, z, p) : pathY(s, p.x, p.z)
      if (next && !p.line) floor += (pathY(s, next[0], next[1]) - floor) * p.u
      const y = floor + 0.081
      if (camera) {
        // Include the silhouette reflected in the lake, even when the real
        // person is above the top of the frame. Balloons need extra headroom.
        bounds.center.set(x, y + 0.49, z)
        bounds.radius = p.balloon ? 0.88 : 0.72
        if (!frustum.intersectsSphere(bounds)) {
          if (waterLevel == null) continue
          bounds.center.y = 2 * waterLevel - bounds.center.y
          if (!frustum.intersectsSphere(bounds)) continue
        }
      }
      opacity = guestOpacity(walker, x, floor, z)
      if (!opacity) continue
      const i = p.job ? jobs[p.job] : p.seed % 15,
        tint = p.seed % 6
      const umbrella = rain && !p.job && y >= 0 && p.seed % 5 < 3 && !p.balloon
      // Two footfalls per stride. Only swing a hand if it's unoccupied.
      const moving = p.queuing ? p.lineMoving : next
      const f = moving ? Math.sin(t * (9.4 + (p.seed % 7) * 0.17) + p.seed) : 0
      const scale = p.job ? 1.06 : 0.86 + (p.seed % 13) * 0.017
      // Clip-space W is the depth for a perspective camera and 1 on the
      // orthographic map. Use projected size to stagger detail changes.
      const depth = clip[3] * x + clip[7] * (y + 0.35) + clip[11] * z + clip[15]
      const { bodies, leg, arms } = pixels * scale < depth * 62 ? small : full
      matrix
        .makeRotationY(p.dir + f * 0.032)
        .scale(size.setScalar(scale))
        .setPosition(x, y + 0.011 * Math.abs(f), z)
      bodies[i](matrix)
      if (p.balloon) balloons[tint](matrix)
      if (umbrella) umbrellas[tint](matrix)
      if (p.souvenir) bag(matrix)
      for (let side = -1; side <= 1; side += 2) {
        limb(leg, side * f * 0.54, side * 0.05, 0.19)
        const busy = side === 1 ? p.balloon || umbrella || i === 15 : p.souvenir
        limb(arms[i % 5], busy ? 0 : -side * f * 0.51, side * 0.126, 0.363)
      }
      shadow(matrix.makeScale(0.394, 1, 0.299).setPosition(x + 0.041, y + 0.008, z + 0.018))
    }
    opacity = 1
    for (const [x, z] of s.litter) litter(matrix.identity().setPosition(x, height(s, x, z), z))
    for (const layer of layers) {
      layer.visible = layer.count > 0
      if (layer.count) {
        layer.instanceMatrix.clearUpdateRanges()
        layer.instanceMatrix.addUpdateRange(0, layer.count * 16)
        layer.instanceMatrix.needsUpdate = true
      }
    }
  }
}
