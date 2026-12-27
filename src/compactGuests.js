import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { T, V, white, lit } from './kit.js'
import { surface } from './lighting.js'

// How a guest sits, in the guest's own frame so it banks and swings with the
// seat. Angles are in radians from a limb hanging straight down: a negative
// hip or reach goes forward, a positive shin tucks the feet back. Knees turn
// out by `turn` and shoes by `toes`. `hands` lean out from the body, for the
// hands at -x and +x. The full model and both map models read this one table.
export const poses = {
  // Feet on the floor of a car, cup, cabin or coach, hands on the bar or lap.
  bench: { hip: -1.42, shin: 0.08, turn: 0.07, toes: 0.07, stance: 0.05, reach: -1.12, hands: [0, 0] },
  // Shins hanging clear of a chair with nothing underneath.
  dangle: {
    hip: -1.36,
    shin: -0.16,
    turn: 0.05,
    toes: 0.12,
    stance: 0.052,
    reach: -1.24,
    hands: [0, 0],
  },
  // A leg down each flank of the horse. The pole stands on the rider's +x side.
  astride: {
    hip: -1.18,
    shin: 0.1,
    turn: 1.12,
    toes: 0.2,
    stance: 0.075,
    reach: -1.2,
    hands: [-0.24, 0.3],
  },
  // Low in the log with the knees up and the feet out in front.
  log: {
    hip: -1.92,
    shin: -0.5,
    turn: 0.04,
    toes: 0.04,
    stance: 0.048,
    reach: -1.3,
    hands: [-0.05, -0.05],
  },
}
// The pose attribute holds a walking stride in [-1,1], or a seated pose from 2.
// A quarter above or below the whole number marks a neighbour at +x or -x.
Object.values(poses).forEach((pose, i) => (pose.code = 2 + i))
export const thigh = 0.125,
  shin = 0.134
// Arms straight up, tipped forward and out to clear a cap. They have to grow to
// show above such a big head. Two riders sharing a bench keep the inner arms
// upright and stagger them front to back, instead of into each other's faces.
export const raisedArm = {
  angle: -2.9,
  lean: 0.2,
  inner: 0.03,
  stagger: 0.13,
  stretch: 0.85,
  lift: 0.04,
  out: 0.016,
}

const turned = new T.Euler()
// Place one limb of a seated guest. `raised` runs from the bar to overhead and
// `mate` is the side a neighbour sits on, or 0.
export function seatedLimb(matrix, pose, part, side, raised = 0, mate = 0) {
  if (part === 'arm') {
    const mix = T.MathUtils.lerp
    const inner = side === mate
    const angle = raisedArm.angle + (inner ? raisedArm.stagger * mate : 0)
    const lean = mix(pose.hands[side < 0 ? 0 : 1], inner ? raisedArm.inner : raisedArm.lean, raised)
    turned.set(mix(pose.reach, angle, raised), 0, side * lean, 'XYZ')
    matrix.makeRotationFromEuler(turned)
    matrix.setPosition(side * (0.126 + raisedArm.out * raised), 0.363 + raisedArm.lift * raised, 0)
    const e = matrix.elements,
      long = 1 + raisedArm.stretch * raised
    for (let i = 4; i < 7; i++) e[i] *= long
    return matrix
  }
  matrix.makeRotationFromEuler(turned.set(pose.hip, side * pose.turn, 0, 'YXZ'))
  matrix.setPosition(side * pose.stance, 0.19, 0)
  if (part === 'thigh') return matrix
  // Local +Y runs back up the thigh, from the knee to the hip.
  const e = matrix.elements
  const x = side * pose.stance - thigh * e[4],
    y = 0.19 - thigh * e[5],
    z = -thigh * e[6]
  matrix.makeRotationFromEuler(turned.set(pose.shin, side * pose.toes, 0, 'YXZ'))
  return matrix.setPosition(x, y, z)
}

// The map uses a single rig for every outfit. Each column is a tint and a
// visibility flag. Negative part numbers mark optional pieces of that outfit.
const shirt = 1,
  skin = 2,
  hair = 3,
  belt = 4,
  hat = 5,
  stripe = 6,
  pack = 7,
  specs = 8
