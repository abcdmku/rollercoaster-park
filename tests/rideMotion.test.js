import assert from 'node:assert/strict'
import test from 'node:test'
import { T } from '../src/kit.js'
import { newPark } from '../src/park.js'
import { attractions, updateAttractionDetail } from '../src/rides.js'

test('zooming across the park spreads ride geometry changes over several frames', () => {
  const world = new T.Group()
  const animations = []
  attractions(newPark('pine'), world, animations, [])
  for (const animate of animations) animate(0, 1 / 60)
  const camera = new T.OrthographicCamera(-20, 20, 12, -12)
  const canvas = { height: 432 }
  function count() {
    let vertices = 0
    world.traverseVisible((mesh) => {
      if (mesh.isMesh) vertices += mesh.geometry.attributes.position.count * (mesh.count ?? 1)
    })
    return vertices
  }
  const near = count()
  for (const lowPower of [true, false]) {
    const zoom = (pixels) => {
      canvas.height = pixels * 24
      updateAttractionDetail({ world, camera, canvas, lowPower })
      return count()
    }
    const far = zoom(18)
    assert.ok(far < 116000, 'Pine overview vertex budget includes all vehicle instances')
    let previous = far
    for (let pixels = 35; pixels <= 100; pixels++) {
      const next = zoom(pixels)
      assert.ok(next >= previous)
      assert.ok(next - previous < (near - far) / 4, 'no single frame switches the entire park')
      previous = next
    }
    assert.equal(previous, near)
  }
})
