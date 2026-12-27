import test from 'node:test'
import assert from 'node:assert/strict'
import { flatAudio } from '../src/flatAudio.js'
import { onRails } from '../src/operations.js'
import { goods } from '../src/park.js'

function sample(type, elapsed, previous, gain = 1, pace = 1, pan = 0) {
  const loops = {},
    cues = []
  flatAudio(
    { type, elapsed, pace },
    previous,
    gain,
    pan,
    (id, level, pan, rate) => {
      loops[id] = { level, pan, rate }
    },
    (id, level, rate, pan) => cues.push({ id, level, rate, pan }),
  )
  return { loops, cues }
}

test('every flat ride has a distinct drive with spatial attenuation and operator speed', () => {
  const pitches = new Set()
  for (const g of Object.values(goods)) {
    if (!g.thrill || onRails({ type: g.id })) continue
    const drive = {
      wheel: 'gears', carousel: 'gears', tea: 'motor', swing: 'rotor', planes: 'rotor',
      ship: 'motor', orbit: 'motor', drop: 'winch', lookout: 'winch',
    }[g.id]
    const motor = sample(g.id, 1).loops[drive]
    assert(motor.level > 0 && motor.level <= 0.5, g.id)
    assert(!pitches.has(motor.rate), g.id)
    pitches.add(motor.rate)
    const far = sample(g.id, 1, undefined, 0.25, 2, -0.6).loops[drive]
    assert.equal(far.level, motor.level * 0.25)
    assert.equal(far.pan, -0.6)
    assert(far.rate > motor.rate)
  }
  assert.equal(pitches.size, 9)
})

test('Cloud Hopper winds up, holds, accelerates and vents its brake once per drop', () => {
  assert(sample('drop', 5).loops.winch.rate > sample('drop', 2).loops.winch.rate)
  assert.deepEqual(sample('drop', 7).loops, {})
  assert(sample('drop', 8.9).loops.rush.level > sample('drop', 8.1).loops.rush.level)
  for (const offset of [0, 11, 22]) {
    const impact = sample('drop', offset + 9, offset + 8.9, 0.5, 1, 0.37)
    assert.deepEqual(impact.loops, {})
    assert.deepEqual(impact.cues, [
      { id: 'brakes', level: 0.39, rate: 1.22, pan: 0.37 },
      { id: 'hiss', level: 0.23, rate: 1, pan: 0.37 },
    ])
    assert.deepEqual(sample('drop', offset + 9.1, offset + 9).cues, [])
  }
  for (const before of [undefined, 0, 9, 10]) assert.deepEqual(sample('drop', 9, before).cues, [])
})

test('tower riders react at release before the rush of falling air, even on a later cycle', () => {
  for (const cycle of [0, 11, 22]) {
    assert.deepEqual(sample('drop', cycle + 7.95, cycle + 7.8).cues.map(c => c.id), ['release'])
    assert.deepEqual(sample('drop', cycle + 8, cycle + 7.92).cues.map(c => c.id), ['plunge'])
    assert.deepEqual(sample('drop', cycle + 8.6, cycle + 8.3).cues.map(c => c.id), ['swoop'])
    assert.deepEqual(sample('drop', cycle + 8.6).cues, [])
  }
  const cues = []
  flatAudio({type: 'drop', elapsed: 8.6, testing: true}, 7.98, 1, 0, () => {}, id => cues.push(id))
  assert.deepEqual(cues, ['swoop'])
})

test('pendulum rides alternate pass directions and leave room between rider reactions', () => {
  for (const type of ['ship', 'orbit']) {
    const events = []
    for (let i = 1; i <= 100; i++) {
      flatAudio({ type, elapsed: i / 20 }, (i - 1) / 20, 1, 0, () => {}, (...args) => events.push(args))
    }
    const passes = events.filter(([id]) => id === 'swoop')
    assert.equal(passes.length, 2)
    assert(passes[0][4] < 0 && passes[1][4] > 0)
    assert.equal(events.filter(([id]) => id === (type === 'ship' ? 'cheer' : 'plunge')).length, 1)
  }
})

test('pendulum wind peaks at the bottom and only Pirate Ship creaks at reversals', () => {
  for (const [type, peak] of [
    ['ship', Math.PI / 2 / 1.27],
    ['orbit', 1],
  ]) {
    const low = sample(type, 0).loops.rush
    const high = sample(type, peak).loops.rush
    assert(low.level > high.level && low.level <= 0.32)
    for (const t of [peak, peak * 3]) {
      const impact = sample(type, t + 0.01, t - 0.01)
      assert.deepEqual(
        impact.cues.map((c) => c.id),
        type === 'ship' ? ['creak'] : [],
      )
      assert.deepEqual(sample(type, t + 0.02, t + 0.01).cues, [])
      assert.deepEqual(sample(type, t + 0.01).cues, [])
      assert.deepEqual(sample(type, t + 0.01, t - 0.01, 0).cues, [])
    }
  }
})
