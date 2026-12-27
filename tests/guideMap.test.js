import test from 'node:test'
import assert from 'node:assert/strict'
import { invalidateMap, mapBackground } from '../src/guideMap.js'
import { connect, newPark } from '../src/park.js'
import { nearestPath } from '../src/walk.js'

test('guide prints one opaque bitmap, reuses it on entry and cancels stale edits', (t) => {
  const callbacks = new Map()
  let next = 0,
    uploads = 0
  globalThis.requestIdleCallback = (fn) => {
    callbacks.set(++next, fn)
    return next
  }
  globalThis.cancelIdleCallback = (id) => callbacks.delete(id)
  globalThis.document = {
    createElement: () => ({
      getContext() {
        return {
          createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
          putImageData: (image) => {
            this.data = image.data
            uploads++
          },
        }
      },
    }),
  }
  t.after(() => {
    delete globalThis.requestIdleCallback
    delete globalThis.cancelIdleCallback
    delete globalThis.document
  })
  const park = newPark('free')
  invalidateMap(park)
  invalidateMap(park)
  assert.equal(callbacks.size, 1)
  callbacks.get(next)({ timeRemaining: () => 12 })
  assert.equal(uploads, 1)
  const map = mapBackground(park)
  assert.equal(mapBackground(park), map)
  assert.equal(uploads, 1)
  assert.deepEqual([...map.data.slice(0, 4)], [0x44, 0x73, 0x40, 255])
  const center = (map.height / 2) * (map.width + 1) * 4
  park.paths['0,0'] = 'plank'
  invalidateMap(park)
  callbacks.get(next)({ timeRemaining: () => 0 })
  assert.equal(uploads, 1)
  const edited = mapBackground(park)
  assert.equal(uploads, 2)
  assert.deepEqual([...edited.data.slice(center, center + 4)], [0xfa, 0xd1, 0x7a, 255])
})

test('walk starts preserve path ordering, gate avoidance and independent coordinates', () => {
  const net = connect(newPark('free'))
  const [x, z] = net.tiles[0]
  const found = nearestPath(net, x, z)
  assert.deepEqual(found, [x, z])
  assert.notEqual(found, net.tiles[0])
  net.ports[x + ',' + z] = true
  assert.deepEqual(nearestPath(net, x, z, true), net.tiles[1])
})
