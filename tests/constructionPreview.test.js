import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { T, Kit } from '../src/kit.js'
import { drawDraft, highlight } from '../src/site.js'
import { nearestPlot } from '../src/build.js'
import { families, junctionLine } from '../src/families.js'
import { goods, pathY } from '../src/park.js'
import { catalogue, columns, imageFor } from '../src/thumbnails.js'

function previewView() {
  return {
    scene: new T.Scene(),
    world: new T.Group(),
    s: { land: {}, paths: {} },
    clear(group) {
      if (group) this.scene.remove(group)
    },
  }
}

test('dragging a layout moves the same model without invalidating the forest', () => {
  const view = previewView()
  drawDraft(view, null)
  view.treesDirty = false
  const plan = junctionLine()
  drawDraft(view, plan, null, true)
  const first = view.site
  const moved = { ...plan, x: 4, z: -7, base: 0.38 }
  drawDraft(view, moved, null, true)
  assert.equal(view.site, first)
  assert.deepEqual(view.site.position.toArray(), [4, 0.38, -7])
  assert.equal(view.treesDirty, false)
  drawDraft(view, moved, null, true, true)
  assert.notEqual(view.site, first)
  assert.deepEqual(view.site.position.toArray(), [0, 0, 0])
  const invalid = view.site
  drawDraft(view, { ...moved, dir: 1 }, null, true, true)
  assert.notEqual(view.site, invalid)
  assert.equal(view.scene.children.length, 1)

  view.s.draft = { ...plan, reserved: { '0,0': 0 } }
  drawDraft(view, view.s.draft, null, false)
  assert.equal(view.treesDirty, true)
  view.treesDirty = false
  view.s.draft = null
  drawDraft(view, null)
  assert.equal(view.treesDirty, true)
  assert.equal(view.scene.children.length, 0)
})

test('the tile overlay updates positions, tint and model when a brush grows and shrinks', () => {
  const view = previewView()
  const model = new Kit()
  model.box(0xffffff, 0, 0, 0, 1, 1, 1)
  highlight(view, [[0, 0]], true, model)
  const guide = view.guide
  assert.equal(guide.children.length, 3)
  highlight(
    view,
    [
      [2, -1],
      [4, 5],
    ],
    false,
  )
  assert.equal(view.guide, guide)
  assert.equal(guide.children.length, 2)
  for (const layer of guide.children) {
    assert.equal(layer.count, 2)
    assert.equal(layer.material.color.getHex(), 0xff3434)
    const m = new T.Matrix4()
    layer.getMatrixAt(1, m)
    assert.deepEqual(m.elements.slice(12, 15), [4, Math.fround(pathY(view.s, 4, 5) + 0.129), 5])
  }
  highlight(
    view,
    Array.from({ length: 65 }, (_, i) => [i - 32, 0]),
    true,
  )
  const larger = view.guide
  assert.equal(view.scene.children.length, 1)
  assert.equal(larger.children[0].count, 65)
  highlight(view, [[2, 2]], true)
  assert.equal(view.guide, larger)
  assert.equal(larger.children[0].count, 1)
})

test('plot search preserves scan-order ties and validates the best candidates first', () => {
  const s = { land: {}, paths: {} }
  const net = { occupied: {} }
  const tried = []
  const station = (x, z) => {
    tried.push([x, z])
    return { x, z, dir: 0, size: 3, base: 0, pieces: [] }
  }
  assert.deepEqual(nearestPlot(s, net, 0.5, 0.5, 0, station), { x: 0, z: 0 })
  assert.deepEqual(tried, [[0, 0]])
  net.ports = { '0,0': { type: 'gate' } }
  tried.length = 0
  assert.deepEqual(nearestPlot(s, net, 0.5, 0.5, 0, station), { x: 0, z: 1 })
  assert.deepEqual(tried, [
    [0, 0],
    [0, 1],
  ])
})

test('the bundled thumbnail sheet covers every park object and tracked ride family', () => {
  const ids = new Set([...Object.keys(goods), ...Object.keys(families)])
  assert.deepEqual(new Set(catalogue), ids)
  assert.equal(new Set(catalogue.map(imageFor)).size, ids.size)
  const png = readFileSync(new URL('../src/catalogue.png', import.meta.url))
  assert.equal(png.readUInt32BE(16), 112 * columns)
  assert.equal(png.readUInt32BE(20), 78 * Math.ceil(catalogue.length / columns))
})