const columns = specs
function costume({ c, skin, hair, style, cap, pack, glasses }) {
  const dye = (color, enabled = true) => {
    const { r, g, b } = new T.Color(color)
    return new T.Vector4(r, g, b, Number(enabled))
  }
  const striped = style === 1 || style === 4
  return [
    dye(c),
    dye(skin),
    dye(hair, !cap && striped),
    dye(style === 2 ? 0x95324f : style === 3 ? 0x544567 : 0x29375a, style === 2),
    dye(cap ? c : hair, cap),
    dye(white, striped),
    dye(0xb96029, pack),
    dye(0x291b28, glasses),
  ]
}

const float = (n) => n.toFixed(4)
// The same joints as seatedLimb. The nearer map model bends at a mitred ring
// halfway down the leg. The distant one has five corners per leg: fold them
// into the wedge between the knee, the toes and the hip.
const seatedRig = (distant) => `
  int row = 2 * (int(guestPose.y + .5) - 2);
  vec4 leg = guestSeats[row], hand = guestSeats[row + 1];
  joint = position;
  if (arm) {
    float raised = side < 0. ? guestPose.z : guestPose.w;
    float mate = 4. * (guestPose.y - floor(guestPose.y + .5));
    bool inner = side == mate;
    float up = ${float(raisedArm.angle)} + (inner ? ${float(raisedArm.stagger)} * mate : 0.);
    float lean = inner ? ${float(raisedArm.inner)} : ${float(raisedArm.lean)};
    lean = mix(side < 0. ? hand.y : hand.z, lean, raised);
    limb = pitched(mix(hand.x, up, raised)) * rolled(side * lean);
    joint -= vec3(side * .126, .363, 0.);
    joint.y *= 1. + ${float(raisedArm.stretch)} * raised;
    pivot = vec3(side * (.126 + ${float(raisedArm.out)} * raised), .363 + ${float(raisedArm.lift)} * raised, 0.);
  } else if (side != 0.) {
    mat3 upper = headed(side * leg.z) * pitched(leg.x);
    mat3 knee = headed(side * .5 * (leg.z + hand.w)) * pitched(.5 * (leg.x + leg.y));
    mat3 lower = headed(side * hand.w) * pitched(leg.y);
    float mitre = 1. / cos(.5 * (leg.x - leg.y));
    pivot = vec3(side * leg.w, .19, 0.);
    vec3 bend = pivot - ${float(thigh)} * upper[1];
    joint.x -= side * .05;
    ${
      distant
        ? `if (position.y > .1) {
      limb = knee;
      pivot = bend;
      joint.yz = vec2(0., .042 * mitre);
    } else if (position.z > 0.) {
      limb = lower;
      pivot = bend;
      joint.yz = vec2(-${float(shin)}, .08);
    } else {
      limb = upper;
      joint.yz = vec2(0.);
    }`
        : `if (position.y > ${float(knee + 0.001)}) {
      limb = upper;
      joint.y = 0.;
    } else if (position.y > ${float(knee - 0.001)}) {
      limb = knee;
      pivot = bend;
      joint.yz = vec2(0., joint.z * mitre);
    } else {
      limb = lower;
      pivot = bend;
      joint.y = (joint.y - ${float(knee)}) * ${float(shin / knee)};
    }`
    }
  }`
const knee = 0.1
const seats = Object.values(poses).flatMap(({ hip, shin, turn, toes, stance, reach, hands }) => [
  new T.Vector4(hip, shin, turn, stance),
  new T.Vector4(reach, ...hands, toes),
])

