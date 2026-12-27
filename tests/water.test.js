import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Lake, Reflections } from '../src/water.js'

function setup(camera = new T.OrthographicCamera(-5, 5, 3, -3, 0.1, 100)) {
  const scene = new T.Scene()
  const world = new T.Group()
  scene.add(world)
  const ponds = new Lake()
  for (const x of [-12, 12]) ponds.tile({ land: {} }, x, 0, 0)
  const lake = ponds.build(world)
  const water = new Reflections()
  const view = {
    camera,
    lake,
    world,
    scene,
    reflections: true,
    budget: { mode: 'auto' },
    s: { time: 0 },
    lighting: 0,
    renderer: {
      shadowMap: { needsUpdate: false },
      passes: 0,
      getDrawingBufferSize(v) {
        return v.set(1920, 1080)
      },
      setRenderTarget() {},
      render() {
        this.passes++
        assert(!lake.visible)
      },
    },
  }
  camera.position.set(12, 8, 8)
  camera.lookAt(12, 0, 0)
  function frame(force = false) {
    camera.updateMatrixWorld()
    water.update(view, force)
    assert(lake.visible)
    return view.renderer.passes
  }
  return { view, camera, water, frame }
}

test('isometric pans and small zoom steps keep reflections aligned between animation updates', () => {
  const { camera, water, view, frame } = setup()
  assert.equal(frame(), 1)
  const vp = water.target.viewport
  assert(water.target.scissorTest && vp.equals(water.target.scissor))
  assert(vp.z < 180 && vp.w < 100)
  const toMirror = (point) => point.clone().applyMatrix4(water.capture)
  const onLake = new T.Vector3(12.07, 0, 0.15)
  const captured = toMirror(onLake)
  const projected = onLake.clone().project(water.eye)
  assert(
    Math.abs(vp.x + ((projected.x + 1) * vp.z) / 2 - ((captured.x + 1) * water.target.width) / 2) < 1e-6,
  )
  assert(
    Math.abs(vp.y + ((projected.y + 1) * vp.w) / 2 - ((1 - captured.y) * water.target.height) / 2) <
      1e-6,
  )
  camera.position.x += 0.15
  assert.equal(frame(), 1)
  camera.zoom = 1.02
  camera.updateProjectionMatrix()
  assert.equal(frame(), 1)
  assert(toMirror(onLake).equals(captured))
  view.s.time = 1 / 24
  assert.equal(frame(), 2)
  camera.zoom = 1.5
  camera.updateProjectionMatrix()
  assert.equal(frame(), 3)
  camera.position.x = 0
  assert.equal(frame(), 3, 'no water in the middle')
  camera.position.x = -12
  assert.equal(frame(), 4, 'other pond comes into view')
  camera.position.z += 1.3
  assert.equal(frame(), 5, 'redraw after large change in fog depth')
  camera.rotateY(0.01)
  assert.equal(frame(), 6, 'a new viewing direction needs new reflected rays')
})

test('a fixed-eye turn reuses rays but walking, lighting changes, edits and Full detail redraw', () => {
  const { camera, view, frame } = setup(new T.PerspectiveCamera(60, 16 / 9, 0.1, 100))
  assert.equal(frame(), 1)
  camera.rotateY(0.01)
  assert.equal(frame(), 1)
  camera.position.x += 0.01
  assert.equal(frame(), 2)
  camera.rotateY(0.15)
  assert.equal(frame(), 3, 'turn exceeds the captured area')
  view.lighting = 1
  assert.equal(frame(), 4)
  assert.equal(frame(true), 5)
  view.lowPower = true
  assert.equal(frame(), 5)
  view.lowPower = false
  assert.equal(frame(), 6)
  view.budget.mode = 'full'
  assert.equal(frame(), 7)
  camera.rotateY(-0.01)
  assert.equal(frame(), 8)
  view.supersample = true
  assert.equal(frame(), 9)
  assert.equal(frame(), 10)
})
