import test from 'node:test'
import assert from 'node:assert/strict'
import { Kit, T, V } from '../src/kit.js'
import { View } from '../src/view.js'
import { FrameBudget } from '../src/display.js'
import { SceneryCache } from '../src/sceneryCache.js'
import { mapScale, visitorScale, colorCube, visitorColors } from '../src/visitorPalette.js'
import { atmosphere, bakeLights } from '../src/lighting.js'
import { Lake } from '../src/water.js'
import { rainfall } from '../src/rain.js'
import { newPark } from '../src/park.js'
import { guests } from '../src/people.js'
import { attractions } from '../src/rides.js'
import { pavingPixels, tileUV } from '../src/paving.js'

test('moving rides refresh their shadows on every step, even after a slow frame', () => {
  const camera = new T.OrthographicCamera()
  const shadowMap = { needsUpdate: false }
  const updates = []
  const trees = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 2)
  trees.userData.forest = [new T.Matrix4(), new T.Matrix4().makeTranslation(12, 0, 7)]
  const view = Object.assign(Object.create(View.prototype), {
    s: newPark(),
    budget: new FrameBudget(),
    canvas: { width: 1920, height: 1080 },
    cache: new SceneryCache(),
    walkCache: new SceneryCache(),
    renderer: { shadowMap },
    world: new T.Group().add(trees),
    cam: camera,
    scene: new T.Scene(),
    sun: new T.DirectionalLight(),
    fill: new T.HemisphereLight(),
    lighting: 0,
    orbitDistance: 85,
    sky: new T.Group(),
    peaks: new T.Group(),
    clouds: new T.Group(),
    anims: [],
    players: { prepare() {}, draw() {} },
    water: { update() {} },
    rain: { update() {} },
    setPixelSize() {},
    animatePeople() {},
    palette() {
      updates.push(shadowMap.needsUpdate)
      shadowMap.needsUpdate = false
    },
    treesDirty: true,
  })
  view.scene.background = new T.Color()
  view.scene.fog = new T.Fog(0xffffff)
  for (const now of [20, 36, 52, 190, 207]) {
    view.cameraChanged = true
    view.frame(1 / 60, now)
    assert.equal(trees.count, 2, 'offscreen trees still cast shadows')
  }
  view.cameraChanged = true
  view.frame(0, 223)
  assert.deepEqual(updates, [true, true, true, true, true, false])
  view.s.draft = { reserved: { '12,7': 0 } }
  view.walkCache.valid = true
  view.treesDirty = view.cameraChanged = true
  view.frame(0, 240)
  assert.equal(trees.count, 1)
  assert.equal(view.walkCache.valid, false, 'editing the park also invalidates guest scenery')
  assert.equal(updates.at(-1), true)
})

test('changing projection keeps visible ground cells pickable after orbit and zoom', () => {
  const v = Object.assign(Object.create(View.prototype), {
    s: { land: {} },
    w: 1024,
    h: 642,
    parkCam: new T.OrthographicCamera(-22, 22, 12, -12, 0.1, 240),
    orbitCam: new T.PerspectiveCamera(50, 1, 0.07, 190),
    ray: new T.Raycaster(),
    cx: -2,
    cz: 4,
    zoom: 1.75,
  })
  for (const perspective of [false, true])
    for (const yaw of [0.3, 1.99, 4.2])
      for (const pitch of [0.26, 0.58, 1.2]) {
        Object.assign(v, { perspective, yaw, pitch })
        v.cameraUpdate()
        for (const [x, z] of [
          [-3, 4],
          [0, 5],
          [-2, 2],
        ]) {
          const p = V(x, 0, z).project(v.cam)
          assert.deepEqual(
            v.tile(((1 + p.x) * v.w) / 2, ((1 - p.y) * v.h) / 2).map((a) => a || 0),
            [x, z],
          )
        }
      }
})

