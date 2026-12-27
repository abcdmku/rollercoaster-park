import test from 'node:test'
import assert from 'node:assert/strict'
import { T } from '../src/kit.js'
import { avatar, guests } from '../src/people.js'

function crowd(people) {
  const scene = new T.Scene()
  const park = { time: 0, land: {}, litter: [], people }
  const draw = guests(scene, park)
  const parts = () => scene.children.filter((layer) => layer.visible && layer.count)
  return {
    park,
    draw,
    parts,
    compact: () => parts().find((layer) => layer.geometry.attributes.guestPose),
    instances: () => parts().reduce((n, layer) => n + layer.count, 0),
    triangles: () => parts().reduce((n, layer) => n + (layer.count * layer.geometry.index.count) / 3, 0),
    vertices: () =>
      parts().reduce((n, layer) => n + layer.count * layer.geometry.attributes.position.count, 0),
    joints() {
      const pose = this.compact()?.geometry.attributes.guestPose
      if (pose) return [pose.getY(0)]
      return parts()
        .filter((layer) => layer.count === 2)
        .map((layer) => layer.instanceMatrix.array.slice(0, 32))
    },
  }
}

const person = (x, z, seed = 1) => ({ id: seed + 1, seed, line: [x, z], dir: 0, route: [] })

test('a friend keeps a free head pivot and flat sneaker soles on the walking plane', () => {
  const friend = avatar({ slot: 1, color: '#2295bd' })
  const bounds = new T.Box3()
  for (const leg of friend.legs) {
    bounds.setFromObject(leg)
    assert.ok(Math.abs(bounds.min.y) < 1e-6)
    const pos = leg.geometry.attributes.position
    const sole = Array.from({ length: pos.count }, (_, i) =>
      new T.Vector3().fromBufferAttribute(pos, i),
    ).filter((v) => Math.abs(v.y + leg.position.y) < 1e-6)
    bounds.setFromPoints(sole)
    assert.ok(bounds.max.z - bounds.min.z > 0.12)
    assert.ok(bounds.max.x - bounds.min.x > 0.07)
  }
  bounds.setFromObject(friend.head)
  const brim = bounds.max.z
  friend.head.rotation.y = Math.PI / 2
  bounds.setFromObject(friend.head)
  assert.ok(brim > 0.2 && Math.abs(bounds.max.x - brim) < 1e-6)
})

test('close-up costumes have no zero-area faces or duplicate tip triangles', () => {
  const group = crowd(Array.from({ length: 15 }, (_, i) => person(i, 0, i)))
  group.draw(0)
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  for (const layer of group.parts()) {
    const {
      index,
      attributes: { position },
    } = layer.geometry
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(position, index.getX(i))
      b.fromBufferAttribute(position, index.getX(i + 1))
      c.fromBufferAttribute(position, index.getX(i + 2))
      assert.ok(b.sub(a).cross(c.sub(a)).lengthSq() > 1e-16)
    }
  }
  assert.ok(group.triangles() < 15 * 1400)
  // Keep the close-up outfits, but don't submit a fresh set of vertices
  // for each face in every shirt, sleeve and shoe.
  assert.ok(group.vertices() < 15 * 1100)
})

test('distant groups retain their poses and use fewer faces within the same draw budget', () => {
  const camera = new T.OrthographicCamera(-20, 20, 11.25, -11.25, 0.1, 80)
  const people = Array.from({ length: 15 }, (_, i) => ({
    ...person(i, -2, i),
    queuing: true,
    lineMoving: true,
  }))
  const group = crowd(people)
  group.draw(0.41, null, false, camera, 1080)
  const medium = group.triangles()
  const pose = () => group.compact().geometry.attributes.guestPose.array.slice(0, people.length * 4)
  const original = pose()
  group.draw(0.41, null, false, camera, 432, false, null, true)
  assert.equal(group.parts().length, 2)
  assert.deepEqual(pose(), original)
  assert.ok(group.triangles() < medium * 0.72)
  assert.ok(group.triangles() <= people.length * 80)
  assert.ok(group.vertices() <= people.length * 80)
})

test('reusable batches hide in cutaway view and draw the current park after a reload', () => {
  const scene = new T.Scene()
  let park = { time: 0, land: {}, litter: [], people: [person(0, -2)] }
  const draw = guests(scene, () => park)
  const count = () => scene.children.reduce((n, layer) => n + (layer.visible ? layer.count : 0), 0)
  draw(0)
  assert.equal(count(), 6)
  draw(0, null, false, null, 720, true)
  assert.ok(scene.children.every((layer) => !layer.visible))
  park = { ...park, people: [person(0, -2), person(1, -2, 2)] }
  draw(0)
  assert.equal(count(), 12)
})

