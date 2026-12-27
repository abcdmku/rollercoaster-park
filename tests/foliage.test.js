import assert from 'node:assert/strict'
import test from 'node:test'
import { T, Kit } from '../src/kit.js'
import { newPark } from '../src/park.js'
import { buildScenery, landscape, optimizeTrees, restoreTrees, tree } from '../src/world.js'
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

test('tree silhouettes and painted vertices are deterministic within each detail budget', () => {
  for (const type of ['pine', 'oak', 'pink']) {
    for (const [detail, max] of [
      ['fast', 170],
      ['normal', 370],
      ['full', 1150],
    ]) {
      const a = new Kit(),
        b = new Kit()
      tree(a, type, 21, false, detail)
      tree(b, type, 21, false, detail)
      assert.deepEqual(a.p, b.p)
      assert.deepEqual(a.c, b.c)
      assert.ok(a.indices / 3 <= max)
      const shades = new Set()
      for (let i = 0; i < a.vertices; i++) {
        shades.add(a.c.subarray(3 * i, 3 * i + 3).join(','))
      }
      assert.ok(shades.size >= 16, type + ' has colour variation on the model')
      const g = a.mesh().geometry
      g.computeBoundingBox()
      assert.ok(g.boundingBox.min.y <= 0.001)
      assert.ok(g.boundingBox.max.y >= 2.2 && g.boundingBox.max.y <= 2.8)
    }
  }
})

test('level paths meet edge to edge with no interior walls', () => {
  const world = new T.Group()
  landscape({ land: {}, paths: { '0,0': 'brick', '1,0': 'plank' }, objects: [] }, world, [])
  const ground = world.children.find((o) => o.userData.ground)
  const { position, normal } = ground.geometry.attributes
  const seam = []
  for (let i = 0; i < position.count; i++) {
    if (position.getX(i) !== 0.5 || Math.abs(position.getZ(i)) > 0.5 || position.getY(i) <= 0) continue
    assert.equal(normal.getX(i), 0, 'no fascia along this shared edge')
    if (normal.getY(i) === 1) seam.push(position.getZ(i))
  }
  assert.deepEqual(seam.sort(), [-0.5, -0.5, 0.5, 0.5])
})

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