test('lamp geometry illuminates only the requested primitive', () => {
  const k = new Kit()
  k.box(0xff0000, 0, 0, 0, 1, 1, 1)
  const start = k.p.length / 3
  k.glow(0.75).blob(0xffda58, 0, 1, 0, 0.6)
  const end = k.p.length / 3
  k.cyl(0x333333, 0, 2, 0, 0.6, 0.1)
  const { bulb, position } = k.mesh().geometry.attributes
  assert.equal(bulb.count, position.count)
  for (let i = 0; i < bulb.count; i++) assert.equal(bulb.getX(i), i >= start && i < end ? 0.75 : 0)
})

test('lighting updates never change park data or retain pools after demolition', () => {
  const s = newPark('junction')
  const data = atmosphere.parkLight.value.image.data
  const before = JSON.stringify(s)
  bakeLights(s)
  const first = data.slice()
  assert(first.some((n) => n > 0))
  assert.equal(JSON.stringify(s), before)
  bakeLights({ objects: [], paths: {}, land: {} })
  assert(!data.some((n) => n))
  bakeLights(s)
  assert.deepEqual(data, first)
})

test('water uses the dominant height and marks only exposed edges', () => {
  const lake = new Lake(),
    scene = new T.Scene()
  assert.equal(lake.build(scene), null)
  const s = {
    land: {
      '0,0': { h: 0, kind: 'water' },
      '1,0': { h: 0, kind: 'water' },
      '1,1': { h: 1, kind: 'water' },
    },
  }
  lake.tile(s, 1, 0.2, 1)
  lake.tile(s, 0, -0.18, 0)
  lake.tile(s, 1, -0.18, 0)
  const surface = lake.build(scene)
  assert.equal(surface.userData.level, -0.18)
  const banks = surface.geometry.attributes.bank
  assert.equal(banks.count, 12)
  assert.deepEqual([...banks.array.slice(16, 20)], [1, 0, 1, 1])
  assert.deepEqual([...banks.array.slice(32, 36)], [0, 1, 1, 1])
})

test('first-person colour lookup uses all 256 shades and whole pixels on desktop and phones', () => {
  const expected = new Set(visitorColors().map(([r, g, b]) => (r << 16) | (g << 8) | b))
  assert.equal(expected.size, 256)
  const data = colorCube()
  const used = new Set()
  for (let i = 0; i < data.length; i += 4) used.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])
  assert.deepEqual(used, expected)
  assert.equal(visitorScale(390, 660), 2)
  assert.equal(visitorScale(640, 360), 1)
  assert.equal(visitorScale(1366, 768), 3)
  assert.equal(visitorScale(1920, 1080), 4)
})

test('phones keep an even grid of slightly larger pixels overhead and bigger screens stay fine', () => {
  for (const [ratio, screenPixels] of [
    [1, 1],
    [2, 2],
    [2.625, 3],
    [3, 4],
  ]) {
    for (const [w, h] of [
      [390, 844],
      [932, 430],
    ])
      assert.equal(Math.round(mapScale(w, h, ratio) * ratio * 1e6) / 1e6, screenPixels)
  }
  assert.equal(mapScale(1920, 1080, 1), 1)
  assert.equal(mapScale(820, 1180, 2), 1)
})

test('paving is repeatable and every tile samples just its own material', () => {
  const data = pavingPixels()
  assert.equal(data.length, 256 * 256 * 4)
  assert.deepEqual(pavingPixels(), data)
  assert.ok(data.every((v, i) => i % 4 !== 3 || v === 255))
  const groups = {
    grass: [0, 1, 4, 5],
    path: [2, 3, 6, 7],
    queue: [8],
    brick: [9],
    sand: [10, 11, 14],
    plank: [12, 13],
  }
  for (const [type, ids] of Object.entries(groups)) {
    const sampled = new Set()
    for (let x = -4; x <= 3; x++)
      for (let z = -4; z <= 3; z++) {
        const uv = []
        tileUV({ p: [x - 0.5, 0, z - 0.5, x + 0.5, 0, z + 0.5] }, uv, 0, x, z, type)
        const [u0, v0, u1, v1] = uv
        assert.equal((u1 - u0) * 256, 56)
        assert.equal((v1 - v0) * 256, 56)
        assert.equal((u0 * 256) % 64, 4)
        assert.equal((v0 * 256) % 64, 4)
        sampled.add(Math.floor(v0 * 4) * 4 + Math.floor(u0 * 4))
        // Only path materials sit in the rain shader's two wet quadrants.
        assert.equal(u0 < 0.5 !== v0 < 0.5, type !== 'grass' && type !== 'sand')
      }
    assert.deepEqual(sampled, new Set(ids))
  }
})

