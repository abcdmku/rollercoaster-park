import { familyOf } from './families.js'

const profiles = new WeakMap()
export const onRails = (b) => ['custom', 'junior', 'rocket'].includes(b.type)
export { carCount } from './blocks.js'
import {
  carCount,
  count,
  vehicles,
  markers,
  berth,
  clearAhead,
  trainLimit,
  nextLine,
  routeLength,
} from './blocks.js'
export const seatsPerTrain = (b, g) =>
  familyOf(b) === 'flume'
    ? 3
    : familyOf(b) === 'railway'
      ? (carCount(b) - 1) * 4
      : onRails(b)
        ? carCount(b) * 2
        : g.seats
export const capacity = (b, g) => seatsPerTrain(b, g) * count(b)
export function boardingTrain(b, index, aboard, g, size = 1) {
  const seats = seatsPerTrain(b, g)
  return vehicles(b).findIndex(
    (t, i) =>
      !t.running &&
      (t.dock || 0) === index &&
      aboard.filter((p) => (p.train || 0) === i).length + size <= seats,
  )
}
export const pace = (b) => [0.8, 1, 1.2][b.pace ?? 1]
export function ratings(b, g) {
  let base = b.metrics?.thrill ?? g.thrill
  let intensity = Math.min(10, base * pace(b) + ((b.laps || 1) - 1) * 0.4)
  let nausea = Math.min(
    10,
    Math.max(0.3, intensity * 0.72 - 1 + (b.laps || 1) * 0.42 + (b.type === 'tea' ? 2 : 0)),
  )
  return { intensity, nausea }
}

// Sample the 3D rail mesh once. Each vehicle advances by distance, with the same
// speed profile used for the on-board camera, test results and dispatch cycle.
export function registerTrack(b, frames, length) {
  const family = familyOf(b),
    speeds = [],
    heights = []
  const top = Math.max(...frames.map((f) => f.p.y))
  let seconds = 0
  for (const f of frames.slice(0, -1)) {
    let speed =
      { station: 2.3, brake: 1.85, chain: 2.1, boost: 11 }[f.id] ??
      2.5 + Math.sqrt(Math.max(0, top - f.p.y)) * 1.74
    if (family === 'railway') speed = 2.22 - 0.72 * f.t.y
    if (family === 'flume') speed = f.id === 'chain' ? 1.5 : 2.1 + Math.max(0, -f.t.y) * 4.3
    if (f.id === 'block') speed = Math.min(speed, 1.45)
    speeds.push(speed)
    heights.push(f.p.y)
    seconds += length / ((frames.length - 1) * speed)
  }
  const profile = { length, heights, speeds, seconds }
  profiles.set(b, profile)
  return profile
}
export const runTime = (b, g) => ((profiles.get(b)?.seconds || g.time) * (b.laps || 1)) / pace(b)
export function setTrainCount(b, n) {
  const limit = trainLimit(b)
  if (!Number.isInteger(n) || n < 1 || n > limit)
    throw Error('Add spaced block brakes or shorten the trains')
  b.trainCount = n
  b.tested = false
  resetRide(b)
}
export function resetRide(b, testing = false) {
  Object.assign(b, berth(b, 0, testing), { testing, distance: 0, elapsed: 0, runSeconds: 0 })
  if (count(b) > 1)
    b.extraTrains = Array.from({ length: count(b) - 1 }, (_, i) => berth(b, i + 1, testing))
  else if (b.extraTrains) b.extraTrains = []
  if (testing) {
    b.tested = false
    b.maxSpeed = 0
  }
}
function queueTrail(s, net, b) {
  if (!b.access) return []
  let tiles = [b.access],
    seen = new Set([b.access.join(',')])
  // Trace the painted line out from the boarding gate. Stop before the exit.
  while (tiles.length < 40) {
    const tail = tiles.at(-1).join(',')
    let next = (net.links[tail] || []).find((c) => {
      let k = c.join(',')
      return s.paths[k] === 'queue' && !seen.has(k) && !net.ports[k]
    })
    if (!next) break
    tiles.push(next)
    seen.add(next.join(','))
  }
  return tiles
}
// People walking the park and player passes share seats and queue positions.
// Passes have no AI, route planning or effect on attendance.
export const patrons = (s) => (s.passes?.length ? s.people.concat(s.passes) : s.people)
export const platform = (b, index) => (index ? b?.stops?.[index - 1] : b)

