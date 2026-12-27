import test from 'node:test'
import assert from 'node:assert/strict'
import { T, V, Kit } from '../src/kit.js'
import { coaster } from '../src/coaster.js'
import { design } from '../src/track.js'
import { template } from '../src/families.js'
import { steelSupports, supportClearance } from '../src/supports.js'
import { railBed } from '../src/railArt.js'

function circuit(type, family) {
  const ride = { id: -1, type, color: '#eb351b' }
  if (family) {
    ride.blueprint = template(family)
    const { points, blocks } = design(ride.blueprint)
    Object.assign(ride, { points, blocks })
  }
  const trains = []
  coaster(ride, new Kit(), new T.Group(), [], trains)
  return trains[0].frames
}

function members(frames, family = 'custom') {
  const beams = []
  const kit = {
    beam(color, a, b, width) {
      if (family === 'custom' || [0.102, 0.065, 0.066, 0.071, 0.117].includes(width))
        beams.push({ a, b, width })
    },
    box() {},
    cyl() {},
    face() {},
  }
  if (family === 'custom') steelSupports(kit, frames)
  else railBed(kit, frames, family, '#773311')
  return beams
}

test('Firebolt and the buildable loop attach on the outside of the spine at both verticals', () => {
  for (const frames of [circuit('rocket'), circuit('custom', 'custom')]) {
    const sides = new Set()
    const beams = members(frames)
    for (const { a, b, width } of beams) {
      if (width !== 0.147) continue
      const mount = frames.find((f) => f.p.clone().addScaledVector(f.up, -0.19).distanceTo(b) < 1e-5)
      assert.ok(mount, 'each post must terminate in the underside of the spine')
      if (mount.id !== 'loop') continue
      assert.ok(Math.abs(mount.t.y) > 0.95)
      assert.ok(a.clone().sub(mount.p).dot(mount.up) < -0.3)
      sides.add(Math.sign(mount.t.y))
    }
    assert.equal(sides.size, 2)
  }
})

test('full-length posts and braces leave the train and rider envelope clear', () => {
  for (const [type, family] of [
    ['rocket'],
    ['junior'],
    ['custom', 'custom'],
    ['custom', 'timber'],
    ['custom', 'railway'],
    ['custom', 'flume'],
  ]) {
    const frames = circuit(type, family)
    const beams = members(frames, family)
    assert.ok(beams.length > 10)
    // Sample the generated members independently of the placement algorithm.
    const q = V(),
      d = V()
    for (const { a, b, width } of beams) {
      const steps = Math.ceil(a.distanceTo(b) / 0.04)
      for (let i = 0; i <= steps; i++) {
        q.lerpVectors(a, b, i / steps)
        for (const f of frames) {
          d.subVectors(q, f.p)
          if (Math.abs(d.dot(f.t)) > 0.13 || Math.abs(d.dot(f.right)) > 0.34 + width / 2) continue
          const h = d.dot(f.up)
          assert.ok(
            h < -width / 2 || h > 0.85 + width / 2,
            `${family || type} support at ${q.toArray()}`,
          )
        }
      }
    }
  }
})

test('an overpass rejects a post across lower rails even when both ends are clear', () => {
  const frame = (x, y, z) => ({ p: V(x, y, z), t: V(1, 0, 0), right: V(0, 0, 1), up: V(0, 1, 0) })
  const upper = frame(0, 4, 0)
  const frames = [upper, ...Array.from({ length: 9 }, (_, i) => frame((i - 4) / 5, 0.65, 0)), upper]
  const clear = supportClearance(frames, 'custom')
  const foot = V(0, 0.065, 0),
    top = V(0, 3.81, 0)
  assert.ok(clear(foot, foot, 0.075))
  assert.ok(clear(top, top, 0.075, 0))
  assert.equal(clear(foot, top, 0.075, 0), false)
  assert.equal(clear(V(0, 1.3, -2), V(0, 1.3, 2), 0.04), false)
  const beams = members(frames).filter(({ b }) => b.y > 3)
  assert.equal(beams.length, 2)
  for (const { a } of beams) assert.ok(Math.abs(a.z) >= 1.1)
})
