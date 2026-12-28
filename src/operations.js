import { familyOf } from './families.js'
import {
  approachSpeed,
  departure,
  easeSpeeds,
  power,
  returns,
  runClock,
  runLength,
  stopCost,
} from './rideMotion.js'
import { advanceInLine, approach, leaveLine, poseInLine } from './queue.js'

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
function passengers(aboard, index) {
  let n = 0
  for (const p of aboard) if ((p.train || 0) === index) n++
  return n
}
export function boardingTrain(b, index, aboard, g, size = 1, reserved) {
  const seats = seatsPerTrain(b, g)
  for (let i = 0; i < count(b); i++) {
    const t = i ? b.extraTrains[i - 1] : b
    if ((reserved !== undefined && i !== reserved) || t.running || (t.dock || 0) !== index) continue
    if (size + passengers(aboard, i) <= seats) return i
  }
  return -1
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
    raw = [],
    heights = []
  const top = Math.max(...frames.map((f) => f.p.y))
  for (const f of frames.slice(0, -1)) {
    let speed =
      { station: 2.3, brake: 1.85, chain: 2.1, boost: 11 }[f.id] ??
      2.5 + Math.sqrt(Math.max(0, top - f.p.y)) * 1.74
    if (family === 'railway') speed = 2.22 - 0.72 * f.t.y
    if (family === 'flume') speed = f.id === 'chain' ? 1.5 : 2.1 + Math.max(0, -f.t.y) * 4.3
    if (f.id === 'block') speed = Math.min(speed, 1.45)
    raw.push(speed)
    heights.push(f.p.y)
  }
  const step = length / raw.length
  const ids = frames.map((f) => f.id)
  const speeds = easeSpeeds(raw, ids, step, family === 'railway' ? 2.5 : 8)
  let seconds = 0
  for (const speed of speeds) seconds += step / speed
  // A train passes through between laps, but stops at every other platform.
  const stopping = stopCost(speeds[0], speeds.at(-1)) * (1 + (b.stops?.length || 0))
  const profile = { length, heights, speeds, seconds, stopping }
  profiles.set(b, profile)
  return profile
}
export function runTime(b, g) {
  const profile = profiles.get(b)
  return ((profile?.seconds || g.time) * (b.laps || 1) + (profile?.stopping || 0)) / pace(b)
}
// Speed between two samples of the track, at normal pace.
export function trackSpeed({ speeds }, u) {
  const n = speeds.length,
    at = u * n,
    i = Math.min(n - 1, Math.floor(at))
  return speeds[i] + (speeds[(i + 1) % n] - speeds[i]) * (at - i)
}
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
  if (count(b) > 1) b.extraTrains = Array.from({ length: count(b) - 1 }, (_, i) => berth(b, i + 1, testing))
  else if (b.extraTrains) b.extraTrains = []
  if (testing) {
    b.tested = false
    b.maxSpeed = 0
  }
}
// People walking the park and player passes share seats and queue positions.
// Passes have no AI, route planning or effect on attendance.
export const patrons = (s) => (s.passes?.length ? s.people.concat(s.passes) : s.people)
export const platform = (b, index) => (index ? b?.stops?.[index - 1] : b)
const lineKey = (b, index) => (index ? b.id + '-' + index : b.id)
export const queueTiles = (net, b, index) => net.lines.get(lineKey(b, index))
export const queueEntry = (net, b, index) =>
  b.ports ? b.access && queueTiles(net, b, index)?.at(-1) : b.access
export const queueApproach = (net, b, index) => net.approaches.get(platform(b, index))

