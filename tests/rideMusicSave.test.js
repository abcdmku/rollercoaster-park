import test from 'node:test'
import assert from 'node:assert/strict'
import { building, connect, newPark } from '../src/park.js'
import { complete, changeDraft, editTrack } from '../src/build.js'
import { cavernLine } from '../src/families.js'
import { makeEdit, applyEdit } from '../src/edits.js'
import { musicChoices, rideMusic } from '../src/rideAudio.js'
import { decodePark } from '../src/save.js'

const load = (s) => decodePark(JSON.stringify(s))

test('old saves use the ride default and explicit music choices survive reload', () => {
  const s = newPark('free')
  const ride = building(s, 'tea', 0, 8)
  assert.equal(rideMusic(load(s).net.byId[ride.id]), 'tea')
  for (const [key] of musicChoices) {
    ride.music = key
    assert.equal(rideMusic(load(s).net.byId[ride.id]), key)
  }
  for (const invalid of ['unknown', ['tea'], 1, false]) {
    ride.music = invalid
    assert.throws(() => load(s), /Invalid park file/)
  }
  delete ride.music
  building(s, 'drink', 5, 8).music = 'carousel'
  assert.throws(() => load(s), /Invalid park file/)
})

test('an edited track keeps its music across saving and rebuilding the draft', () => {
  const s = newPark('free')
  const net = connect(s)
  changeDraft(s, net, { ...cavernLine(), x: -10, z: 5 })
  const ride = complete(s, net)
  ride.music = 'ship'
  editTrack(s, ride)
  const saved = load(s)
  assert.equal(complete(saved.s, saved.net).music, 'ship')
  s.draft.previous.music = 'unknown'
  assert.throws(() => load(s), /Invalid park file/)
})

test('co-op edits can mute a ride and restore its default without changing other settings', () => {
  const s = newPark('free')
  const ride = building(s, 'carousel', 0, 7)
  const net = connect(s)
  const edited = structuredClone(s)
  edited.objects.at(-1).music = 'off'
  const muted = applyEdit(s, makeEdit(s, edited), net)
  assert.equal(rideMusic(muted.net.byId[ride.id]), 'off')
  const restored = applyEdit(muted.s, makeEdit(edited, s), muted.net)
  assert.equal(rideMusic(restored.net.byId[ride.id]), 'carousel')
  assert.equal(restored.net.byId[ride.id].price, ride.price)
  edited.objects.at(-1).music = 'unknown'
  assert.throws(() => applyEdit(s, makeEdit(s, edited), net), /Invalid park file/)
})