test('map crowds preserve all outfits and limbs with a fraction of the close-up geometry', () => {
  const group = crowd(
    Array.from({ length: 600 }, (_, i) => person((i % 30) - 15, -1 - Math.floor(i / 30), i)),
  )
  const camera = new T.OrthographicCamera(-22, 22, 22, -22, 0.1, 80)
  group.draw(0, null, false, camera, 4000)
  const full = group.triangles()
  assert.equal(group.instances(), 600 * 6)
  group.draw(0, null, false, camera, 900)
  // One animated mesh for every costume, plus a contact shadow.
  assert.equal(group.parts().length, 2)
  assert.equal(group.instances(), 600 * 2)
  const { guestPose, guestPart, position } = group.compact().geometry.attributes
  assert.equal(guestPart.count, position.count)
  assert.deepEqual(
    new Set(Array.from({ length: guestPart.count }, (_, i) => guestPart.getY(i))),
    new Set([0, 1, -1, 2, -2]),
  )
  for (let i = 0; i < 600; i++) assert.equal(guestPose.getX(i), i % 15)
  assert.ok(group.triangles() < full / 8)
  group.draw(0, null, false, camera, 900, true)
  assert.equal(group.instances(), 0)
})

test('perspective crowds cull offscreen people and retain visible reflections', () => {
  const group = crowd([person(0, -2), person(20, -2), person(0, 2)])
  const camera = new T.PerspectiveCamera(60, 1, 0.075, 100)
  group.draw(0, null, false, camera, 720)
  const close = group.triangles()
  assert.equal(group.instances(), 6)
  group.park.people[0].line[1] = -30
  group.draw(0, null, false, camera, 720)
  assert.equal(group.instances(), 2)
  assert.ok(group.triangles() < close / 8)
  group.park.people[0].line[1] = -2
  camera.position.y = -2
  camera.updateMatrixWorld()
  group.draw(0, null, false, camera, 720)
  assert.equal(group.instances(), 0)
  group.draw(0, null, false, camera, 720, false, -0.75)
  assert.equal(group.instances(), 6)
})

test('a balloon can stay on screen after its guest passes below the camera', () => {
  const group = crowd([person(0, -2), { ...person(1, -2, 2), balloon: true }])
  const camera = new T.OrthographicCamera(-2, 2, 0.1, -0.1, 0.1, 80)
  camera.position.y = 1.07
  camera.updateMatrixWorld()
  group.draw(0, null, false, camera, 432, false, null, true)
  // Only the balloon carrier's outfit, four limbs, balloon and shadow.
  assert.equal(group.instances(), 7)
  camera.position.y = 1.6
  camera.updateMatrixWorld()
  group.draw(0, null, false, camera, 432, false, null, true)
  assert.equal(group.instances(), 0)
})

test('queued guests take steps only while advancing, in both levels of detail', () => {
  const p = { ...person(0, -2), queuing: true, lineMoving: false }
  const group = crowd([p])
  const camera = new T.OrthographicCamera(-10, 10, 10, -10, 0.1, 80)
  for (const height of [640, 1800]) {
    group.draw(0, null, false, camera, height)
    const idle = group.joints()
    assert.equal(idle.length, height === 640 ? 1 : 2)
    group.draw(0.5, null, false, camera, height)
    assert.deepEqual(group.joints(), idle)
    p.lineMoving = true
    group.draw(0.6, null, false, camera, height)
    group.joints().forEach((pair, i) => assert.notDeepEqual(pair, idle[i]))
    p.lineMoving = false
  }
})

test('the compact rig keeps occupied hands still and the full model up close in low-power mode', () => {
  const personWithBag = { ...person(-0.4, -2), souvenir: true }
  const personWithBalloon = { ...person(0.4, -2, 2), balloon: true }
  const group = crowd([personWithBag, personWithBalloon])
  const camera = new T.OrthographicCamera(-5, 5, 5, -5, 0.1, 80)
  group.draw(0, null, false, camera, 900)
  assert.equal(group.compact(), undefined)
  group.draw(0, null, false, camera, 900, false, null, true)
  const pose = group.compact().geometry.attributes.guestPose
  assert.equal(pose.getZ(0), 0)
  assert.equal(pose.getW(0), 1)
  assert.equal(pose.getZ(1), 1)
  assert.equal(pose.getW(1), 0)
  group.draw(0, null, false, camera, 1500, false, null, true)
  assert.equal(group.compact(), undefined)
  assert.equal(group.instances(), 14)
})
