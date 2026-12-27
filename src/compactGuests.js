import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { T, V, white, lit } from './kit.js'
import { surface } from './lighting.js'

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

function crowdMaterial(looks) {
  const dyes = looks.flatMap(costume)
  const material = surface(lit.clone(), 'paint', true)
  material.side = T.FrontSide
  const lighting = material.onBeforeCompile
  const key = material.customProgramCacheKey()
  material.customProgramCacheKey = () => key + '-crowd-' + dyes.length
  material.onBeforeCompile = (shader) => {
    lighting(shader)
    shader.uniforms.guestDyes = { value: dyes }
    shader.vertexShader =
      `attribute vec2 guestPart;
      attribute vec4 guestPose;
      uniform vec4 guestDyes[${dyes.length}];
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
          // A walking stride stays in [-1,1]. Seated guests bend both
          // legs forward and reach for the bar with both arms.
          if (guestPose.y > 1.) angle = arm ? -1.04 : -1.43;
          mat2 gait = mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
          objectNormal.yz = gait * objectNormal.yz;`,
        )
        .replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          vec2 pivot = vec2(arm ? .363 : .19, 0.);
          transformed.yz = gait * (position.yz - pivot) + pivot;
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
  function limb(x, top, bottom, front, rear, width, color, open = false) {
    const section = (y) => [V(x - width, y, front), V(x + width, y, front), V(x, y, rear)]
    const a = section(bottom),
      b = section(top)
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
      k.face(color, a[i], a[j], b[j], b[i])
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
      limb(side * 0.05, 0.194, 0.057, 0.039, -0.06, 0.041, 0x343656, true)
      limb(side * 0.05, 0.074, 0, 0.072, -0.064, 0.048, 0x502d31)
    }
    mark(0, side)
    limb(side * 0.126, 0.328, 0.179, 0.051, -0.04, 0.037, white)
    mark(skin, side * 2)
  }
  const mesh = k.mesh(crowdMaterial(looks))
  const geometry = mesh.geometry
  geometry.setAttribute('guestPart', new T.Int8BufferAttribute(parts, 2))
  shareGuestVertices(mesh)
  mesh.geometry.setAttribute(
    'guestPose',
    new T.InstancedBufferAttribute(new Float32Array(slots * 4), 4).setUsage(T.DynamicDrawUsage),
  )
  return mesh
}
