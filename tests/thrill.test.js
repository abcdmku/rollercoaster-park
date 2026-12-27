import test from 'node:test'
import assert from 'node:assert/strict'
import { T } from '../src/kit.js'
import { connect, newPark } from '../src/park.js'
import { attractions } from '../src/rides.js'
import { carCount, setTrainCount } from '../src/operations.js'
import { headOffset, markers } from '../src/blocks.js'
import { carPosition, carThrill, trackDrops } from '../src/thrill.js'

function runner(scenario, name, trains) {
  const s = newPark(scenario)
  connect(s)
  const b = s.objects.find((o) => o.name === name)
  if (trains) setTrainCount(b, trains)
  const runners = []
  attractions(s, new T.Group(), [], runners)
  return runners.find((r) => r.b === b)
}
const at = (r, u, car = 0) => {
  r.u = u
  return carThrill(r, car)
}
const peak = (r, from, to) => {
  let most = 0
  for (let u = from; u <= to; u += 0.001) most = Math.max(most, at(r, u))
  return most
}
// Where the track points down most steeply between two positions.
function steepest(r, from, to) {
  const n = r.frames.length - 1
  let best = Math.ceil(from * n)
  for (let i = best; i <= to * n; i++) if (r.frames[i].t.y < r.frames[best].t.y) best = i
  return best / n
}

test('hands are straight up at the steepest point of each big drop and down on the lift and at the station', () => {
  for (const [scenario, name, drops, lift] of [
    ['pine', 'Firebolt', [[0.22, 0.4], [0.48, 0.6], [0.75, 0.88]], [0.03, 0.19]],
    ['pier', 'Redwood Run', [[0.25, 0.33], [0.55, 0.63]], [0.1, 0.22]],
    ['pier', 'Foam Falls', [[0.25, 0.33], [0.56, 0.64]], [0.1, 0.22]],
    ['junction', 'Forest Flyer', [[0.27, 0.48]], [0.03, 0.24]],
  ]) {
    const r = runner(scenario, name)
    assert.equal(trackDrops(r).length, drops.length, name)
    for (const [from, to] of drops) assert.equal(at(r, steepest(r, from, to)), 1, name)
    assert.equal(peak(r, ...lift), 0, name + ' lift')
    for (let car = 0; car < carCount(r.b); car++) assert.equal(at(r, 0, car), 0, name + ' station')
  }
})

test('hands start up just before the crest and are down again once the track levels out', () => {
  const r = runner('pine', 'Firebolt')
  const [{ crest, end }] = trackDrops(r)
  const near = 0.3 / r.length,
    away = 1 / r.length
  assert.equal(at(r, crest - away), 0)
  assert(at(r, crest - near) > 0 && at(r, crest - near) < 0.5)
  assert.equal(at(r, crest + away), 1)
  assert.equal(at(r, end + away), 0)
})

test('the raise travels back along the train, one car at a time', () => {
  const r = runner('pine', 'Firebolt')
  const raised = Array(7).fill(0)
  for (let u = 0.2; u < 0.36; u += 0.0005)
    for (let car = 0; car < 7; car++) if (!raised[car] && at(r, u, car) > 0.5) raised[car] = u
  for (let car = 1; car < 7; car++) assert(raised[car] > raised[car - 1], 'car ' + car)
  r.u = 0.3
  assert(Math.abs((0.3 - carPosition(r, 6)) * r.length - 6 * 0.644) < 1e-9)
})

test('single-step hops, shallow dips and brakes leave hands on the bar', () => {
  // Redwood Run's last hill loses 1.0 and Forest Flyer's second loses 1.0.
  assert.equal(peak(runner('pier', 'Redwood Run'), 0.65, 0.99), 0)
  assert.equal(peak(runner('junction', 'Forest Flyer'), 0.5, 0.99), 0)
  assert.equal(peak(runner('pine', 'Firebolt'), 0.9, 0.999), 0)
})

test('railway passengers never raise their hands, even down the long tunnel grade', () => {
  for (const [scenario, name] of [['junction', 'Junction Line'], ['valley', 'Cavern Express']]) {
    const r = runner(scenario, name)
    assert.deepEqual(trackDrops(r), [])
    for (let u = 0; u < 1; u += 0.001)
      for (let car = 0; car < carCount(r.b); car++) assert.equal(at(r, u, car), 0)
  }
})

test('every car holds on while its train waits at a signal, even with the back still on a drop', () => {
  const r = runner('pine', 'Firebolt', 3)
  for (const { u } of markers(r.b))
    for (let car = 0; car < 7; car++) assert(at(r, u + headOffset(r.b) / r.length, car) < 1e-6, u + ':' + car)
  assert.equal(at(r, 0.86, 6), 1)
})

test('a drop across the end of the circuit matches the same drop anywhere else', () => {
  const r = runner('pine', 'Firebolt')
  const n = r.frames.length - 1
  const shift = Math.round(0.3 * n)
  const turned = {
    ...r,
    frames: [...r.frames.slice(shift, n), ...r.frames.slice(0, shift + 1)],
    profile: { speeds: [...r.profile.speeds.slice(shift), ...r.profile.speeds.slice(0, shift)] },
  }
  assert.equal(at(turned, 0), 1)
  assert.equal(trackDrops(turned).length, 3)
  assert(trackDrops(turned).some((d) => d.crest > d.end))
  for (let u = 0; u < 1; u += 0.0013)
    assert(Math.abs(at(turned, u) - at(r, (u + shift / n) % 1)) < 1e-6, 'at ' + u)
})
