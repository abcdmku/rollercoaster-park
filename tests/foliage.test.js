import assert from 'node:assert/strict'
import test from 'node:test'
import { T } from '../src/kit.js'
import { newPark } from '../src/park.js'
import { buildScenery, optimizeTrees, restoreTrees } from '../src/world.js'
import { View } from '../src/view.js'

function setup() {
  const world = new T.Group()
  const s = newPark('pine')
  buildScenery(s, world, [])
  const camera = new T.OrthographicCamera(-20, 20, 11.25, -11.25, 0.1, 240)
  camera.position.set(52, 44.1, 52)
  camera.lookAt(0, 1.6, 0)
  camera.updateMatrixWorld()
  return { s, world, camera, sceneryShadows: {}, trees: world.children.filter((m) => m.userData.forest) }
}

test('tree detail reduces submitted triangles and keeps shadows stable while panning', () => {
  const view = setup()
  const { trees, camera } = view
  const ranges = () => trees.map((m) => ({ ...m.geometry.drawRange }))
  const original = ranges()
  const total = () => trees.reduce((n, m) => n + (m.count * m.geometry.drawRange.count) / 3, 0)
  const draw = (mode) => {
    view.budget = { mode }
    view.lowPower = mode === 'fast'
    restoreTrees(view)
    const shadows = ranges()
    optimizeTrees(view)
    assert.deepEqual(ranges(), shadows)
    for (const m of trees) {
      assert.ok(m.userData.staticShadow)
      const { start, count } = m.geometry.drawRange
      assert.ok(start >= 0 && count > 0 && start + count <= m.geometry.index.count)
    }
    return total()
  }
  const full = draw('full')
  assert.ok(full > 0)
  assert.deepEqual(ranges(), original)
  const normal = draw('auto')
  assert.ok(normal < full * 0.55)
  assert.ok(draw('fast') < normal * 0.6)
  assert.ok(view.sceneryShadows.invalid)
  const fast = ranges()
  view.sceneryShadows.invalid = false
  camera.position.x += 2
  camera.updateMatrixWorld()
  draw('fast')
  assert.deepEqual(ranges(), fast)
  assert.equal(view.sceneryShadows.invalid, false)
  view.supersample = true
  draw('auto')
  assert.deepEqual(ranges(), original)
  assert.ok(view.sceneryShadows.invalid)
})

test('a stationary camera sees edits that change which tree is hidden in a batch', () => {
  const view = setup()
  optimizeTrees(view)
  const mesh = view.trees.find((m) => m.count >= 2 && m.count < m.userData.forest.length)
  const key = (i) => {
    const data = mesh.instanceMatrix.array
    return Math.round(data[i * 16 + 12]) + ',' + Math.round(data[i * 16 + 14])
  }
  const first = key(0),
    second = key(1)
  for (const reserved of [first, second]) {
    restoreTrees(view)
    view.s.draft = { reserved: { [reserved]: 0 } }
    View.prototype.updateTrees.call(view)
    optimizeTrees(view)
    const visible = Array.from({ length: mesh.count }, (_, i) => key(i))
    assert.ok(!visible.includes(reserved))
    assert.ok(visible.includes(reserved === first ? second : first))
  }
})
