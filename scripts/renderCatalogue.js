import { T, Kit, V, gold, wood } from '../src/kit.js'
import { families, template } from '../src/families.js'
import { design } from '../src/track.js'
import { attractions } from '../src/rides.js'
import { tree, prop, fountain } from '../src/world.js'
import { platform, trestle } from '../src/site.js'
import { PI, goods, rng } from '../src/park.js'
import { catalogue, columns } from '../src/thumbnails.js'

const w = 112,
  h = 78

// Capture the original park models with the same fixed camera and lighting for all devices.
export function renderCatalogue() {
  const renderer = new T.WebGLRenderer({ alpha: true })
  renderer.setSize(w, h)
  const sheet = document.createElement('canvas')
  sheet.width = w * columns
  sheet.height = h * Math.ceil(catalogue.length / columns)
  const ctx = sheet.getContext('2d')
  catalogue.forEach((type, i) => {
    renderModel(renderer, type)
    ctx.drawImage(renderer.domElement, (i % columns) * w, Math.floor(i / columns) * h)
  })
  renderer.dispose()
  return sheet.toDataURL()
}

function renderModel(renderer, type) {
  let g = goods[type],
    scene = new T.Scene(),
    objects = new T.Group(),
    body = new Kit()
  if (type === 'custom') {
    platform(body, { size: 3, dir: 0 }, 0xe52b24)
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 24; i++) {
        let pos = (t) =>
          V(2.48 + Math.sin((t * PI) / 24) * 1.72, 2.32 - 1.69 * Math.cos((t * PI) / 24), j * 0.48)
        body.beam(0xfe331e, pos(i), pos(i + 1), 0.105)
        if (!j) body.beam(0xdf3116, pos(i), pos(i).add(V(0, 0, 0.48)), 0.085)
      }
    }
    objects.add(body.mesh())
  } else if (families[type]) {
    const blueprint = template(type),
      track = design(blueprint)
    const anims = []
    attractions(
      {
        objects: [
          {
            type: 'custom',
            x: 0,
            z: 0,
            rot: 0,
            color: families[type].color,
            blueprint,
            points: track.points,
            progress: 0.32,
          },
        ],
        land: {},
      },
      objects,
      anims,
      [],
    )
    anims.forEach((f) => f(0, 0))
  } else if (g.time || type === 'gate') {
    let anims = []
    attractions(
      {
        objects: [{ type, rot: 0, x: 0, z: 0, id: 1, color: g.color, open: true, access: [0, 1] }],
        land: {},
      },
      objects,
      anims,
      [],
    )
    anims.forEach((f) => f(0, 1))
  } else {
    if (g.group === 'scenery') {
      if (['pine', 'oak', 'pink'].includes(type)) tree(body, type, 21)
      else if (type === 'fountain') fountain(body)
      else prop(body, type, rng(511))
    } else if (g.group === 'paths') {
      let c = { path: 0xf0d59e, brick: 0xc4724d, plank: 0xc78a41, queue: 0x96bada }[type]
      for (let i = -1; i <= 1; i++) trestle(body, i, 0, { low: 0, rise: 0, dir: 0 }, c, -0.32)
    } else {
      body.box(wood, 0, 0, 0, 2, 0.59, 2)
      body.box(
        type === 'water' ? 0x309fc7 : type === 'sand' ? 0xe4bb76 : 0x7fc042,
        0,
        0.38,
        0,
        2,
        0.22,
        2,
      )
      if (type === 'raise' || type === 'lower') {
        let sign = type === 'raise' ? 1 : -1
        body.cyl(gold, 0, 1.084, 0, 0.126, 1.09)
        body.cyl(0xffc029, 0, 1.137 + 0.34 * sign, 0, 0.433, 0.63, 0, 5, sign < 0 ? PI : 0)
      }
    }
    objects.add(body.mesh())
  }
  scene.add(objects, new T.HemisphereLight(0xfff6f0, 0xbdd6fb, 1.6))
  let sun = new T.DirectionalLight(0xfff5d2, 2.44)
  sun.position.set(-2, 5, 4)
  scene.add(sun)
  let camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.05, 140)
  camera.position.set(22, 19, 34)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  objects.updateMatrixWorld(true)
  let box = new T.Box3(),
    mat = new T.Matrix4(),
    p = V()
  objects.traverse((o) => {
    if (!o.isMesh) return
    let v = o.geometry.attributes.position
    const view = new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse, o.matrixWorld)
    for (let j = 0; j < (o.isInstancedMesh ? o.count : 1); j++) {
      if (o.isInstancedMesh) {
        o.getMatrixAt(j, mat)
        mat.premultiply(view)
      } else mat.copy(view)
      for (let i = 0; i < v.count; i++) box.expandByPoint(p.fromBufferAttribute(v, i).applyMatrix4(mat))
    }
  })
  let center = box.getCenter(V()),
    size = box.getSize(V())
  let span = Math.max(size.y, (size.x * h) / w) * 0.546
  Object.assign(camera, {
    left: center.x - (span * w) / h,
    right: center.x + (span * w) / h,
    top: center.y + span,
    bottom: center.y - span,
  })
  camera.updateProjectionMatrix()
  renderer.render(scene, camera)
  objects.traverse((o) => o.geometry?.dispose())
}