export function compileOperations(s, net, goods) {
  net.rides = s.objects.filter((b) => goods[b.type].thrill)
  net.lines = new Map()
  for (let b of net.rides) {
    b.waiting = 0
    b.queueLimit = 0
    if ((b.dock || 0) > (b.stops?.length || 0)) b.dock = 0
    for (const [i, stop] of [b, ...(b.stops || [])].entries()) {
      const line = queueTrail(s, net, stop)
      net.lines.set(i ? b.id + '-' + i : b.id, line)
      stop.lineCount = 0
      stop.lineLimit = Math.max(3, line.length * 3)
      b.queueLimit += stop.lineLimit
    }
    if (!b.testing && (!b.access || b.broken || !b.open)) {
      if (count(b) === 1) b.running = false
    }
  }
  for (const p of patrons(s)) {
    const target = net.byId[p.target]
    if (p.pass) {
      const st = platform(target, p.board)
      if (
        !target?.open ||
        !target.access ||
        target.testing ||
        target.broken ||
        !st?.access ||
        (p.queuing && !s.open) ||
        (p.seated && (p.train || 0) >= count(target))
      ) {
        if (p.target) unload(p, st)
        continue
      }
      ;[p.x, p.z] = st.access
    } else delete p.line
    if (!p.target || !net.byId[p.target]?.open) {
      p.queuing = false
      p.seated = false
      delete p.train
    }
    const ride = net.byId[p.target]
    if (p.queuing && ride) {
      ride.waiting++
      const st = ride.stops?.[p.board - 1] || ride
      st.lineCount++
    }
  }
}
export function joinQueue(s, p, b) {
  const stop = b.stops?.[p.board - 1] || b
  if (stop.lineCount >= stop.lineLimit) return false
  stop.lineCount++
  p.queuing = true
  p.joined = s.time
  p.position = stop.lineCount
  b.waiting = (b.waiting || 0) + 1
  p.thought = 'Waiting in line for ' + b.name + '.'
  return true
}
export function unload(p, b) {
  delete p.party
  delete p.line
  delete p.position
  p.queuing = false
  p.wait = 0
  delete p.train
  p.seated = false
  p.served = false
  p.target = 0
  p.route = []
  p.u = 0
  if (b?.egress) [p.x, p.z] = b.egress
}
export function moveRides(s, net, dt, goods, admit, plan, notice) {
  const groups = new Map()
  for (const p of patrons(s)) {
    if (!p.seated && !p.queuing) continue
    const b = net.byId[p.target]
    if (!b?.open || b.testing || b.broken || !b.access || (!s.open && p.queuing)) {
      unload(p, b?.stops?.[p.board - 1] || b)
      p.queuing = false
      delete p.line
      plan(s, p, net)
      continue
    }
    if (!groups.has(b)) groups.set(b, { line: [], aboard: [] })
    const group = groups.get(b)
    if (p.queuing) group.line.push(p)
    else group.aboard.push(p)
  }
  for (const b of net.rides) {
    const g = goods[b.type],
      { line, aboard } = groups.get(b) || { line: [], aboard: [] }
    b.waiting = line.length
    const stations = [b, ...(b.stops || [])]
    for (const st of stations) st.lineCount = 0
    if (!(b.testing || (b.open && b.access && !b.broken))) continue
    const seats = seatsPerTrain(b, g)
    if (line.length) {
      // Keep parties contiguous even when several visitors joined on a paused tick.
      line.sort((x, y) => x.joined - y.joined || (x.party || x.id) - (y.party || y.id) || x.id - y.id)
      const held = new Set()
      const boarded = new Set()
      let total = 0
      for (const p of line) {
        if (boarded.has(p)) continue
        const delay = s.time - p.joined
        if (!p.pass && delay > 40 + (p.seed % 36)) {
          p.queuing = false
          p.last = b.id
          p.happy = Math.max(0, p.happy - 6)
          delete p.line
          plan(s, p, net)
          p.thought = 'I gave up waiting for ' + b.name + '.'
          continue
        }
        const idx = p.board || 0,
          st = stations[idx] || b
        const trail = net.lines.get(idx ? b.id + '-' + idx : b.id) || net.lines.get(b.id)
        if (!held.has(idx)) {
          const batch = p.party ? line.filter((r) => r.party === p.party && r.board === idx) : [p]
          if (
            p.party &&
            (batch.length > seats || batch.some((r) => b.price > Math.min(r.quote, r.wallet)))
          ) {
            for (const r of batch) {
              unload(r)
              boarded.add(r)
            }
            continue
          }
          // Only the host commits multiplayer tickets. Other stations stay independent.
          const boarding = p.party && net.remote ? -1 : boardingTrain(b, idx, aboard, g, batch.length)
          if (boarding >= 0) {
            for (const rider of batch) {
              rider.queuing = false
              delete rider.line
              delete rider.position
              if (admit(s, rider, b, g, net)) {
                rider.train = boarding
                aboard.push(rider)
                b.lastWait = delay
              } else plan(s, rider, net)
              if (p.party) boarded.add(rider)
            }
            continue
          }
          // Don't let someone farther back take the last seat in front of a waiting party.
          held.add(idx)
        }
        const index = st.lineCount++
        p.position = index + 1
        const tile = trail[Math.min(trail.length - 1, Math.floor(index / 3))]
        const next = trail[Math.floor(index / 3) + 1]
        const prev = trail[Math.floor(index / 3) - 1]
        const dx = next ? next[0] - tile[0] : prev ? tile[0] - prev[0] : 0,
          dz = next ? next[1] - tile[1] : prev ? tile[1] - prev[1] : 0
        // Stagger friends across the line so the camera behind can see the gate.
        const side = p.party ? (index % 2 ? 0.19 : -0.19) : 0
        const along = ((index % 3) - 1) * 0.3
        p.line = [
          tile[0] + (next ? along * dx - side * dz : along),
          tile[1] + (next ? along * dz + side * dx : side),
        ]
        p.dir =
          dx || dz ? Math.atan2(-dx, -dz) : Math.PI - (((st.ports?.in?.[2] ?? 1) - 1) * Math.PI) / 2
        total++
      }
      b.waiting = total
    }
    const fleet = vehicles(b),
      profile = profiles.get(b)
    // Fixed layouts use their installed signals only in multi-train mode.
    const lines = b.blueprint || fleet.length > 1 ? markers(b) : [{ station: 0, u: 0 }]
    if (b.testing) b.runSeconds = (b.runSeconds || 0) + dt
    for (const [index, t] of fleet.entries()) {
      const riders = aboard.filter((p) => (p.train || 0) === index)
      const u = t.progress || 0
      const here = lines.findIndex((m) => m.u === u)
      const locked = here >= 0 && fleet.length > 1 && !clearAhead(b, here, t)
      t.held = false
      if (!t.running && !b.testing) {
        t.loading = (t.loading || 0) + dt
        if (
          t.loading < 1.25 ||
          (t.loading < (b.maxWait ?? 3) && riders.length < Math.max(1, seats * (b.minLoad ?? 0)))
        )
          continue
      }
      if (locked) {
        t.held = true
        continue
      }
      if (!t.running) {
        t.loading = 0
        t.running = true
        t.turn = 0
        b.dispatches = (b.dispatches || 0) + 1
      }
      const next = nextLine(lines, u),
        marker = lines[next < 0 ? 0 : next]
      const boundary = next < 0 ? 1 : marker.u
      const length = profile?.length || routeLength(b)
      let speed = profile
        ? profile.speeds[Math.floor(u * profile.speeds.length)] * pace(b)
        : (length * pace(b)) / g.time
      const remaining = (boundary - u) * length
      if (marker.brake && remaining < 1.2) speed = Math.min(speed, 1.45 + remaining * 2)
      const delta = (dt * speed) / length
      const reached = delta >= boundary - u - 1e-10
      t.progress = reached ? marker.u : u + delta
      if (index === 0) b.elapsed = (b.elapsed || 0) + dt * pace(b)
      if (b.testing) {
        t.travel = (t.travel || 0) + (reached ? boundary - u : delta)
        b.maxSpeed = Math.max(speed, b.maxSpeed || 0)
        if (index === 0) b.distance = t.travel * length
      }
      if (!reached) continue
      if (marker.brake) {
        t.held = fleet.length > 1 && !clearAhead(b, next, t)
        continue
      }
      t.dock = marker.station
      if (b.testing) continue
      if (stations.length === 1) {
        t.turn = (t.turn || 0) + 1
        if (t.turn < (b.laps || 1)) continue
      }
      t.turn = 0
      t.running = false
      for (const p of riders) {
        if (p.party && net.remote) continue
        unload(p, stations[t.dock])
        plan(s, p, net)
      }
    }
    if (b.testing && fleet.every((t) => t.travel >= (b.laps || 1) - 1e-8)) {
      const seconds = b.runSeconds,
        distance = b.distance
      resetRide(b)
      b.tested = true
      b.testTime = seconds
      b.distance = distance
      notice(s, b.name + ' completed its test run.')
    }
  }
}
