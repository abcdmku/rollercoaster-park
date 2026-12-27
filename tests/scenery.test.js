import assert from 'node:assert/strict'
import test from 'node:test'
import { Kit, T, V } from '../src/kit.js'
import { newPark } from '../src/park.js'
import { View } from '../src/view.js'
import { buildScenery, optimizeTrees, restoreTrees, retainScenery } from '../src/world.js'

test('indexed primitives preserve faces, linear colours and shadow normals', () => {
  const k = new Kit()
  k.blob(0x1435fb, 0, 0, 0, 1)
  const g = k.mesh().geometry
  const { position, color, normal } = g.attributes
  const ref = new T.DodecahedronGeometry(0.5)
  const tint = new T.Color(0x1435fb)
  assert.equal(g.index.count, ref.attributes.position.count)
  assert.ok(position.count < g.index.count)
  for (let i = 0; i < g.index.count; i++) {
    const j = g.index.getX(i)
    assert.deepEqual(
      V().fromBufferAttribute(position, j),
      V().fromBufferAttribute(ref.attributes.position, i),
    )
    const expected = V().fromBufferAttribute(ref.attributes.normal, i)
    assert.ok(V().fromBufferAttribute(normal, j).distanceTo(expected) < 0.00004)
    assert.ok(
      V()
        .fromBufferAttribute(color, j)
        .distanceTo(V(tint.r, tint.g, tint.b)) < 0.00002,
    )
  }
  for (let i = 0; i < 2800; i++) k.box(0, i, 0, 0, 1, 1, 1)
  const large = k.mesh().geometry
  assert.equal(large.index.array.BYTES_PER_ELEMENT, 4)
  assert.ok(large.index.array.at(-1) >= 65536)
  assert.equal(g.index.array.BYTES_PER_ELEMENT, 2)
})

test('the main camera culls trees without changing reservations, reflections or shadows', () => {
  const s = newPark('pine'),
    world = new T.Group(),
    camera = new T.OrthographicCamera(-6, 6, 6, -6, 0.1, 160)
  buildScenery(s, world, [])
  const forest = world.children.filter((m) => m.userData.forest)
  const tree = s.objects.find((b) => b.type === 'oak')
  s.draft = { reserved: { [tree.x + ',' + tree.z]: 0 } }
  View.prototype.updateTrees.call({ s, world })
  const baseline = forest.map((m) => [
    m.count,
    m.userData.reflectedCount,
    m.instanceMatrix.array.slice(),
  ])
  const count = () => forest.reduce((total, m) => total + m.count, 0)
  const all = count()
  assert.ok(baseline.some(([, reflected]) => reflected > 0))
  for (const x of [-18, 12, 22]) {
    camera.position.set(x, 25, 5)
    camera.lookAt(x, 0, 0)
    camera.updateMatrixWorld()
    optimizeTrees({ world, camera })
    assert.ok(count() > 0 && count() < all / 2)
    restoreTrees({ world })
    for (const [i, mesh] of forest.entries()) {
      const [n, reflected, matrices] = baseline[i]
      assert.equal(mesh.count, n)
      assert.equal(mesh.userData.reflectedCount, reflected)
      assert.deepEqual(mesh.instanceMatrix.array, matrices)
    }
  }
})

test('construction reuses only scenery layers with unchanged geometry', () => {
  const s = newPark('pine')
  function rebuild(previous) {
    const world = new T.Group(),
      anims = []
    const lake = buildScenery(s, world, anims, retainScenery(s, previous?.world))
    const trees = world.children.find((m) => m.userData.forest)
    return { world, lake, trees, anims }
  }
  const initial = rebuild()
  s.objects.find((b) => b.type === 'wheel').color = 0x1435fb
  const repaint = rebuild(initial)
  assert.equal(initial.world.children.length, 0)
  assert.equal(repaint.lake, initial.lake)
  assert.equal(repaint.trees, initial.trees)
  assert.deepEqual(repaint.anims, initial.anims)
  s.paths['30,30'] = 'plank'
  const path = rebuild(repaint)
  assert.notEqual(path.lake, repaint.lake)
  assert.equal(path.trees, repaint.trees)
  s.objects.push({ id: s.next++, type: 'oak', x: 29, z: 30, rot: 0 })
  const planting = rebuild(path)
  assert.equal(planting.lake, path.lake)
  assert.notEqual(planting.trees, path.trees)
  s.land['30,29'] = { kind: 'water', h: 0 }
  const pond = rebuild(planting)
  assert.notEqual(pond.lake, planting.lake)
  assert.notEqual(pond.trees, planting.trees)
})
