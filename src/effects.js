import { T, V, Kit, gold, dark, white } from './kit.js'
import { atmosphere } from './lighting.js'
import { PI } from './park.js'

// A tapered, fading shaft that rotates with the lighthouse optic.
export function beacon(scene, anims, x, y, z) {
  const geo = new T.CylinderGeometry(0.29, 1.35, 10, 16, 1, true)
  geo.translate(0, -5, 0)
  geo.rotateZ(PI / 2)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: atmosphere,
    vertexShader: `varying float strength;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        float facing=abs(dot(normalize(normalMatrix*normal),isOrthographic?vec3(0.,0.,1.):normalize(v.xyz)));
        strength=pow(uv.y,1.7)*(.22+.78*facing);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: `varying float strength;
      uniform float lamps;
      void main(){
        gl_FragColor=vec4(1.,.67,.27,.36*strength*lamps);
        #include <colorspace_fragment>
      }`,
  })
  material.userData.temp = true
  const beam = new T.Mesh(geo, material)
  beam.position.set(x, 5.53 + y, z)
  beam.userData.noMirror = true
  scene.add(beam)
  anims.push((t) => {
    beam.rotation.y = -0.57 + t * 0.61
    beam.rotation.z = -0.036
  })
}

export function boat(scene, anims, kit, x, y, z, angle) {
  for (const side of [-1, 1]) {
    kit.beam(dark, V(0, 2.86, 0), V(1.18 * side, 0.59, 0), 0.013)
    kit.beam(dark, V(-0.62, 0.36, side * 0.34), V(0, 2.63, 0), 0.012)
    kit.box(0xb67b44, 0, 0.36, side * 0.221, 1.55, 0.042, 0.123)
    kit.blob(white, -0.42, 0.176, side * 0.448, 0.146, 0.193, 0.084)
    kit.blob(gold, 0.39, 0.176, side * 0.448, 0.146, 0.193, 0.084)
  }
  const mesh = kit.mesh()
  scene.add(mesh)
  anims.push((t) => {
    mesh.position.set(x, y + 0.036 * Math.sin(t * 1.66), z)
    mesh.rotation.set(
      0.052 * Math.sin(t * 1.15),
      angle + 0.048 * Math.cos(t * 0.61),
      0.025 * Math.cos(t * 1.42),
      'YXZ',
    )
  })
}

// Each puff retains its launch position on the track as the engine pulls away.
export function steam(group, runner, animations) {
  const k = new Kit()
  k.blob(0xfff6ed, 0, 0, 0, 1)
  const { geometry } = k.mesh()
  const mat = new T.MeshLambertMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    flatShading: true,
  })
  mat.userData.temp = true
  const puffs = new T.InstancedMesh(geometry, mat, 8)
  puffs.frustumCulled = false
  puffs.raycast = () => {}
  puffs.count = 0
  group.add(puffs)
  const list = [],
    matrix = new T.Matrix4()
  let last = -1
  animations.push((t) => {
    const engine = runner.train[0]
    const frame = runner.frames[Math.floor(runner.u * (runner.frames.length - 1))]
    if (t < last) {
      last = -1
      list.length = 0
    }
    if (t - last > 0.18 && engine.position.y > 0.2 && frame.id !== 'station') {
      const point = V(0.317, 0.91, 0).applyQuaternion(engine.quaternion).add(engine.position)
      list.push({ point, t })
      last = t
    }
    while (list.length && t - list[0].t > 1.28) list.shift()
    puffs.count = 0
    for (const { point, t: born } of list) {
      const age = (t - born) / 1.28
      const d = (0.11 + 0.59 * age) * (1 - Math.max(0, age - 0.71) / 0.29)
      matrix
        .makeScale(d, d * 0.89, d)
        .setPosition(point.x + 0.25 * age, point.y + 1.24 * age, point.z + 0.146 * Math.sin(4 * age))
      puffs.setMatrixAt(puffs.count++, matrix)
    }
    puffs.instanceMatrix.needsUpdate = true
  })
}
