import test from 'node:test'
import assert from 'node:assert/strict'
import { gameName, gameId, readSetting } from '../src/identity.js'
import { newPark } from '../src/park.js'
import { decodePark } from '../src/save.js'

test('Rollercoaster Park names the starter scenario and preserves player names', () => {
  const s = newPark('pine')
  assert.equal(s.name, 'Rollercoaster Park')
  assert.equal(gameName, s.name)
  s.name = 'Daffodil Gardens'
  assert.equal(decodePark(JSON.stringify(s)).s.name, s.name)
})

test('migrate previous save slots and settings once, without changing the original', () => {
  const data = new Map()
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  }
  for (const suffix of [
    '-save-v1',
    '-save-v1-2',
    '-save-v1-auto',
    '-save-v1-enabled',
    '-blueprints',
    '-sound',
  ]) {
    const key = gameId + suffix
    let old
    readSetting(key, {
      getItem(k) {
        old = k
        return null
      },
    })
    assert.notEqual(old, key)
    assert.ok(old.endsWith(suffix))
    data.set(old, 'prior')
    assert.equal(readSetting(key, storage), 'prior')
    assert.equal(data.get(key), 'prior')
    data.set(key, 'current')
    assert.equal(readSetting(key, storage), 'current')
    assert.equal(data.get(old), 'prior')
  }
})