test('terrace sides have a vertical texture coordinate on both axes', () => {
  const land = new Kit().box(0xa07142, 2, 0.1, -4, 1, 0.38, 1)
  const uv = []
  tileUV(land, uv, 0, 2, -4, 'grass')
  for (const axis of [0, 2]) {
    const us = new Set(),
      vs = new Set()
    for (let i = 0; i < land.vertices; i++) {
      if (!land.n[i * 3 + axis]) continue
      const u = uv[2 * i],
        v = uv[2 * i + 1]
      assert.ok(u > 0.75 && v > 0.75)
      us.add(u)
      vs.add(v)
    }
    assert.equal(us.size, 2)
    assert.equal(vs.size, 2)
  }
  const bank = new Kit()
  bank.face(0x81847a, V(-0.5, 0, 0), V(-0.5, 0.1, 0), V(0.5, 0.1, 0), V(0.5, 0, 0))
  const bankUV = []
  tileUV(bank, bankUV, 0, 0, 0, 'water')
  assert.ok(bankUV[1] > bankUV[3])
})

test('exposed path and bridge sides keep the top material with two independent texture axes', () => {
  for (const type of ['plank', 'path', 'brick', 'queue']) {
    const deck = new Kit()
    deck.face(0xffffff, V(-0.5, 0, -0.5), V(-0.5, 0, 0.5), V(0.5, 0, 0.5), V(0.5, 0, -0.5))
    for (const [dx, dz] of [
      [1, 0],
      [0, 1],
    ]) {
      const at = (y, t) => V((dx + dz * t) / 2, y, (dz + dx * t) / 2)
      deck.face(0xffffff, at(-0.26, -1), at(0, -1), at(0, 1), at(-0.26, 1))
    }
    const uv = []
    tileUV(deck, uv, 0, 0, 0, type)
    const swatch = (i) => Math.floor(uv[i] * 4) + 4 * Math.floor(uv[i + 1] * 4)
    for (const edge of [8, 16]) {
      for (let i = edge; i < edge + 8; i += 2) assert.equal(swatch(i), swatch(0))
      assert.ok(uv[edge + 1] > uv[edge + 3], type + ' vertical')
      assert.ok(uv[edge + 2] < uv[edge + 4], type + ' horizontal')
    }
  }
})

test('walking past a guest fades their outfit, limbs and souvenir together', () => {
  const scene = new T.Scene()
  const s = newPark('pine')
  s.people = [{ id: 1, seed: 1, line: [0, 0], route: [], dir: 0, balloon: true, souvenir: true }]
  s.passes = []
  s.litter = []
  const draw = guests(scene, s)
  const parts = () => scene.children.filter((o) => o.count && o.geometry.attributes.guestOpacity)
  draw(0, { x: 0.45, z: 0, floor: 0 }, false)
  for (const m of parts()) {
    assert.ok(m.receiveShadow)
    assert.equal(m.geometry.attributes.guestOpacity.getX(0), 1)
  }
  draw(0, { x: 0, z: 0, floor: 0.7, descending: true }, false)
  assert.ok(parts().length, 'the guest stays visible from above')
  draw(0, { x: 0, z: 0, floor: 0.26, descending: true }, false)
  assert.equal(parts().length, 0, 'the camera cannot enter the head during descent')
  draw(0, { x: 0.28, z: 0, floor: 0 }, false)
  assert.equal(
    parts().reduce((count, m) => count + m.count, 0),
    7,
  )
  for (const m of parts()) {
    for (let i = 0; i < m.count; i++) {
      assert.ok(Math.abs(m.geometry.attributes.guestOpacity.getX(i) - 0.5) < 1e-5)
      const matrix = new T.Matrix4()
      m.getMatrixAt(i, matrix)
      assert.ok(matrix.elements.every(Number.isFinite))
    }
  }
  draw(1, { x: 0.15, z: 0, floor: 0 }, false)
  assert.equal(parts().length, 0)
  draw(2, null, false)
  assert.ok(parts().length)
  for (const m of parts()) assert.equal(m.geometry.attributes.guestOpacity.getX(0), 1)
})

