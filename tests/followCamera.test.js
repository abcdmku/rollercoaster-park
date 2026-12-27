import test from 'node:test'
import assert from 'node:assert/strict'
import { T, V } from '../src/kit.js'
import { FollowMove } from '../src/followCamera.js'
import { guestPosition, trackVisitor } from '../src/walk.js'

const fog = () => new T.Fog(0xffffff, 8, 74)
function view(camera) {
  return { camera, scene: { fog: fog() }, cx: 4, cz: 3 }
}
function eyes() {
  const cam = new T.PerspectiveCamera(70, 1.5, 0.026, 116)
  cam.position.set(-3, 0.695, 2)
  cam.rotation.set(0.08, -1, 0, 'YXZ')
  return cam
}

test('both park projections keep their initial framing and ease into the live eyes', () => {
  const focus = V(4, 1.6, 3)
  for (const source of [
    new T.OrthographicCamera(-15, 15, 10, -10, 0.1, 240),
    new T.PerspectiveCamera(50, 1.5, 0.07, 190),
  ]) {
    source.position.set(29, 22, 28)
    source.lookAt(focus)
    source.updateMatrixWorld()
    const original = source.matrixWorld.clone()
    const approach = new FollowMove({ ...view(source), cam: source })
    const live = eyes()
    const first = approach.sample(live, fog(), 500)
    first.updateMatrixWorld()
    const point = V(4, 2, 0).applyQuaternion(source.quaternion).add(focus)
    const p = point.clone().project(source),
      q = point.clone().project(first)
    assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 1e-6)
    assert.ok(point.clone().project(first).z < 1)
    live.position.x += 2
    const mid = approach.sample(live, fog(), 1100)
    assert.notEqual(mid, live)
    assert.ok(mid.position.distanceTo(live.position) > 1)
    live.position.z += 1
    const last = approach.sample(live, fog(), 1699)
    assert.ok(last.position.distanceTo(live.position) < 0.001)
    assert.ok(last.quaternion.angleTo(live.quaternion) < 0.001)
    assert.equal(approach.sample(live, fog(), 1700), live)
    assert.ok(source.matrixWorld.equals(original))
  }
})

test('boarding partway through the descent preserves the current camera', () => {
  const park = new T.OrthographicCamera(-15, 15, 10, -10, 0.1, 240)
  park.position.set(50, 38, 50)
  park.lookAt(4, 1.6, 3)
  const approach = new FollowMove({ ...view(park), cam: park })
  const foot = eyes(),
    seat = eyes(),
    mist = fog()
  seat.position.set(9, 4, 12)
  seat.rotation.set(-0.35, 0.8, 0.7, 'YXZ')
  approach.sample(foot, fog(), 0)
  const moving = approach.sample(foot, mist, 235)
  const second = new FollowMove({ ...view(moving), scene: { fog: mist }, approach })
  const frame = second.sample(seat, fog(), 235)
  assert.ok(frame.position.distanceTo(moving.position) < 1e-6)
  assert.ok(frame.quaternion.angleTo(moving.quaternion) < 1e-6)
  assert.equal(frame.fov, moving.fov)
  assert.equal(second.sample(seat, fog(), 1600), seat)
})

test('short turns across the yaw wrap stay level and use the shortest arc', () => {
  const from = eyes(),
    to = eyes()
  from.rotation.y = Math.PI - 0.05
  to.rotation.y = -Math.PI + 0.05
  const move = new FollowMove(view(from))
  move.sample(to, fog(), 30)
  const middle = move.sample(to, fog(), 315)
  assert.ok(Math.abs(middle.rotation.y - Math.PI) < 0.0001)
  assert.ok(Math.abs(middle.rotation.z) < 1e-6)
  assert.equal(move.sample(to, fog(), 600), to)
})

test('following lines up with the rendered guest and their current heading immediately', () => {
  const guest = { x: 3, z: 4, u: 0.5, dir: 0, seed: 7, route: [[4, 4]] }
  const p = { watch: 5, x: 3, z: 4, yaw: 0, pitch: 0.08 }
  trackVisitor(p, guest, {}, 0, false, true)
  assert.deepEqual([p.x, p.z], guestPosition(guest))
  assert.equal(p.yaw, Math.PI / 2)
  guest.queuing = true
  guest.line = [3.28, 4.18]
  trackVisitor(p, guest, {}, 0, true, true)
  assert.deepEqual([p.x, p.z], guest.line)
})
