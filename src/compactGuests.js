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
    dye(style === 2 ? 0x95324f : style === 3 ? 0x544567 : 0x29375a),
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

export function compactGuests(k, looks, slots) {
  const parts = []
  function mark(dye, joint = 0) {
    while (parts.length < 2 * k.vertices) parts.push(dye, joint)
  }
  // Hexagonal cross-sections keep the same shoulders, jaw and flat front
  // as the close-up model. Join adjacent rings without any interior faces.
  function ring(y, w, d) {
    return [-0.5, 0.5, 1, 0.5, -0.5, -1].map((u, i) => V(u * w, y, [d, d, 0, -d, -d, 0][i]))
  }
  function join(a, b, front, back = front) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length
      k.face(white, a[i], a[j], b[j], b[i])
      mark(i >= 2 && i <= 4 ? back : front)
    }
  }
  const waist = ring(0.225, 0.11, 0.082)
  const shoulders = ring(0.365, 0.157, 0.09)
  const neck = ring(0.418, 0.069, 0.058)
  const jaw = ring(0.499, 0.137, 0.121)
  const brim = ring(0.613, 0.14, 0.122)
  const crown = ring(0.684, 0.113, 0.1)
  join(ring(0.158, 0.096, 0.074), waist, belt)
  join(waist, shoulders, shirt)
  join(shoulders, neck, shirt)
  join(neck, jaw, skin)
  join(jaw, brim, skin, hair)
  join(brim, crown, hat)
  for (let i = 0; i < 6; i++) k.face(white, crown[i], crown[(i + 1) % 6], V(0, 0.711, 0))
  mark(hat)
  function patch(x, y, z, w, h, dye) {
    k.face(0x291b28, V(x - w, y - h, z), V(x + w, y - h, z), V(x + w, y + h, z), V(x - w, y + h, z))
    mark(dye)
  }
  for (const x of [-0.044, 0.044]) patch(x, 0.55, 0.123, 0.013, 0.021, 0)
  patch(0, 0.55, 0.126, 0.083, 0.026, -specs)
  for (const y of [0.285, 0.343]) patch(0, y, 0.091, 0.07, 0.01, -stripe)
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
  back(0.546, 0.066, 0.115, -0.082, -hair)
  back(0.31, 0.085, 0.09, -0.052, -pack)
  // At map scale a hand is 2-4 pixels wide. A triangular cross section
  // needs only six vertices, even with a solid end and a separate boot.
  function limb(x, top, bottom, front, rear, width, color) {
    const section = (y) => [V(x - width, y, front), V(x + width, y, front), V(x, y, rear)]
    const a = section(bottom),
      b = section(top)
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3
      k.face(color, a[i], a[j], b[j], b[i])
    }
    k.face(color, b[0], b[1], b[2])
    k.face(color, a[0], a[2], a[1])
  }
  for (const side of [-1, 1]) {
    limb(side * 0.05, 0.194, 0.057, 0.039, -0.06, 0.041, 0x343656)
    limb(side * 0.05, 0.074, 0, 0.072, -0.064, 0.048, 0x3b2530)
    mark(0, side)
    limb(side * 0.126, 0.369, 0.179, 0.051, -0.04, 0.039, white)
    mark(skin, side * 2)
  }
  const mesh = k.mesh(crowdMaterial(looks))
  const geometry = mesh.geometry
  geometry.setAttribute('guestPart', new T.Int8BufferAttribute(parts, 2))
  // Flat shading derives face normals from pixel derivatives. Share the
  // corners of each rigid part and retain smooth normals for shadow bias.
  mesh.geometry = mergeVertices(geometry.deleteAttribute('normal'))
  mesh.geometry.computeVertexNormals()
  mesh.geometry.setAttribute(
    'guestPose',
    new T.InstancedBufferAttribute(new Float32Array(slots * 4), 4).setUsage(T.DynamicDrawUsage),
  )
  return mesh
}
