// Run with node checks/simulation.js [source-directory] [repeat-count].
// Use the same fixtures against two source snapshots without a renderer or server.
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { strict as assert } from 'node:assert'

const source = process.argv[2] || 'src'
const runs = Number(process.argv[3] || 5)
assert(Number.isInteger(runs) && runs > 0)
const { connect, newPark, person, plan, rng, step } = await import(
  pathToFileURL(resolve(source, 'park.js'))
)
const { queueParty } = await import(pathToFileURL(resolve(source, 'visit.js')))

function simulate(mode, full, dt, ticks) {
  Math.random = rng(3934065)
  const s = newPark(mode)
  const net = connect(s)
  if (full) {
    while (s.guests < 650) {
      const p = person(s, '', net.walk[Math.floor(Math.random() * net.walk.length)])
      p.u = Math.random()
      plan(s, p, net)
      s.guests++
    }
    const ride = net.rides.find((b) => b.lineLimit >= 4)
    assert(queueParty(s, net, ['solo', 'friend'], { id: ride.id, index: 0, price: ride.price }))
  }

  const times = new Float64Array(ticks)
  const start = performance.now()
  const usage = process.cpuUsage()
  for (let i = 0; i < ticks; i++) {
    const before = performance.now()
    step(s, net, dt)
    times[i] = (performance.now() - before) * 1000
  }
  const { user, system } = process.cpuUsage(usage)
  const elapsed = performance.now() - start
  times.sort()
  return {
    elapsedMs: Math.round(elapsed),
    cpuMs: Math.round((user + system) / 1000),
    p50Us: Math.round(times[Math.floor(ticks * 0.5)]),
    p95Us: Math.round(times[Math.floor(ticks * 0.95)]),
    p99Us: Math.round(times[Math.floor(ticks * 0.99)]),
    guests: s.guests,
    cash: s.cash,
  }
}

const originalRandom = Math.random
try {
  simulate('pine', true, 0.1, 1600)
  for (const [mode, full, dt, ticks] of [
    ['pine', true, 1 / 15, 2800],
    ['pine', false, 1 / 60, 5600],
    ['junction', true, 0.1, 2000],
  ]) {
    const results = Array.from({ length: runs }, () => simulate(mode, full, dt, ticks))
    const median = {}
    for (const field of Object.keys(results[0])) {
      const sorted = results.map((r) => r[field]).sort((a, b) => a - b)
      median[field] = sorted[Math.floor(runs / 2)]
    }
    console.log(JSON.stringify({ source, mode, full, dt, ticks, runs, ...median }))
  }
} finally {
  Math.random = originalRandom
}
