import { Kit, V, T, palette, white, dark, gold, shade, balloon, lit } from './kit.js'
import { weather, height, pathY, TAU } from './park.js'
import { shadeMaterial } from './world.js'
import { surface } from './lighting.js'
import { compactGuests, seatedLimb, shareGuestVertices, shin, thigh } from './compactGuests.js'
import { guestPosition, walkHeightAt } from './walk.js'

// Each ring is [height, half width, half depth, z, band colour, x offset].
// A zero-width end is a single tip. Bands share a profile so hems, collars
// and the stripes on a sock meet without overlapping the cloth underneath.
function shape(k, c, rings, n = 8, x = 0) {
  let last
  for (const [y, w, d, z = 0, dye = c, dx = 0] of rings) {
    const row = []
    for (let i = 0; i < (w ? n : 1); i++) {
      const a = (TAU * (i - 0.5)) / n
      row.push(V(x + dx + w * Math.sin(a), y, z + d * Math.cos(a)))
    }
    if (last)
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        if (last.length === 1) k.face(dye, last[0], row[j], row[i])
        else if (row.length === 1) k.face(dye, last[i], last[j], row[0])
        else k.face(dye, last[i], last[j], row[j], row[i])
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

// Sewn crown, contrasting underbill and a continuous curved front edge.
function baseballCap(k, c) {
  const trim = shade(c, 0.52)
  shape(
    k,
    c,
    [
      [0.597, 0.114, 0.119],
      [0.609, 0.143, 0.144, 0, trim],
      [0.628, 0.142, 0.145, 0, shade(c, 0.8)],
      [0.681, 0.131, 0.136],
      [0.714, 0.091, 0.094],
      [0.733, 0, 0],
    ],
    10,
  )
  const seam = shade(c, 1.28)
  for (const side of [-1, 1]) {
    k.face(
      seam,
      V(0.044 * side, 0.63, 0.138),
      V(0.051 * side, 0.63, 0.134),
      V(0.039 * side, 0.682, 0.13),
      V(0.033 * side, 0.682, 0.13),
    )
    k.face(
      seam,
      V(0.039 * side, 0.682, 0.13),
      V(0.025 * side, 0.715, 0.09),
      V(0.019 * side, 0.715, 0.09),
      V(0.033 * side, 0.682, 0.13),
    )
  }
  let last
  for (const u of [-1, -0.83, -0.43, 0, 0.43, 0.83, 1]) {
    const x = 0.119 * u,
      y = 0.628 - u * u * 0.016
    const z = 0.221 - 0.051 * u * u - (Math.abs(u) === 1 ? 0.023 : 0)
    const row = [V(x, y, 0.061), V(x, y - 0.008, z), V(x, y - 0.019, z), V(x, y - 0.011, 0.061)]
    if (last) {
      for (let i = 0; i < 3; i++) {
        k.face([c, seam, trim][i], last[i], last[i + 1], row[i + 1], row[i])
      }
    }
    if (Math.abs(u) === 1) k.face(trim, ...row)
    last = row
  }
  k.cyl(gold, 0, 0.731, 0, 0.02, 0.013, 0.014, 6)
  // Two diamond patches tilt with the front panel.
  for (const [radius, z, dye] of [
    [0.032, 0.134, white],
    [0.015, 0.137, trim],
  ]) {
    k.face(
      dye,
      V(-radius, 0.662, z),
      V(0, 0.662 - radius, z + radius * 0.17),
      V(radius, 0.662, z),
      V(0, 0.662 + radius, z - radius * 0.17),
    )
  }
}

function hairdo(k, hair, c, cap, style) {
  const dark = shade(hair, 0.58),
    shine = shade(hair, 1.48)
  const bob = style === 2 && !cap
  // The lower hairline wraps around the neck. Close off the scalp only
  // where it is exposed. The crown of a hat already covers it.
  const crown = [
    [bob ? 0.423 : 0.468, 0, 0, -0.049],
    [bob ? 0.434 : 0.495, bob ? 0.148 : 0.103, 0.079, -0.062, dark],
    [0.55, bob ? 0.155 : 0.13, 0.094, -0.05],
    [0.613, 0.136, 0.115, -0.026],
  ]
  if (!cap) crown.push([0.651, 0.139, 0.134], [0.693, 0.11, 0.109], [0.714, 0, 0, -0.012])
  shape(k, hair, crown)
  for (const side of [-1, 1]) {
    shape(
      k,
      hair,
      [
        [bob ? 0.446 : 0.548, 0, 0, 0.049],
        [0.575, bob ? 0.036 : 0.021, 0.053, 0.022],
        [0.618, cap ? 0.013 : 0.032, cap ? 0.055 : 0.083, 0.012],
      ],
      5,
      side * 0.106,
    )
  }
  if (cap) return baseballCap(k, c)
  if (style === 3) {
    // A rounded crown of curls with a lower fringe at the temples.
    for (let i = -2; i <= 2; i++) {
      const y = 0.668 - 0.011 * i * i
      shape(
        k,
        i % 2 ? hair : shine,
        [
          [y - 0.069, 0, 0, 0.098],
          [y - 0.039, 0.051, 0.069, 0.055],
          [y + 0.023, 0.057, 0.088, 0.041],
          [y + 0.061, 0, 0, 0.021],
        ],
        6,
        0.052 * i,
      )
    }
    return
  }

  // Taper the fringe into an off-centre part. The offset moves toward the
  // part at the roots and in the opposite direction at the tips.
  const side = style % 2 ? 1 : -1
  for (let i = -1; i <= 1; i++) {
    shape(
      k,
      i === 0 ? shine : hair,
      [
        [0.599 - 0.012 * i, 0, 0, 0.102 - 0.034 * i * i, hair, side * 0.022],
        [0.63, 0.048, 0.052, 0.105 - 0.036 * i * i],
        [0.672, 0.055, 0.061, 0.082 - 0.028 * i * i, hair, -0.029 * side],
        [0.708 - 0.009 * i * i, 0, 0, 0.031, hair, -0.048 * side],
      ],
      6,
      (0.021 + i * 0.062) * side,
    )
  }
  if (style === 1) {
    shape(
      k,
      hair,
      [
        [0.387, 0, 0, -0.224],
        [0.434, 0.043, 0.044, -0.191],
        [0.521, 0.058, 0.047, -0.181, shine],
        [0.574, 0.037, 0.048, -0.167],
        [0.6, 0.062, 0.066, -0.157, c],
        [0.642, 0.073, 0.063, -0.151],
        [0.695, 0, 0, -0.121],
      ],
      7,
    )
  } else if (bob) {
    for (const sign of [-1, 1])
      k.box(c, sign * 0.109, 0.612, 0.081, 0.054, 0.023, 0.022, 0.76 * sign, 0, 0.24 * sign)
  } else if (style === 4) {
    for (const sign of [-1, 1]) {
      shape(
        k,
        hair,
        [
          [0.451, 0, 0, -0.11, hair, 0.061 * sign],
          [0.505, 0.048, 0.045, -0.104, hair, 0.047 * sign],
          [0.552, 0.039, 0.039, -0.09, shine, 0.023 * sign],
          [0.578, 0.048, 0.044, -0.082, c, 0.012 * sign],
          [0.634, 0, 0, -0.063],
        ],
        6,
        sign * 0.116,
      )
    }
  }
}

// All guests share these proportions so accessories, the first-person eye
// point and the seated head pivot continue to line up at every scale.
export function portrait(k, { skin, hair, c, cap = false, style = 0, glasses = false }) {
  shape(k, skin, [
    [0.434, 0, 0, 0.025],
    [0.451, 0.071, 0.067, 0.018],
    [0.485, 0.109, 0.108, 0.015],
    [0.531, 0.122, 0.116, 0.012],
    [0.61, 0.118, 0.119, 0.009],
    [0.652, 0.094, 0.086],
    [0.667, 0, 0],
  ])
  const rosy = new T.Color(skin).lerp(new T.Color(0xb62334), 0.3).getHex()
  for (const side of [-1, 1]) {
    shape(
      k,
      skin,
      [
        [0.503, 0, 0],
        [0.522, 0.026, 0.024, 0.007],
        [0.549, 0.03, 0.03],
        [0.572, 0, 0],
      ],
      6,
      0.119 * side,
    )
    k.box(rosy, 0.133 * side, 0.535, 0.02, 0.017, 0.026, 0.006, 0.66 * side)
    if (!glasses) {
      k.box(ink, 0.045 * side, 0.551, 0.12, 0.024, 0.04, 0.012, 0.22 * side)
      k.box(white, 0.045 * side - 0.004, 0.56, 0.127, 0.011, 0.012, 0.005, 0.22 * side)
      k.box(
        shade(hair, 0.43),
        0.046 * side,
        0.585,
        0.118,
        0.035,
        0.009,
        0.009,
        0.21 * side,
        0,
        -0.09 * side,
      )
      k.box(rosy, side * 0.065, 0.517, 0.099, 0.032, 0.012, 0.006, 0.79 * side)
    } else {
      k.box(ink, side * 0.102, 0.562, 0.069, 0.012, 0.013, 0.132, side * -0.08)
      k.box(ink, side * 0.05, 0.551, 0.13, 0.097, 0.058, 0.015, 0.18 * side)
      k.box(0x123956, side * 0.051, 0.549, 0.14, 0.077, 0.04, 0.01, 0.18 * side)
      k.box(0x95e0da, side * 0.051 - 0.01, 0.553, 0.147, 0.031, 0.009, 0.005, 0.18 * side, 0, 0.8)
    }
  }
  if (glasses) k.box(ink, 0, 0.559, 0.131, 0.061, 0.013, 0.021)
  // Modelled bridge and small self-shaded underside of the nose.
  shape(
    k,
    skin,
    [
      [0.503, 0, 0, 0.113],
      [0.514, 0.02, 0.021, 0.126, shade(skin, 0.74)],
      [0.526, 0.017, 0.022, 0.124],
      [0.545, 0, 0, 0.117],
    ],
    6,
  )
  const smile = style === 0 || style === 4
  for (const side of [-1, 1])
    k.box(0x632133, 0.024 * side, 0.489, 0.115, 0.018, 0.01, 0.007, 0, 0, side * 0.51)
  k.box(0x632133, 0, 0.483, 0.113, 0.04, smile ? 0.02 : 0.011, 0.011)
  if (smile) k.box(white, 0, 0.488, 0.12, 0.034, 0.008, 0.005)
  hairdo(k, hair, c, cap, style)
}

export function outfit(k, { c, skin, style = 0, pack = false, job }) {
  const belt = style === 2 ? 0x95324f : style === 3 ? 0x544567 : 0x29375a
  const trim = shade(c, 0.46)
  const striped = style === 1 || style === 4
  shape(k, belt, [
    [0.155, 0, 0],
    [0.163, style === 2 ? 0.123 : 0.096, 0.078],
    [0.241, 0.095, 0.077],
  ])
  shape(
    k,
    skin,
    [
      [0.399, 0.059, 0.059],
      [0.462, 0.055, 0.051],
    ],
    6,
  )
  const torso = [
    [0.216, 0.092, 0.079],
    [0.234, 0.109, 0.091, 0, trim],
  ]
  if (striped) {
    torso.push(
      [0.273, 0.106, 0.087],
      [0.298, 0.105, 0.086, 0, white],
      [0.332, 0.107, 0.088],
      [0.354, 0.111, 0.089, 0, white],
    )
  }
  torso.push(
    [0.384, 0.116, 0.082],
    [0.419, 0.089, 0.067],
    [0.432, 0.051, 0.049, 0, striped ? white : trim],
  )
  shape(k, c, torso)

  if (style === 2) {
    // Dungarees with two stitched braces and a kangaroo pocket.
    k.box(belt, 0, 0.282, 0.079, 0.139, 0.12, 0.022)
    k.box(shade(belt, 1.56), 0, 0.274, 0.094, 0.09, 0.047, 0.013)
    k.box(white, 0.026, 0.291, 0.102, 0.018, 0.013, 0.006)
    for (const j of [-1, 1]) {
      k.box(belt, j * 0.057, 0.36, 0.073, 0.025, 0.115, 0.022, 0, 0, -0.11 * j)
      k.box(gold, j * 0.055, 0.331, 0.094, 0.016, 0.016, 0.008)
      if (!pack) k.box(belt, j * 0.057, 0.328, -0.073, 0.025, 0.18, 0.022)
    }
  } else if (style === 3) {
    // A warm-up shirt with two contrasting chevrons.
    for (const j of [-1, 1]) {
      for (const [y, color] of [
        [0.339, white],
        [0.306, trim],
      ]) {
        k.face(
          color,
          V(0, y, 0.088),
          V(0.089 * j, y + 0.036, 0.062),
          V(0.091 * j, y + 0.056, 0.06),
          V(0, y + 0.02, 0.088),
        )
      }
    }
  } else if (!striped) {
    for (const j of [-1, 1]) {
      k.face(
        white,
        V(0, 0.373, 0.084),
        V(j * 0.044, 0.383, 0.092),
        V(j * 0.056, 0.42, 0.064),
        V(j * 0.016, 0.408, 0.081),
      )
    }
    k.box(trim, 0, 0.308, 0.083, 0.012, 0.144, 0.013)
    for (const y of [0.27, 0.319, 0.368]) k.box(gold, 0, y, 0.093, 0.011, 0.011, 0.007)
    k.box(white, -0.045, 0.36, 0.079, 0.045, 0.028, 0.014)
    k.box(0xff9222, -0.045, 0.363, 0.087, 0.024, 0.013, 0.005)
  }
  for (const side of [-1, 1]) {
    shape(
      k,
      c,
      [
        [0.291, 0, 0],
        [0.3, 0.047, 0.057, 0, trim],
        [0.316, 0.049, 0.06, 0, striped ? trim : white],
        [0.368, 0.056, 0.073, 0, c, -side * 0.01],
        [0.414, 0, 0, 0, c, -side * 0.04],
      ],
      6,
      side * 0.126,
    )
    if (pack) {
      k.box(0x532b27, side * 0.078, 0.352, 0, 0.025, 0.138, 0.158)
      k.box(gold, side * 0.078, 0.342, 0.083, 0.029, 0.016, 0.011)
    }
  }
  if (pack) {
    shape(k, 0xb96029, [
      [0.223, 0, 0, -0.105],
      [0.236, 0.088, 0.056, -0.112, 0x743720],
      [0.343, 0.096, 0.068, -0.11],
      [0.357, 0.097, 0.071, -0.108, 0x743720],
      [0.398, 0.075, 0.063, -0.098],
      [0.412, 0, 0, -0.095],
    ])
    k.box(0xe39037, 0, 0.278, -0.163, 0.124, 0.067, 0.044)
    k.box(0x7c3c25, 0, 0.289, -0.187, 0.107, 0.01, 0.008)
    k.box(gold, 0.036, 0.276, -0.192, 0.013, 0.026, 0.009)
    k.box(white, 0, 0.357, -0.174, 0.032, 0.032, 0.01, 0, 0, 0.785)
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
  const arm = [
    [-0.201, 0, 0, 0.044],
    [-0.185, 0.034, 0.034, 0.04],
    [-0.157, 0.039, 0.039, 0.034],
    [-0.141, 0.031, 0.033, 0.023],
  ]
  if (band) arm.push([-0.119, 0.033, 0.035, 0.016, white])
  arm.push([-0.086, 0.031, 0.037, 0], [-0.014, 0.022, 0.026, 0])
  shape(k, skin, arm, 6)
  shape(
    k,
    skin,
    [
      [-0.18, 0, 0, 0.062],
      [-0.159, 0.017, 0.022, 0.063],
      [-0.143, 0, 0, 0.047],
    ],
    5,
  )
}
export function legShape(k) {
  lowerLeg(k, 0.19, [[0.011, 0.051, 0.053]])
}
// A sneaker with a flat floor, raised leather heel, cream toecap and
// inset tongue. Each row connects directly to the next around the foot.
// The trouser rows above the sock close the leg of a walker or a rider.
function lowerLeg(k, length, trousers) {
  const rows = [
    [0, 0, 0, 0.019],
    [0, 0.047, 0.082, 0.019],
    [0.02, 0.049, 0.084, 0.019, 0xffebb9],
    [0.039, 0.049, 0.08, 0.017, 0x322137],
    [0.047, 0.044, 0.078, 0.016, white],
    [0.066, 0.04, 0.045, 0, 0x944028],
    [0.07, 0.034, 0.037, 0, 0x322137],
    [0.085, 0.035, 0.037, 0, white],
    [0.096, 0.036, 0.038, 0, 0x3174ad],
    [0.113, 0.036, 0.038, 0, white],
    [0.119, 0.045, 0.045, 0, 0x242343],
  ].map(([y, ...row]) => [y - length, ...row])
  shape(k, 0x343656, [...rows, ...trousers], 6)
  k.face(
    white,
    V(-0.021, 0.047 - length, 0.088),
    V(0.021, 0.047 - length, 0.088),
    V(0.019, 0.056 - length, 0.068),
    V(-0.019, 0.056 - length, 0.068),
  )
  k.face(
    white,
    V(-0.017, 0.06 - length, 0.059),
    V(0.017, 0.06 - length, 0.059),
    V(0.015, 0.064 - length, 0.048),
    V(-0.015, 0.064 - length, 0.048),
  )
}
// Seated legs are cut at the knee. The rounded end of the thigh covers the
// joint, so one pair of parts can sit, dangle, straddle or tuck up.
function thighShape(k) {
  shape(
    k,
    0x343656,
    [
      [-thigh - 0.044, 0, 0],
      [-thigh - 0.032, 0.033, 0.033],
      [-thigh, 0.047, 0.047],
      [0.02, 0.051, 0.053],
      [0.044, 0, 0],
    ],
    6,
  )
}
function shinShape(k) {
  lowerLeg(k, shin, [[0.012, 0.043, 0.043]])
}

const guestSurface = surface(lit.clone(), 'paint', true)
// The contact shader draws and feathers the circle inside this square.
const footprint = new T.PlaneGeometry().rotateX(-Math.PI / 2)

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
  const head = face.mesh(guestSurface)
  head.position.y = 0.49
  root.add(body.mesh(guestSurface), head)
  const arms = [],
    legs = []
  for (const side of [-1, 1]) {
    const leg = new Kit(),
      arm = new Kit()
    armShape(arm, costume.skin, true)
    legShape(leg)
    const l = leg.mesh(guestSurface),
      a = arm.mesh(guestSurface)
    l.position.set(side * 0.05, 0.19, 0)
    a.position.set(side * 0.13, 0.363, 0)
    arms.push(a)
    legs.push(l)
    root.add(l, a)
  }
  // Joints for a ride, in the same order as the two walking legs.
  const seated = [-1, 1].map((side) =>
    [thighShape, shinShape].map((draw) => {
      const kit = new Kit()
      draw(kit)
      const mesh = kit.mesh(guestSurface)
      mesh.matrixAutoUpdate = mesh.visible = false
      root.add(mesh)
      return { mesh, side, part: draw === thighShape ? 'thigh' : 'shin' }
    }),
  )
  return { root, head, legs, arms, seated: seated.flat(), stride: 0 }
}

// Friends sit in the same poses as the crowd, or swing their limbs on foot.
export function poseAvatar({ legs, arms, seated }, swing, seat, seed, t) {
  for (const { mesh, side, part } of seated) {
    mesh.visible = !!seat
    if (seat) seatedLimb(mesh.matrix, seat.pose, part, side)
  }
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1
    legs[i].visible = !seat
    legs[i].rotation.x = -side * swing
    arms[i].matrixAutoUpdate = !seat
    if (seat)
      seatedLimb(arms[i].matrix, seat.pose, 'arm', side, handsUp(seat.raised, seed, side, t), seat.mate)
    else arms[i].rotation.x = side * swing * 0.74
  }
}

// Every rider stops at a different height, just short of full stretch, with a
// small wave of their own timed by the park's clock.
export function handsUp(raised, seed, side, t) {
  if (!raised) return 0
  const reach = 0.97 - 0.021 * ((seed * 3 + (side > 0 ? 2 : 0)) % 5)
  const wave = 0.028 * Math.sin(t * (8.3 + (seed % 4) * 0.9) + seed * 2.4 + side)
  return raised * (reach + wave)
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
    const object = draw(kit, slots) || shareGuestVertices(kit.mesh(guestSurface))
    const inst = new T.InstancedMesh(object.geometry, object.material, slots)
    inst.instanceMatrix.setUsage(T.DynamicDrawUsage)
    inst.receiveShadow = object.geometry !== footprint
    inst.frustumCulled = false
    inst.count = 0
    const fade = inst.receiveShadow && new T.InstancedBufferAttribute(new Float32Array(slots).fill(1), 1)
    if (fade) object.geometry.setAttribute('guestOpacity', fade)
    else inst.userData.noMirror = true
    layers.push(inst)
    scene.add(inst)
    const pose = object.geometry.attributes.guestPose
    return (m, look, stride, left, right) => {
      if (inst.count === inst.instanceMatrix.count) return
      if (fade && fade.getX(inst.count) !== opacity) {
        fade.setX(inst.count, opacity)
        fade.needsUpdate = true
      }
      if (pose) pose.setXYZW(inst.count, look, stride, left, right)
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
    thigh: batch(thighShape, 1520),
    shin: batch(shinShape, 1520),
    arms: skins.map((skin, i) => batch((k) => armShape(k, skin, i % 2), 1520)),
  }
  const small = batch((k, slots) => compactGuests(k, looks, slots))
  const distant = batch((k, slots) => compactGuests(k, looks, slots, true))
  const tools = [15, 16, 17].map((job) => batch((k) => uniform(k, job)))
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
  const shadow = batch(() => new T.Mesh(footprint, shadeMaterial))
  const matrix = new T.Matrix4(),
    joint = new T.Matrix4(),
    part = new T.Matrix4(),
    size = V()
  function limb(draw, angle, x, y) {
    joint.makeRotationX(angle).setPosition(x, y, 0)
    draw(part.multiplyMatrices(matrix, joint))
  }
  function sit(draw, pose, name, side, raised, mate) {
    draw(part.multiplyMatrices(matrix, seatedLimb(joint, pose, name, side, raised, mate)))
  }
  const jobs = { cleaner: 15, mechanic: 16, host: 17 }
  const projection = new T.Matrix4(),
    frustum = new T.Frustum(),
    bounds = new T.Sphere(),
    position = []
  return (
    t,
    walker,
    multiplayer,
    camera,
    viewportHeight,
    cut,
    waterLevel,
    lowPower,
    occupied,
    onBoard,
  ) => {
    for (const layer of layers) {
      layer.count = 0
      if (cut) layer.visible = false
    }
    if (cut && !occupied?.size) return
    const s = typeof park === 'function' ? park() : park
    if (camera) {
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      frustum.setFromProjectionMatrix(projection)
    }
    const clip = projection.elements
    const pixels = camera ? camera.projectionMatrix.elements[5] * viewportHeight * 0.5 : Infinity
    const detail = lowPower ? 100 : 76
    const rain = weather(s).sky === 'rain'
    const passes = multiplayer ? 0 : s.passes?.length || 0
    for (let index = 0; index < s.people.length + passes; index++) {
      const p = index < s.people.length ? s.people[index] : s.passes[index - s.people.length]
      if (p.seated) {
        const seat = occupied?.get(p.id)
        if (!seat) continue
        matrix.copy(seat.matrix)
        const scale = seat.scale
        bounds.center.set(0, 0.42, 0).applyMatrix4(matrix)
        bounds.radius = 0.42 * scale
        if (cut && bounds.center.y >= 0) continue
        if (camera && !frustum.intersectsSphere(bounds)) {
          if (waterLevel == null) continue
          bounds.center.y = 2 * waterLevel - bounds.center.y
          if (!frustum.intersectsSphere(bounds)) continue
          bounds.center.y = 2 * waterLevel - bounds.center.y
        }
        const { x, y, z } = bounds.center
        // Only hide the viewer's own head, or a head touching the preview lens.
        if (onBoard && (p.id === onBoard || camera.position.distanceToSquared(bounds.center) < 0.047))
          continue
        const depth = clip[3] * x + clip[7] * y + clip[11] * z + clip[15]
        const i = p.seed % 15
        opacity = 1
        const { pose, raised, mate } = seat
        const left = handsUp(raised, p.seed, -1, t),
          right = handsUp(raised, p.seed, 1, t)
        if (pixels * scale < depth * detail) {
          const draw = pixels * scale < depth * 28 ? distant : small
          draw(matrix, i, pose.code + mate / 4, left, right)
        } else {
          full.bodies[i](matrix)
          for (let side = -1; side <= 1; side += 2) {
            sit(full.thigh, pose, 'thigh', side)
            sit(full.shin, pose, 'shin', side)
            sit(full.arms[i % 5], pose, 'arm', side, side < 0 ? left : right, mate)
          }
        }
        continue
      }
      if (cut) continue
      if (index >= s.people.length && !p.queuing) continue
      if (p.wait > 0 || walker?.watch === p.id || walker?.own === p.id) continue
      const next = p.route[0]
      guestPosition(p, position)
      const x = position[0],
        z = position[1]
      let floor = p.line ? walkHeightAt(s, x, z, p) : pathY(s, p.x, p.z)
      if (next && !p.line) floor += (pathY(s, next[0], next[1]) - floor) * p.u
      const y = floor + 0.081
      const scale = p.job ? 1.06 : 0.86 + (p.seed % 13) * 0.017
      const umbrella = rain && !p.job && y >= 0 && p.seed % 5 < 3 && !p.balloon
      if (camera) {
        // Include the silhouette reflected in the lake, even when the real
        // person is above the top of the frame. Give the umbrella canopy,
        // a balloon and the forward tip of the cleaner's broom extra room.
        bounds.center.set(x, y + (p.balloon ? 0.63 : umbrella ? 0.49 : 0.38) * scale, z)
        const radius = p.balloon ? 0.75 : umbrella ? 0.68 : p.job === 'cleaner' ? 0.6 : 0.5
        bounds.radius = radius * scale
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
      // Two footfalls per stride. Only swing a hand if it's unoccupied.
      const moving = p.queuing ? p.lineMoving : next
      const f = moving ? Math.sin(t * (9.4 + (p.seed % 7) * 0.17) + p.seed) : 0
      // Clip-space W is the depth for a perspective camera and 1 on the
      // orthographic map. Use projected size to stagger detail changes.
      const depth = clip[3] * x + clip[7] * (y + 0.35) + clip[11] * z + clip[15]
      matrix
        .makeRotationY(p.dir + f * 0.032)
        .scale(size.setScalar(scale))
        .setPosition(x, y + 0.011 * Math.abs(f), z)
      const left = !p.souvenir,
        right = !p.balloon && !umbrella && i !== 15
      if (pixels * scale < depth * detail) {
        const draw = pixels * scale < depth * 28 ? distant : small
        draw(matrix, i, f, Number(left), Number(right))
        if (p.job) tools[i - 15](matrix)
      } else {
        full.bodies[i](matrix)
        for (let side = -1; side <= 1; side += 2) {
          limb(full.leg, side * f * 0.54, side * 0.05, 0.19)
          const free = side < 0 ? left : right
          limb(full.arms[i % 5], free ? -side * f * 0.51 : 0, side * 0.126, 0.363)
        }
      }
      if (p.balloon) balloons[tint](matrix)
      if (umbrella) umbrellas[tint](matrix)
      if (p.souvenir) bag(matrix)
      shadow(matrix.makeScale(0.394, 1, 0.299).setPosition(x + 0.041, y + 0.008, z + 0.018))
    }
    opacity = 1
    if (!cut) for (const [x, z] of s.litter) litter(matrix.identity().setPosition(x, height(s, x, z), z))
    for (const layer of layers) {
      layer.visible = layer.count > 0
      if (layer.count) {
        layer.instanceMatrix.clearUpdateRanges()
        layer.instanceMatrix.addUpdateRange(0, layer.count * 16)
        layer.instanceMatrix.needsUpdate = true
        const pose = layer.geometry.attributes.guestPose
        if (pose) {
          pose.clearUpdateRanges()
          pose.addUpdateRange(0, layer.count * 4)
          pose.needsUpdate = true
        }
      }
    }
  }
}
