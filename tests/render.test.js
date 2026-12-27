import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { View } from '../src/view.js'
import { FrameBudget } from '../src/display.js'
import { SceneryCache } from '../src/sceneryCache.js'
import { SceneryShadows, shadePark } from '../src/shadows.js'
import { Lake, Reflections } from '../src/water.js'

test('desktop cameras keep full resolution until the player selects a lower budget or pixel mode', () => {
  const canvas = { style: {} }
  const view = Object.assign(Object.create(View.prototype), {
    w: 1920,
    h: 1080,
    canvas,
    budget: new FrameBudget(),
    finish: 'classic',
    renderer: {
      setSize(width, height) {
        Object.assign(canvas, { width, height })
      },
    },
  })
  function pixels(walk) {
    view.setPixelSize(walk)
    return [canvas.width, canvas.height, canvas.style.imageRendering]
  }
  assert.deepEqual(pixels(false), [1920, 1080, 'auto'])
  assert.deepEqual(pixels(true), [1920, 1080, 'auto'])
  view.budget.select('fast')
  assert.deepEqual(pixels(true), [1280, 720, 'auto'])
  view.finish = 'pixel'
  assert.deepEqual(pixels(true), [480, 270, 'pixelated'])
  view.finish = 'fine'
  assert.deepEqual(pixels(false), [960, 540, 'pixelated'])
  assert.deepEqual(pixels(true), [960, 540, 'pixelated'])
  view.w = 1280
  view.h = 720
  assert.deepEqual(pixels(true), [1280, 720, 'pixelated'])
  view.w = 2560
  view.h = 1440
  assert.deepEqual(pixels(false), [1280, 720, 'pixelated'])
  view.budget = new FrameBudget(true)
  assert.deepEqual(pixels(false), [640, 360, 'pixelated'])
  view.w = 1920
  view.h = 1080
  assert.deepEqual(pixels(true), [640, 360, 'pixelated'])
})

test('Pixels reaches the overhead view on phones and stays in first person on desktop', () => {
  const canvas = { style: {} }
  const view = Object.assign(Object.create(View.prototype), {
    canvas,
    budget: new FrameBudget(),
    finish: 'pixel',
    renderer: { setSize: (width, height) => Object.assign(canvas, { width, height }) },
  })
  function pixels(w, h, walk) {
    Object.assign(view, { w, h })
    view.setPixelSize(walk)
    return [canvas.width, canvas.height, view.indexed]
  }
  globalThis.devicePixelRatio = 3
  assert.deepEqual(pixels(390, 844, false), [293, 633, true])
  globalThis.devicePixelRatio = 2
  assert.deepEqual(pixels(390, 844, false), [390, 844, true])
  delete globalThis.devicePixelRatio
  assert.deepEqual(pixels(390, 844, true), [195, 422, true])
  assert.deepEqual(pixels(1920, 1080, false), [1920, 1080, false])
  assert.deepEqual(pixels(1920, 1080, true), [480, 270, true])
  view.finish = 'fine'
  assert.deepEqual(pixels(390, 844, false), [390, 844, false])
})

test('walking starts with a reusable entrance view and invalidates it as soon as the guest moves', () => {
  const camera = new T.PerspectiveCamera(70, 16 / 9, 0.075, 116)
  const walk = new SceneryCache()
  const view = {
    world: new T.Group(),
    canvas: { width: 640, height: 360 },
    camera,
    walkCam: camera,
    s: {},
    lighting: 0,
    lowPower: true,
  }
  assert.ok(walk.use(view, false))
  assert.equal(walk.valid, false)
  walk.valid = true
  assert.ok(walk.use(view, false))
  assert.ok(walk.valid)
  camera.rotateY(0.01)
  camera.updateMatrixWorld()
  assert.equal(walk.use(view, false), false)
  assert.equal(walk.valid, false)
  assert.ok(walk.use(view, false))
  camera.position.z++
  camera.updateMatrixWorld()
  assert.equal(walk.use(view, false), false)
})

