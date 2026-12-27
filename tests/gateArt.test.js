import assert from 'node:assert/strict'
import test from 'node:test'
import { Kit } from '../src/kit.js'
import { connect, key, newPark } from '../src/park.js'
import { gateChoices } from '../src/build.js'
import { booth, queueEdges, stationDoor } from '../src/site.js'
import { deck, deckBays, gateBays } from '../src/midway.js'
import { vectors } from '../src/track.js'

test('railings leave exactly the simulated openings at each gate and each turn in a queue', () => {
  for (const mode of ['pine', 'lake', 'valley', 'pier', 'junction']) {
    const net = connect(newPark(mode))
    const edges = queueEdges(net)
    for (const [stop, line] of net.trails) {
      for (const at of [...line, stop.ports.out]) {
        const k = key(...at)
        const expected = new Set(net.links[k].map((tile) => key(...tile)))
        if (net.ports[k]) {
          const [x, z, dir] = at === line[0] ? stop.ports.in : stop.ports.out
          const [dx, dz] = vectors[dir]
          expected.add(key(x - dx, z - dz))
        }
        assert.deepEqual(edges.get(k).open, expected, mode + ' at ' + k)
      }
      assert.deepEqual(edges.get(key(...line.at(-1))).mouth, stop.queueMouth)
      assert.equal(edges.get(key(...stop.ports.out)).exit, true)
    }
  }
})

test('the station side rotates with each preset coaster and underground station', () => {
  for (let rot = 0; rot < 4; rot++) {
    for (const type of ['rocket', 'junior']) {
      const b = { type, x: 4, z: 7, rot }
      for (const [i, slot] of gateChoices(b).entries()) {
        const [bay] = gateBays({ ...b, ports: { in: slot } })
        assert.ok(bay.x === (type === 'rocket' ? -6 : -3) + i)
        assert.equal(bay.z, (type === 'rocket' ? 6 : 4) - 0.46)
      }
    }
    const st = { x: 4, z: 7, dir: rot }
    const [dx, dz] = vectors[rot]
    const ports = { in: [st.x + 2 * dx - dz, st.z + 2 * dz + dx, (rot + 1) % 4] }
    assert.ok(stationDoor(st, ports, 2, 1))
    assert.ok(!stationDoor(st, ports, 2, -1))
    assert.ok(!stationDoor(st, ports, 1, 1))
  }
})

test('adjacent booths and the ship deck stay in their own footprints', () => {
  const wheel = { type: 'wheel', x: 0, z: 0, rot: 0, ports: { in: [4, 3, 1], out: [5, 2, 0] } }
  const [a, b] = deckBays(new Kit(), wheel, 3.56, 1.676, 0.22)
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.5)
  for (const compact of [true, false])
    for (const entry of [true, false]) {
      const k = new Kit()
      booth(k, 0, 0, 0, 1, entry, compact)
      const geo = k.mesh().geometry
      geo.computeBoundingBox()
      const { min, max } = geo.boundingBox
      assert.ok(Math.max(-min.x, -min.z, max.x, max.z) < 0.5)
      if (compact) assert.ok(max.y < 0.9)
    }
  const k = new Kit()
  deck(k, 3.34, { type: 'ship', color: 0x872626 })
  const geo = k.mesh().geometry
  geo.computeBoundingBox()
  assert.ok(geo.boundingBox.max.z < 2.5 && geo.boundingBox.min.z > -2.5)
})
