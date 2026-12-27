import assert from 'node:assert/strict'
import test from 'node:test'
import { T, V } from '../src/kit.js'
import { RideKit } from '../src/rideKit.js'
import { steelRails } from '../src/railArt.js'
import { coaster } from '../src/coaster.js'

test('each polished running surface closes cleanly around the banked circuit', () => {
  const frames = []
  for (let i = 0; i <= 40; i++) {
    const angle = (i * Math.PI) / 20
    const t = V(-Math.sin(angle), 0, Math.cos(angle))
    const p = V(Math.cos(angle) * 1.6, 1, Math.sin(angle) * 1.6)
    const up = V(0, 1, 0).applyAxisAngle(t, Math.sin(angle) / 2)
    frames.push({ t, p, right: t.clone().cross(up), up })
  }
  const edges = new Map()
  const kit = {
    face(color, a, b, c, d) {
      if (color !== 0xbfcbd2) return
      // Each rail end must meet one other end with identical vertices.
      for (const [outer, inner] of [
        [a, d],
        [b, c],
      ]) {
        const key = [...outer, ...inner].join(',')
        edges.set(key, (edges.get(key) ?? 0) + 1)
        assert.equal(outer.distanceTo(inner) > 0, true)
      }
    },
  }
  steelRails(kit, frames, 0xe93121, 0)
  assert.equal(edges.size, (frames.length - 1) * 2)
  for (const count of edges.values()) assert.equal(count, 2)
})

test('Firebolt batches the new station, rails and vehicles within the original geometry budget', () => {
  const k = new RideKit()
  const group = new T.Group()
  const animations = []
  coaster({ id: -1, type: 'rocket', color: '#f33221' }, k, group, animations, [])
  for (const update of animations) update()
  let moving = 0
  let draws = 0
  group.traverse((mesh) => {
    if (!mesh.isMesh) return
    moving += (mesh.geometry.index.count / 3) * (mesh.count ?? 1)
    draws++
  })
  assert.equal(draws, 2, 'only vehicles and headlights, without baked-in passengers')
  assert.ok(k.indices / 3 + moving <= 50435)
  assert.ok(k.far.indices / 3 < 23871)
  assert.ok(k.bulbs.length > 0 && k.far.bulbs.length > 0)
})
