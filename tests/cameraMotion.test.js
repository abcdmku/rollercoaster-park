import test from 'node:test'
import assert from 'node:assert/strict'
import { CameraMotion } from '../src/cameraMotion.js'
import { View } from '../src/view.js'
import { T, V } from '../src/kit.js'

function camera(perspective = false) {
  const view = Object.assign(Object.create(View.prototype), {
    perspective,
    w: 1280,
    h: 720,
    cx: -2,
    cz: 4,
    yaw: 0.8,
    pitch: 0.58,
    zoom: 1.3,
    parkCam: new T.OrthographicCamera(-22, 22, 12, -12, 0.1, 240),
    orbitCam: new T.PerspectiveCamera(50, 1, 0.07, 190),
  })
  view.cameraUpdate()
  return new CameraMotion(view)
}

test('wheel bursts keep the same point under the pointer throughout a zoom in both projections', () => {
  for (const perspective of [false, true]) {
    const motion = camera(perspective)
    const v = motion.view
    const point = V(4, 0.3, 1)
    const p = point.clone().project(v.cam)
    const clientX = ((1 + p.x) * v.w) / 2
    const clientY = ((1 - p.y) * v.h) / 2
    for (const deltaY of [-30, -40, -50]) motion.wheel({ clientX, clientY, deltaY })
    assert.equal(v.zoom, 1.3)
    const target = 1.3 * Math.exp(120 * 0.0014)
    for (const dt of [0.016, 0.04, 0.02, 0.02]) {
      const previous = v.zoom
      assert(motion.advance(dt))
      assert(v.zoom > previous)
      const now = point.clone().project(v.cam)
      assert(Math.hypot(p.x - now.x, p.y - now.y) < 1e-10)
    }
    assert(Math.abs(v.zoom - target) < 1e-10)
    assert(!motion.advance(0.016))
  }
})

test('quarter turns compose and use elapsed time independently of frame rate', () => {
  const a = camera(),
    b = camera()
  for (const motion of [a, b]) motion.turn(1)
  for (let i = 0; i < 5; i++) a.advance(0.016)
  b.advance(0.08)
  assert(Math.abs(a.view.yaw - b.view.yaw) < 1e-10)
  assert(a.view.yaw > 0.8 && a.view.yaw < 0.8 + Math.PI / 2)
  a.turn(1)
  a.advance(0.2)
  assert.equal(a.view.yaw, 0.8 + Math.PI)
  assert.equal(a.view.pitch, Math.PI / 6)
  b.cancel()
  assert(!b.advance(0.2))
})

test('reduced motion applies line and page wheel input immediately and honors zoom limits', () => {
  const motion = camera()
  const v = motion.view
  const center = { clientX: v.w / 2, clientY: v.h / 2 }
  motion.wheel({ ...center, deltaMode: 1, deltaY: -3 })
  motion.turn(-1)
  assert(motion.advance(0.001, true))
  assert.equal(v.yaw, 0.8 - Math.PI / 2)
  assert.equal(v.zoom, 1.3 * Math.exp(96 * 0.0014))
  assert(!motion.advance(0.016))
  for (let i = 0; i < 8; i++) motion.wheel({ ...center, deltaMode: 2, deltaY: 1 })
  motion.advance(0.001, true)
  assert.equal(v.zoom, 0.5)
  motion.zoomBy(10)
  motion.advance(0.001, true)
  assert.equal(v.zoom, 3.8)
  assert.deepEqual([v.cx, v.cz], [-2, 4])
})