test('wheel cabins stay upright with clear sightlines through a full revolution', () => {
  const park = newPark('pine')
  const wheel = park.objects.find((b) => b.type === 'wheel')
  const scene = new T.Scene(),
    animations = []
  attractions({ ...park, objects: [wheel] }, scene, animations, [])
  const { anchor, eye, look } = scene.children[0].userData.seat
  const ray = new T.Raycaster()
  ray.near = 0.035
  ray.far = 0.4
  const heights = []
  for (let step = 0; step <= 32; step++) {
    wheel.elapsed = (step * 2 * Math.PI) / (32 * 0.143)
    animations[0](wheel.elapsed, 0)
    scene.updateMatrixWorld(true)
    const origin = anchor.localToWorld(eye.clone())
    const direction = anchor.localToWorld(look.clone()).sub(origin).normalize()
    heights.push(origin.y)
    assert.ok(V(0, 1, 0).transformDirection(anchor.matrixWorld).y > 0.999)
    const side = direction
      .clone()
      .cross(V(0, 1, 0))
      .normalize()
    for (const offset of [-0.179, 0, 0.179]) {
      ray.set(origin.clone().addScaledVector(side, offset), direction)
      assert.equal(
        ray.intersectObject(scene, true).length,
        0,
        'gondola or rim blocks the view at step ' + step,
      )
    }
  }
  assert.ok(Math.max(...heights) - Math.min(...heights) > 7)
  assert.ok(Math.abs(heights.at(-1) - heights[0]) < 0.001)
})

test('showers ramp in and out without a dry gap at midnight', () => {
  const rainAt = (time) => rainfall({ time, mode: 'pine' })
  assert.equal(rainAt(0), 0)
  assert.equal(rainAt(72), 0)
  assert.ok(rainAt(73) > 0 && rainAt(73) < rainAt(75))
  assert.ok(rainAt(96) > 0.69)
  assert.ok(Math.abs(rainAt(95.99) - rainAt(96.01)) < 0.01)
  assert.ok(rainAt(119) > 0 && rainAt(119) < rainAt(117))
  assert.equal(rainAt(120), 0)
})

test('ride floors have a single visible surface at every inlay', () => {
  const s = newPark('pine')
  for (const [type, radius, top, aspect = 1] of [
    ['carousel', 3.11, 0.425],
    ['swing', 3.34, 0.262],
    ['ship', 3.34, 0.233, 0.69],
    ['drop', 1.43, 0.233],
    ['tea', 2.39, 0.233],
  ]) {
    const park = new T.Scene()
    const ride = { type, rot: 0, x: 0, z: 0, color: 0x902010 }
    attractions({ ...s, land: {}, objects: [ride] }, park, [], [])
    park.updateMatrixWorld(true)
    const ray = new T.Raycaster(V(), V(0, -1, 0), 0, 0.035)
    for (let i = 0; i < 23; i++) {
      const a = ((i + 0.28) * 2 * Math.PI) / 23
      for (const r of [radius * 0.66, radius - 0.323, radius - 0.061]) {
        ray.ray.origin.set(r * Math.cos(a), top + 0.019, r * Math.sin(a) * aspect)
        const floor = ray.intersectObject(park, true).filter((hit) => Math.abs(hit.point.y - top) < 1e-5)
        assert.equal(floor.length, 1, type + ' deck at ' + r + ' and ' + a)
      }
    }
  }
})