function crowdMaterial(looks, distant) {
  const dyes = looks.flatMap(costume)
  const material = surface(lit.clone(), 'paint', true)
  material.side = T.FrontSide
  const lighting = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + '-crowd-' + dyes.length + (distant ? '-far' : '')
  material.onBeforeCompile = (shader) => {
    lighting(shader)
    shader.uniforms.guestDyes = { value: dyes }
    shader.uniforms.guestSeats = { value: seats }
    shader.vertexShader =
      `attribute vec2 guestPart;
      attribute vec4 guestPose;
      uniform vec4 guestDyes[${dyes.length}];
      uniform vec4 guestSeats[${seats.length}];
      mat3 pitched(float a) { return mat3(1., 0., 0., 0., cos(a), sin(a), 0., -sin(a), cos(a)); }
      mat3 headed(float a) { return mat3(cos(a), 0., -sin(a), 0., 1., 0., sin(a), 0., cos(a)); }
      mat3 rolled(float a) { return mat3(cos(a), sin(a), 0., -sin(a), cos(a), 0., 0., 0., 1.); }
      ` +
      shader.vertexShader
        .replace(
          '#include <color_vertex>',
          `
          #include <color_vertex>
          vec4 dye = vec4(1.);
          if (guestPart.x != 0.) {
            int slot = int(guestPose.x) * ${columns} + int(abs(guestPart.x)) - 1;
            dye = guestDyes[slot];
            vColor.rgb = dye.rgb;
          }`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `
          #include <beginnormal_vertex>
          // +/-1 are legs, +/-2 are arms. Rotate in the guest's local frame.
          bool arm = abs(guestPart.y) == 2.;
          float side = sign(guestPart.y);
          float swing = side < 0. ? guestPose.z : guestPose.w;
          float angle = side * guestPose.y * (arm ? -.51 * swing : .54);
          mat2 gait = mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
          bool sitting = guestPose.y > 1.;
          mat3 limb = mat3(1.);
          vec3 joint = position, pivot = vec3(0.);
          if (sitting) {
            ${seatedRig(distant)}
            objectNormal = limb * objectNormal;
          } else objectNormal.yz = gait * objectNormal.yz;`,
        )
        .replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          vec2 socket = vec2(arm ? .363 : .19, 0.);
          transformed.yz = gait * (position.yz - socket) + socket;
          if (sitting) transformed = limb * joint + pivot;
          if (guestPart.x < 0. && dye.a == 0.) transformed = vec3(0., .35, 0.);`,
        )
  }
  return material
}

// Faces stay flat because the shader derives their normals from derivatives.
// The averaged normals are only for shadow bias. Weld before adding any
// per-instance attributes, and never cross a colour, dye or joint boundary.
export function shareGuestVertices(mesh) {
  mesh.geometry = mergeVertices(mesh.geometry.deleteAttribute('normal'), 1e-6)
  mesh.geometry.computeVertexNormals()
  return mesh
}

export function compactGuests(k, looks, slots, distant = false) {
  const parts = []
  function mark(dye, joint = 0) {
    while (parts.length < 2 * k.vertices) parts.push(dye, joint)
  }
  // A shoulder and belt are only a few pixels deep. Keep both of their
  // ends flat and spend the extra corners on the silhouette of the head.
  function section(y, w, d) {
    return [V(-w, y, d), V(w, y, d), V(w, y, -d), V(-w, y, -d)]
  }
  function head(y, w, d) {
    if (distant) return section(y, w * 0.84, d * 0.88)
    return [V(-w / 2, y, d), V(w / 2, y, d), V(w, y, 0), V(w / 2, y, -d), V(-w / 2, y, -d), V(-w, y, 0)]
  }
  function join(a, b, front, back = front) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length
      k.face(white, a[i], a[j], b[j], b[i])
      mark(i >= 2 && i <= a.length - 2 ? back : front)
    }
  }
  const waist = section(distant ? 0.204 : 0.225, 0.096, 0.074)
  const shoulders = section(0.364, 0.151, 0.069)
  const collar = section(0.42, 0.058, 0.054)
  const jaw = head(distant ? 0.457 : 0.484, distant ? 0.114 : 0.128, 0.119)
  const brim = head(0.613, 0.14, 0.122)
  const crown = head(distant ? 0.699 : 0.684, 0.113, 0.1)
  if (!distant) join(section(0.158, 0.09, 0.068), waist, belt)
  join(waist, shoulders, shirt)
  // At less than twenty pixels tall, join the shirt straight to the chin.
  if (distant) join(shoulders, jaw, shirt)
  else {
    join(shoulders, collar, shirt)
    // Split both sides along the same straight edge to match the six-sided jaw.
    collar.splice(2, 0, V(0.058, 0.42, 0))
    collar.push(V(-0.058, 0.42, 0))
    join(collar, jaw, skin)
  }
  join(jaw, brim, skin, hair)
  join(brim, crown, hat)
  if (distant) k.face(white, ...crown)
  else for (let i = 0; i < 6; i++) k.face(white, crown[i], crown[(i + 1) % 6], V(0, 0.711, 0))
  mark(hat)
  function patch(x, y, z, w, h, dye) {
    k.face(0x291b28, V(x - w, y - h, z), V(x + w, y - h, z), V(x + w, y + h, z), V(x - w, y + h, z))
    mark(dye)
  }
  if (distant) {
    patch(0, 0.318, 0.074, 0.098, 0.023, -stripe)
  } else {
    for (const x of [-0.044, 0.044]) patch(x, 0.55, 0.123, 0.013, 0.021, 0)
    patch(0, 0.491, 0.122, 0.028, 0.007, 0)
    patch(0, 0.55, 0.126, 0.083, 0.026, -specs)
    for (const y of [0.285, 0.343]) patch(0, y, 0.075, 0.115, 0.011, -stripe)
    patch(0, 0.282, 0.076, 0.068, 0.058, -belt)
  }
  // The visor is two-sided even when seen from underneath on a ride.
  const visor = [V(-0.11, 0.62, 0.07), V(-0.11, 0.62, 0.207), V(0.11, 0.62, 0.207), V(0.11, 0.62, 0.07)]
  k.face(white, ...visor)
  k.face(white, ...visor.reverse())
  mark(-hat)
  // Back-facing details taper into the body, so only four sides are exposed.
  function back(y, w, h, z, dye) {
    const corners = [V(w, y - h, z), V(-w, y - h, z), V(-w, y + h, z), V(w, y + h, z)]
    for (let i = 0; i < 4; i++) k.face(white, corners[i], corners[(i + 1) % 4], V(0, y, -0.212))
    mark(dye)
  }
  back(0.546, 0.066, 0.115, -0.054, -hair)
  back(0.31, 0.085, 0.09, -0.052, -pack)
  // At map scale a hand is 2-4 pixels wide. A triangular cross section
  // needs only six vertices, even with a solid end and a separate boot.
  function limb(x, top, bottom, front, rear, width, color, open = false, bend = 0) {
    const section = (y) => [V(x - width, y, front), V(x + width, y, front), V(x, y, rear)]
    const a = section(bottom),
      b = section(top),
      m = bend && section(bend)
    if (distant) {
      // A slanted rear edge joins the waist or sleeve. Keep a solid
      // triangular sole, including the toe as the foot swings forward.
      b[0].z = b[1].z = front * 0.4
      k.face(color, a[0], a[1], b[1], b[0])
      k.face(color, a[1], a[2], b[1])
      k.face(color, a[2], a[0], b[0])
      k.face(color, b[1], a[2], b[0])
      k.face(color, a[0], a[2], a[1])
      return
    }
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3
      if (m) {
        k.face(color, a[i], a[j], m[j], m[i])
        k.face(color, m[i], m[j], b[j], b[i])
      } else k.face(color, a[i], a[j], b[j], b[i])
    }
    if (!open) {
      k.face(color, b[0], b[1], b[2])
      k.face(color, a[0], a[2], a[1])
    }
  }
  for (const side of [-1, 1]) {
    if (distant) {
      limb(side * 0.05, 0.224, 0, 0.052, -0.065, 0.046, 0x343656)
    } else {
      limb(side * 0.05, 0.194, 0.057, 0.039, -0.06, 0.041, 0x343656, true, knee)
      limb(side * 0.05, 0.074, 0, 0.072, -0.064, 0.048, 0x502d31)
    }
    mark(0, side)
    limb(side * 0.126, 0.328, 0.179, 0.051, -0.04, 0.037, white)
    mark(skin, side * 2)
  }
  const mesh = k.mesh(crowdMaterial(looks, distant))
  const geometry = mesh.geometry
  geometry.setAttribute('guestPart', new T.Int8BufferAttribute(parts, 2))
  shareGuestVertices(mesh)
  mesh.geometry.setAttribute(
    'guestPose',
    new T.InstancedBufferAttribute(new Float32Array(slots * 4), 4).setUsage(T.DynamicDrawUsage),
  )
  return mesh
}