test('a still camera reuses opaque scenery while drawing the live train and transparent water', () => {
  const cache = new SceneryCache()
  const scene = new T.Scene()
  const water = new T.Mesh()
  water.material.transparent = true
  water.userData.ground = true
  const track = new T.Mesh()
  track.userData.staticShadow = true
  const train = new T.Mesh()
  const background = (scene.background = new T.Color())
  const camera = new T.OrthographicCamera()
  const view = {
    camera,
    lowPower: true,
    lighting: 0,
    canvas: { width: 768, height: 432 },
    s: {},
    world: scene.add(track, train, water),
    sun: new T.DirectionalLight(),
    fill: new T.HemisphereLight(),
  }
  const passes = []
  const renderer = {
    autoClear: true,
    setRenderTarget() {},
    render(level, eye) {
      if (level !== scene) return
      passes.push([track, train, water].map((o) => eye.layers.test(o.layers)))
    },
  }
  cache.prepare(view)
  assert(!cache.use(view, false))
  for (let i = 0; i < 2; i++) {
    assert(cache.use(view, false))
    cache.draw(renderer, scene, camera, view.canvas)
    assert.equal(scene.background, background)
    assert.equal(renderer.autoClear, true)
    assert(camera.layers.test(track.layers))
  }
  assert.deepEqual(passes, [
    [true, false, false],
    [false, true, true],
    [false, true, true],
  ])
  camera.position.x++
  camera.updateMatrixWorld()
  assert(!cache.use(view, false))
  assert(!cache.valid)
  assert(cache.use(view, false))
  camera.zoom++
  camera.updateProjectionMatrix()
  assert(!cache.use(view, false))
  assert(cache.use(view, false))
  view.canvas.width++
  assert(!cache.use(view, false))
  assert(!cache.use(view, true))
  view.s.draft = {}
  assert(!cache.use(view, false))
  view.s.draft = null
  view.lighting = 2
  assert(!cache.use(view, false))
})

test('orthographic pans reuse colour and depth with the correct offsets and a fresh final zoom', () => {
  const camera = new T.OrthographicCamera(-16, 16, 9, -9, 1, 201)
  const scene = new T.Scene()
  scene.fog = new T.Fog(0xaaccff, 90, 155)
  const view = {
    camera,
    parkCam: camera,
    lowPower: true,
    lighting: 0,
    canvas: { width: 800, height: 450 },
    s: {},
    world: scene,
    sun: new T.DirectionalLight(),
    fill: new T.HemisphereLight(),
  }
  const cache = new SceneryCache()
  const lights = new T.Mesh()
  lights.userData.staticShadow = true
  lights.geometry.setAttribute('bulb', new T.Float32BufferAttribute([5], 1))
  scene.add(lights)
  cache.prepare(view)
  assert(!cache.fixed.includes(lights))
  let captures = 0
  const renderer = {
    autoClear: true,
    setRenderTarget() {},
    render(level, eye) {
      if (eye === cache.expanded) {
        captures++
        assert(scene.fog.near > camera.far)
        assert(eye.projectionMatrix.elements[0] < camera.projectionMatrix.elements[0])
      }
    },
  }
  const draw = (now) => {
    camera.updateMatrixWorld()
    const projection = camera.projectionMatrix.clone()
    if (!cache.use(view, false, now)) return false
    cache.draw(renderer, scene, camera, view.canvas)
    assert.equal(scene.fog.near, 90)
    assert.equal(scene.fog.far, 155)
    assert(camera.projectionMatrix.equals(projection))
    return true
  }
  assert(!draw(0))
  assert(draw(16))
  camera.position.set(3.01, -2.01, 5)
  assert(draw(32))
  assert.equal(captures, 1)
  assert.equal(cache.offset.x, cache.padX + 75)
  assert.equal(cache.offset.y, cache.padY - 50)
  assert.equal(cache.offset.z, 0.025)
  assert(Math.abs(cache.snapX) <= 1 / 800)
  camera.position.set(12, 0, 0)
  assert(draw(48))
  assert.equal(captures, 2)
  camera.zoom = 1.2
  camera.updateProjectionMatrix()
  assert(draw(64))
  assert.equal(captures, 2)
  assert(Math.abs(cache.ratio.value - 1 / 1.2) < 1e-8)
  assert(draw(200))
  assert.equal(captures, 3)
  assert.equal(cache.ratio.value, 1)
  camera.rotation.y += 0.1
  assert(!draw(216))
  assert(draw(232))
  assert.equal(captures, 4)
  view.lighting = 2
  assert(!draw(248))
  assert(draw(264))
  assert.equal(captures, 5)
})