export function compileLines(net) {
  net.lines = new Map()
  net.approaches = new Map()
  net.queuesBack = new Map()
  // The buffers live with the current layout. Refill them in attendance
  // order on each tick, including newly joined and cancelled player passes.
  net.dispatch = Object.create(null)
  for (let b of net.rides) {
    const queues = []
    net.dispatch[b.id] = { queues, aboard: [], boarding: [] }
    b.waiting = 0
    b.queueLimit = 0
    if ((b.dock || 0) > (b.stops?.length || 0)) b.dock = 0
    for (const [i, stop] of [b, ...(b.stops || [])].entries()) {
      queues.push([])
      const line = net.trails.get(stop)
      net.lines.set(lineKey(b, i), line)
      if (b.access && line.length > 1) {
        const pose = { lineDistance: line.length - 1 + approach }
        poseInLine(pose, line, stop)
        net.approaches.set(stop, pose.line)
      }
      stop.lineCount = 0
      stop.lineLimit = b.access ? line.length * 3 : 0
      b.queueLimit += stop.lineLimit
    }
    if (!b.testing && (!b.access || b.broken || !b.open)) {
      if (count(b) === 1) b.running = false
    }
  }
}
const queueOrder = (a, b) => a.joined - b.joined || a.position - b.position || a.id - b.id
// Keep a physical place until unload, even if an earlier rider leaves or a
// park snapshot replaces the people array. Start a party on a free pair.
function assignSeat(p, aboard, seats, joining = 1) {
  const used = new Set()
  for (const other of aboard) {
    if ((other.train || 0) === (p.train || 0)) used.add(other.seatIndex)
  }
  if (Number.isInteger(p.seatIndex) && p.seatIndex >= 0 && p.seatIndex < seats && !used.has(p.seatIndex))
    return
  if (p.party) {
    const mate = aboard.find(
      (r) => r.party === p.party && (r.train || 0) === (p.train || 0) && !used.has(r.seatIndex ^ 1),
    )
    if (mate && (mate.seatIndex ^ 1) < seats) {
      p.seatIndex = mate.seatIndex ^ 1
      return
    }
    for (let i = 0; joining > 1 && i + 1 < seats; i += 2) {
      if (!used.has(i) && !used.has(i + 1)) {
        p.seatIndex = i
        return
      }
    }
  }
  let i = 0
  while (used.has(i)) i++
  p.seatIndex = i
}
export function compileOperations(s, net, goods) {
  const waiting = []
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
    }
    if (!target?.open) {
      leaveLine(p)
      p.seated = false
      p.train = undefined
    } else if (p.queuing) waiting.push(p)
    const aboard = net.dispatch[p.target]?.aboard
    if (p.seated && aboard) {
      assignSeat(p, aboard, seatsPerTrain(target, goods[target.type]))
      aboard.push(p)
    } else p.seatIndex = undefined
  }
  // Legacy saves record a place, but no walking distance. Rebuild the queue
  // in arrival order and release the excess if a path was just shortened.
  for (const p of waiting.sort(queueOrder)) {
    const ride = net.byId[p.target]
    const st = platform(ride, p.board)
    const trail = queueTiles(net, ride, p.board)
    if (!trail?.length || st.lineCount >= st.lineLimit) {
      unload(p)
      if (trail?.length && !net.links[p.x + ',' + p.z]) [p.x, p.z] = trail.at(-1)
      continue
    }
    ride.waiting++
    p.position = ++st.lineCount
    net.queuesBack.set(st, p)
    ;[p.x, p.z] = st.access
    poseInLine(p, trail, st)
  }
}
export function joinQueue(s, p, b, net) {
  const stop = b.stops?.[p.board - 1] || b
  if (!b.open || !b.access || !stop.access || b.testing || b.broken || stop.lineCount >= stop.lineLimit)
    return false
  const trail = net && queueTiles(net, b, p.board)
  stop.lineCount++
  p.queuing = true
  p.joined = s.time
  p.position = stop.lineCount
  p.lineDistance = trail ? trail.length - 1 + (p.approach || p.pass ? approach : 0) : 0
  p.approach = undefined
  p.lineMoving = false
  ;[p.x, p.z] = stop.access
  if (trail) {
    poseInLine(p, trail, stop)
    net.queuesBack.set(stop, p)
  }
  b.waiting = (b.waiting || 0) + 1
  p.thought = 'Waiting in line for ' + b.name + '.'
  return true
}
export function unload(p, b) {
  if (p.queuing) {
    // Someone leaving a line returns to the path where they were standing.
    if (p.line && p.lineDistance >= 0) {
      p.x = Math.round(p.line[0])
      p.z = Math.round(p.line[1])
    }
  } else if (b?.egress) [p.x, p.z] = b.egress
  if (p.party) p.party = undefined
  p.departing = undefined
  p.approach = undefined
  leaveLine(p)
  p.wait = 0
  p.train = undefined
  p.seatIndex = undefined
  p.seated = false
  p.served = false
  p.target = 0
  p.route = []
  p.u = 0
}
// One station, one file. Each patron follows the person physically ahead of
// them, even when several numbered places become free in the same tick.
function serveLine(s, net, b, index, line, aboard, g, dt, admit, plan) {
  const stop = platform(b, index)
  const trail = queueTiles(net, b, index)
  if (line.length > 1) line.sort(queueOrder)
  let ahead
  let entering = -1
  for (const p of line) {
    if (!p.queuing) continue
    const delay = s.time - p.joined
    if (!p.pass && delay > 40 + (p.seed % 36)) {
      unload(p)
      p.last = b.id
      p.happy = Math.max(0, p.happy - 6)
      plan(s, p, net)
      p.thought = 'I gave up waiting for ' + b.name + '.'
      continue
    }
    if (p.pass && b.price > Math.min(p.quote, p.wallet)) {
      if (p.party) {
        for (const r of line) if (r !== p && r.party === p.party) unload(r)
      }
      unload(p)
      continue
    }
    // Only the head of this station's queue can use the gate. Check room
    // for the whole party first, then let each member walk in separately.
    // Multiplayer guests wait for the host's ticket confirmation.
    let boarding = -1,
      joining = 1
    if (!ahead && entering < 0) {
      if (p.party) {
        const party = line.filter((r) => r.queuing && r.party === p.party)
        joining = party.length
        if (party.length > seatsPerTrain(b, g)) {
          for (const r of party) unload(r)
          continue
        }
        const reserved = aboard.find((r) => r.party === p.party)?.train
        boarding = boardingTrain(b, index, aboard, g, party.length, reserved)
      } else boarding = boardingTrain(b, index, aboard, g)
    }
    const through = advanceInLine(p, trail, stop, ahead, boarding >= 0, dt)
    if (boarding >= 0 && p.lineDistance <= 0.45) entering = boarding
    if (through && !(p.party && net.remote)) {
      leaveLine(p)
      if (admit(s, p, b, g, net)) {
        p.train = boarding
        assignSeat(p, aboard, seatsPerTrain(b, g), joining)
        aboard.push(p)
        b.lastWait = delay
      } else plan(s, p, net)
      continue
    }
    p.position = ++stop.lineCount
    ahead = p
  }
  if (ahead) net.queuesBack.set(stop, ahead)
  // Keep a train at the platform during the actual walk through the gate.
  // A guest still at the far end of a long path needn't delay a dispatch.
  return entering
}
function collectRiders(s, net, people, plan) {
  for (const p of people) {
    if (!p.seated && !p.queuing) continue
    const b = net.byId[p.target]
    if (!b?.open || b.testing || b.broken || !b.access || (!s.open && p.queuing)) {
      unload(p, platform(b, p.board))
      plan(s, p, net)
      continue
    }
    const group = net.dispatch[b.id]
    if (!group) continue
    if (p.queuing) group.queues[p.board || 0]?.push(p)
    else group.aboard.push(p)
  }
}
const singleStation = [{ station: 0, u: 0 }]
export function moveRides(s, net, dt, goods, admit, plan, notice) {
  net.queuesBack.clear()
  for (const b of net.rides) {
    const { queues, aboard, boarding } = net.dispatch[b.id]
    aboard.length = boarding.length = 0
    for (const line of queues) line.length = 0
  }
  collectRiders(s, net, s.people, plan)
  if (s.passes?.length) collectRiders(s, net, s.passes, plan)
  for (const b of net.rides) {
    const g = goods[b.type],
      { queues, aboard, boarding } = net.dispatch[b.id]
    b.waiting = 0
    for (let i = 0; i < queues.length; i++) {
      const stop = platform(b, i)
      stop.lineCount = 0
      if (queues[i].length) {
        const train = serveLine(s, net, b, i, queues[i], aboard, g, dt, admit, plan)
        if (train >= 0) boarding[train] = true
        b.waiting += stop.lineCount
      }
    }
    const working = b.testing || (b.open && b.access && !b.broken)
    const seats = seatsPerTrain(b, g)
    const trains = 1 + (b.extraTrains?.length || 0),
      profile = profiles.get(b)
    // Fixed layouts use their installed signals only in multi-train mode.
    const lines = b.blueprint || trains > 1 ? markers(b) : singleStation
    // A ride that closes partway through coasts home empty. Stopping dead
    // would leave the seats hanging in the air until it opened again.
    const adrift =
      trains === 1 &&
      !b.testing &&
      (b.turn > 0 || !lines.some((m) => m.station !== undefined && m.u === (b.progress || 0)))
    if (!working && !adrift) continue
    if (adrift) b.running = true
    if (b.testing) b.runSeconds = (b.runSeconds || 0) + dt
    for (let index = 0; index < trains; index++) {
      const t = index ? b.extraTrains[index - 1] : b
      const u = t.progress || 0
      const here = trains > 1 ? lines.findIndex((m) => m.u === u) : -1
      const locked = here >= 0 && !clearAhead(b, here, t)
      t.held = false
      if (!t.running && !b.testing) {
        t.loading = (t.loading || 0) + dt
        if (boarding[index] || t.loading < 1.25) continue
        if (t.loading < (b.maxWait ?? 3)) {
          const load = trains === 1 ? aboard.length : passengers(aboard, index)
          if (load < Math.max(1, seats * (b.minLoad ?? 0))) continue
        }
      }
      if (locked) {
        t.held = true
        t.velocity = 0
        continue
      }
      if (!t.running) {
        t.loading = 0
        t.running = true
        t.turn = 0
        t.velocity = 0
        b.dispatches = (b.dispatches || 0) + 1
      }
      const next = nextLine(lines, u),
        marker = lines[next < 0 ? 0 : next]
      const boundary = next < 0 ? 1 : marker.u
      const length = profile?.length || routeLength(b)
      const laps = b.laps || 1
      let speed = (length * pace(b)) / g.time
      const lap = b.testing ? Math.floor((t.travel || 0) + 1e-9) : t.turn || 0
      const stopping = marker.brake
        ? trains > 1 && !clearAhead(b, next, t)
        : queues.length > 1 || lap + 1 >= laps
      if (profile) {
        // Work at normal pace throughout, so a faster setting shortens the
        // whole run evenly, including its start and stop.
        let v = trackSpeed(profile, u)
        const remaining = (boundary - u) * length
        if (stopping) v = Math.min(v, approachSpeed(remaining))
        else if (marker.brake) v = Math.min(v, approachSpeed(remaining, 1.45))
        if (t.velocity !== undefined) v = Math.min(v, t.velocity + departure * dt * pace(b))
        t.velocity = v
        speed = v * pace(b)
      }
      const delta = (dt * speed) / length
      const reached = delta >= boundary - u - 1e-10
      // Carry the rest of the step past a green signal or into the next lap.
      // Dropping it makes the train stutter for a frame.
      const moved = reached && stopping ? boundary - u : Math.max(delta, reached ? boundary - u : 0)
      if (index === 0) {
        if (profile) b.elapsed = (b.elapsed || 0) + dt * pace(b)
        else if (returns(b)) {
          b.progress = u + moved
          b.elapsed = runClock(b, g.time)
        } else {
          const clock = runClock(b, g.time)
          b.elapsed = (b.elapsed || 0) + dt * pace(b) * power(clock, runLength(b, g.time))
        }
      }
      t.progress = reached ? marker.u + (u + moved - boundary) : u + moved
      if (b.testing) {
        t.travel = (t.travel || 0) + moved
        b.maxSpeed = Math.max(speed, b.maxSpeed || 0)
        if (index === 0) b.distance = t.travel * length
      }
      if (!reached) continue
      if (marker.brake) {
        t.held = stopping
        if (t.held) t.velocity = 0
        continue
      }
      t.dock = marker.station
      if (b.testing) continue
      if (queues.length === 1) {
        t.turn = (t.turn || 0) + 1
        if (t.turn < (b.laps || 1)) continue
      }
      t.turn = 0
      t.running = false
      t.velocity = 0
      // Release guests from the exit booth in single file. Players resume
      // control immediately and the first walker leaves room for them.
      let delay = aboard.some((p) => p.pass && (p.train || 0) === index) ? 0.45 : 0
      for (const p of aboard) {
        if (trains > 1 && (p.train || 0) !== index) continue
        if (p.party && net.remote) continue
        unload(p, platform(b, t.dock))
        plan(s, p, net)
        if (!p.pass) {
          p.wait = delay
          p.departing = true
          delay += 0.4
        }
      }
    }
    if (b.testing && vehicles(b).every((t) => t.travel >= (b.laps || 1) - 1e-8)) {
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
