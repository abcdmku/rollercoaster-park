import test from 'node:test'
import assert from 'node:assert/strict'
import { T } from '../src/kit.js'
import { guests } from '../src/people.js'

function crowd(people) {
  const scene = new T.Scene()
  const park = { time: 0, land: {}, litter: [], people }
  const draw = guests(scene, park)
  const parts = () => scene.children.filter((layer) => layer.visible && layer.count)
  return {
    park,
    draw,
    instances: () => parts().reduce((n, layer) => n + layer.count, 0),
    triangles: () => parts().reduce((n, layer) => n + (layer.count * layer.geometry.index.count) / 3, 0),
    joints: () =>
      parts()
        .filter((layer) => layer.count === 2)
        .map((layer) => layer.instanceMatrix.array.slice(0, 32)),
  }
}

const person = (x, z, seed = 1) => ({ id: seed + 1, seed, line: [x, z], dir: 0, route: [] })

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
  assert.equal(group.instances(), 600 * 6)
  assert.ok(group.triangles() < full / 4)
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
  assert.equal(group.instances(), 6)
  assert.ok(group.triangles() < close / 4)
  group.park.people[0].line[1] = -2
  camera.position.y = -2
  camera.updateMatrixWorld()
  group.draw(0, null, false, camera, 720)
  assert.equal(group.instances(), 0)
  group.draw(0, null, false, camera, 720, false, -0.75)
  assert.equal(group.instances(), 6)
})

test('queued guests take steps only while advancing, in both levels of detail', () => {
  const p = { ...person(0, -2), queuing: true, lineMoving: false }
  const group = crowd([p])
  const camera = new T.OrthographicCamera(-10, 10, 10, -10, 0.1, 80)
  for (const height of [640, 1800]) {
    group.draw(0, null, false, camera, height)
    const idle = group.joints()
    assert.equal(idle.length, 2)
    group.draw(0.5, null, false, camera, height)
    assert.deepEqual(group.joints(), idle)
    p.lineMoving = true
    group.draw(0.6, null, false, camera, height)
    group.joints().forEach((pair, i) => assert.notDeepEqual(pair, idle[i]))
    p.lineMoving = false
  }
})