test('stationary scenery shadows are cached separately from moving train shadows', () => {
  const scene = new T.Scene()
  const building = new T.Mesh()
  const train = new T.Mesh()
  building.castShadow = train.castShadow = true
  building.userData.staticShadow = true
  scene.add(building, train)
  const sun = new T.DirectionalLight()
  sun.position.set(-22, 35, 11)
  const shadows = new SceneryShadows(sun)
  let passes = 0
  const renderer = {
    capabilities: { maxTextureSize: 4096 },
    shadowMap: {},
    getRenderTarget() {
      return null
    },
    setRenderTarget() {},
    render(scene, camera) {
      passes++
      assert.equal(scene.overrideMaterial, shadows.depth)
      assert.ok(camera.layers.test(building.layers))
      assert.ok(!camera.layers.test(train.layers))
    },
  }
  const view = { renderer, scene, sun }
  shadows.prepare(scene)
  shadows.update(view, false)
  assert.equal(scene.overrideMaterial, null)
  assert.ok(!sun.shadow.camera.layers.test(building.layers))
  assert.ok(sun.shadow.camera.layers.test(train.layers))
  train.position.x++
  shadows.update(view, false)
  assert.equal(passes, 1)
  sun.position.set(-30, 19, -15)
  shadows.update(view, false)
  shadows.update(view, true)
  view.lowPower = true
  shadows.update(view, true)
  shadows.prepare(scene)
  shadows.update(view, true)
  assert.equal(passes, 5)
  // A change to Three's lighting chunks should fail here before shadows disappear.
  const shader = { uniforms: {}, fragmentShader: T.ShaderLib.lambert.fragmentShader }
  shadePark(shader)
  assert.match(shader.fragmentShader, /parkShadow\( directionalShadowMap/)
  assert.equal(shader.uniforms.staticDepth.value, shadows.map.depthTexture)
})

test('reflection visibility uses separate ponds and preserves UVs when cropped', () => {
  const lake = new Lake()
  const park = { land: {} }
  for (const x of [-12, 12]) lake.tile(park, x, 0, 0)
  const surface = lake.build(new T.Scene())
  const mirror = new Reflections()
  const camera = new T.OrthographicCamera(-5, 5, 3, -3, 0.1, 100)
  camera.position.set(0, 8, 8)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  assert.equal(mirror.visibleArea(surface, camera), false)
  camera.position.x = 10
  camera.updateMatrixWorld()
  assert.equal(mirror.visibleArea(surface, camera), true)
  mirror.target.setSize(640, 384)
  const point = new T.Vector3(12, 0, 0)
  const original = point.clone().project(camera)
  assert.ok(mirror.crop(camera))
  const cropped = point.clone().project(camera)
  const vp = mirror.target.viewport
  assert.ok(vp.z < 160 && vp.w < 96)
  assert.ok(Math.abs(vp.x + ((cropped.x + 1) * vp.z) / 2 - (original.x + 1) * 320) < 1e-6)
  assert.ok(Math.abs(vp.y + ((cropped.y + 1) * vp.w) / 2 - (original.y + 1) * 192) < 1e-6)
})
