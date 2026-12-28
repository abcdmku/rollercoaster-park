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
  assert(sample('drop', 6).loops.winch.rate > sample('drop', 2).loops.winch.rate)
  assert.deepEqual(sample('drop', 8).loops, {})
  assert(sample('drop', 9.7).loops.rush.level > sample('drop', 9.1).loops.rush.level)
  for (const offset of [0, 13, 26]) {
    const impact = sample('drop', offset + 9.8, offset + 9.7, 0.5, 1, 0.37)
    assert.deepEqual(impact.loops, {})
    assert.deepEqual(impact.cues, [
      { id: 'brakes', level: 0.39, rate: 1.22, pan: 0.37 },
      { id: 'hiss', level: 0.23, rate: 1, pan: 0.37 },
    ])
    assert.deepEqual(sample('drop', offset + 9.9, offset + 9.8).cues, [])
  }
  for (const before of [undefined, 0, 9.8, 10]) assert.deepEqual(sample('drop', 9.8, before).cues, [])
})

test('tower riders react at release before the rush of falling air, even on a later cycle', () => {
  const heard = (from, to) => sample('drop', to, from).cues.map((c) => c.id)
  for (const cycle of [0, 13, 26]) {
    assert.deepEqual(heard(cycle + 8.8, cycle + 8.95), ['release'])
    assert.deepEqual(heard(cycle + 8.95, cycle + 9.05), ['plunge'])
    assert.deepEqual(heard(cycle + 9.3, cycle + 9.5), ['swoop'])
    assert.deepEqual(sample('drop', cycle + 9.5).cues, [])
  }
  const cues = []
  flatAudio({ type: 'drop', elapsed: 9.5, testing: true }, 8.95, 1, 0, () => {}, (id) => cues.push(id))
  assert.deepEqual(cues, ['swoop'])
})

test('pendulum rides alternate pass directions and stay calm as they start and stop', () => {
  for (const type of ['ship', 'orbit']) {
    const events = []
    const { time } = goods[type]
    for (let i = 1; i <= time * 20; i++) {
      const t = i / 20
      flatAudio({ type, elapsed: t }, t - 0.05, 1, 0, () => {}, (...args) => events.push([t, ...args]))
    }
    const passes = events.filter((e) => e[1] === 'swoop')
    assert(passes.length >= 3, type)
    for (let i = 1; i < passes.length; i++) assert(passes[i][5] * passes[i - 1][5] < 0)
    const riders = events.filter((e) => e[1] === 'cheer' || e[1] === 'plunge')
    assert(riders.length >= 1 && riders.length <= 3, type)
    for (const [t] of events) assert(t > 1.5 && t < time - 1.5, type + ' is quiet at rest')
  }
})

test('pendulum wind peaks at the bottom and only Pirate Ship creaks at reversals', () => {
  for (const [type, rate] of [
    ['ship', 1.27],
    ['orbit', Math.PI / 2],
  ]) {
    const half = Math.PI / rate
    const low = sample(type, half * 2).loops.rush
    const high = sample(type, half * 2.5).loops.rush
    assert(low.level > high.level && low.level <= 0.32)
    const reversal = half * 2.5
    const impact = sample(type, reversal + 0.01, reversal - 0.01)
    assert.deepEqual(
      impact.cues.map((c) => c.id),
      type === 'ship' ? ['creak'] : [],
    )
    assert.deepEqual(sample(type, reversal + 0.02, reversal + 0.01).cues, [])
    assert.deepEqual(sample(type, reversal + 0.01).cues, [])
    assert.deepEqual(sample(type, reversal + 0.01, reversal - 0.01, 0).cues, [])
  }
})
