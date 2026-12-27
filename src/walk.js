import { clamp, findRoute, key, pathY, TAU } from './park.js'
import { queueApproach, queueEntry } from './operations.js'
import { counters, serviceSites } from './visit.js'

// The local camera can walk freely, match a queue position or follow a visitor.
export const tileOf = (p) => [Math.round(p.x), Math.round(p.z)]
const linked = (net, x, z, a, b) => net.links[key(x, z)]?.some(([i, j]) => i === a && j === b)
const radius = 0.17
const fromAngle = (x, z) => Math.atan2(x, -z)

export function walkHeight(s, p) {
  return walkHeightAt(s, p.x, p.z, p.watch || p.attached ? p.queueGuest : null)
}

export function walkHeightAt(s, px, pz, guest) {
  // The last step inside the turnstile can cross the edge of the path tile.
  // Stay on the platform level, including in an underground station.
  if (guest?.lineDistance < 0) return pathY(s, guest.x, guest.z)
  const x = Math.round(px),
    z = Math.round(pz),
    deck = s.decks?.[key(x, z)]
  if (!deck) return pathY(s, x, z)
  const offset = (deck.dir % 2 ? pz - z : px - x) * (deck.dir < 2 ? 1 : -1)
  return (deck.low + (0.5 + offset) * deck.rise) * 0.38
}

export function nearestPath(net, x, z, avoidGates = false) {
  let best = Infinity,
    tile = null
  // The path graph already keeps each connected coordinate in link order.
  for (const at of net.tiles || []) {
    const [a, b] = at
    const d = (a - x) ** 2 + (b - z) ** 2 + (avoidGates && net.ports[key(a, b)] ? 6 : 0)
    if (d < best) {
      best = d
      tile = at
      if (!d) break
    }
  }
  return tile?.slice() ?? null
}

export function startWalk(s, net, focus, guest) {
  // Use a promenade with a view for each starter park. Panning first or choosing
  // a particular visitor instead starts the walk right by the chosen location.
  let { cx: x, cz: z } = focus,
    yaw = focus.walkYaw
  if (guest) {
    x = guest.x
    z = guest.z
    yaw = Math.PI - guest.dir
  } else if (x === 0 && z === 0) {
    const scenic = {
      pine: [0, 8, 0.04],
      junction: [4, 5, -1.24],
      valley: [1, 6, -1.45],
      pier: [0, 8, -1.4],
      lake: [1, 14, 0],
      free: [0, 20, 0],
    }[s.mode]
    if (scenic) [x, z, yaw] = scenic
  }
  const at = nearestPath(net, x, z, !guest)
  if (!at) return null
  if (yaw === undefined || (at[0] - x) ** 2 + (at[1] - z) ** 2 > 2) {
    const connections = net.links[key(...at)]
    const next = connections.find(([a, b]) => b < at[1]) || connections[0]
    yaw = next ? fromAngle(next[0] - at[0], next[1] - at[1]) : 0
  }
  return { x: at[0], z: at[1], yaw, pitch: 0.12, stride: 0, bob: 0, trip: null }
}

// Check every tile touched by the footprint, including at diagonal corners.
// A path on another level can't be entered from the side of a ramp.
function clear(net, at, x, z) {
  const a = Math.round(x),
    b = Math.round(z)
  if (!net.links[key(a, b)]) return false
  const [i, j] = tileOf(at)
  if ((a !== i || b !== j) && !linked(net, i, j, a, b)) return false
  const u = Math.round(x + (x > a ? radius : -radius))
  const v = Math.round(z + (z > b ? radius : -radius))
  if (a !== u && !linked(net, a, b, u, b)) return false
  if (b !== v && !linked(net, a, b, a, v)) return false
  return a === u || b === v || (linked(net, u, b, u, v) && linked(net, a, v, u, v))
}

function slide(p, net, dx, dz) {
  const parts = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.065))
  for (let i = 0; i < parts; i++) {
    if (dx && clear(net, p, p.x + dx / parts, p.z)) p.x += dx / parts
    if (dz && clear(net, p, p.x, p.z + dz / parts)) p.z += dz / parts
  }
}

export function entrances(net) {
  if (net.entrances) return net.entrances
  const sites = []
  for (const ride of net.rides) {
    for (let index = 0; index <= (ride.stops?.length || 0); index++) {
      const at = queueEntry(net, ride, index)
      if (!at || !net.links[key(...at)]) continue
      // Approach a painted queue from the back and look along it toward the gate.
      const approach = queueApproach(net, ride, index)
      const [x, z] = approach
      const dir = x > at[0] ? 0 : x < at[0] ? 2 : z > at[1] ? 1 : 3
      sites.push({
        get name() {
          return ride.name + (ride.stops?.length ? ' · Station ' + (index + 1) : '')
        },
        at,
        approach,
        ride,
        index,
        dir,
      })
    }
  }
  return (net.entrances = sites)
}

export function nearby(p, net, sites = entrances(net)) {
  const [x, z] = tileOf(p)
  let site = null,
    best = 1.52
  for (const item of sites) {
    const [a, b] = item.at
    if ((x !== a || z !== b) && !linked(net, x, z, a, b)) continue
    const d = Math.hypot(p.x - a, p.z - b)
    if (d < best) {
      site = item
      best = d
    }
  }
  return site
}

export function walkTo(p, net, at, name) {
  if (!net.links[key(...at)]) return false
  const from = tileOf(p)
  const path = findRoute(net, from, at)
  if (!path) return false
  const steps = [from, ...path]
  const entry = entrances(net).find((site) => site.at[0] === at[0] && site.at[1] === at[1])
  if (entry) {
    const [x, z] = entry.approach
    // A dead end can have a fence behind the last place in line. Keep
    // the walker's footprint inside the path until they join.
    const edge = 0.5 - radius - 0.001
    steps[steps.length - 1] = clear(net, { x: at[0], z: at[1] }, x, z)
      ? entry.approach
      : [at[0] + clamp(x - at[0], -edge, edge), at[1] + clamp(z - at[1], -edge, edge)]
  }
  p.trip = { name, at, steps, look: false }
  return true
}

// Reconcile a host's path edits without moving anyone else's camera.
export function recoverWalk(p, net) {
  if (!clear(net, p, p.x, p.z)) {
    const spot = nearestPath(net, p.x, p.z)
    if (!spot) return false
    p.x = spot[0]
    p.z = spot[1]
  }
  if (p.trip && !walkTo(p, net, p.trip.at, p.trip.name)) p.trip = null
  return true
}

function stroll(p, net, distance, dt) {
  const trip = p.trip
  while (distance > 0 && trip.steps.length) {
    const [x, z] = trip.steps[0]
    const dx = x - p.x,
      dz = z - p.z,
      d = Math.hypot(dx, dz)
    if (d < 0.001) {
      trip.steps.shift()
      continue
    }
    if (!trip.look) {
      const delta = fromAngle(dx, dz) - p.yaw
      const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
      p.yaw += clamp(turn, -dt * 4, dt * 4)
      p.pitch += (0.075 - p.pitch) * Math.min(1, dt * 4)
      if (Math.abs(turn) > 1.15) break
    }
    const part = Math.min(d, distance)
    const beforeX = p.x,
      beforeZ = p.z
    slide(p, net, (dx * part) / d, (dz * part) / d)
    if (Math.hypot(p.x - beforeX, p.z - beforeZ) < part * 0.94) {
      p.trip = null
      return
    }
    distance -= part
    if (part === d) trip.steps.shift()
  }
  if (!trip.steps.length) {
    // Look into the entrance instead of down the side of its booth.
    if (trip.following) {
      p.trip = null
      return
    }
    const sites = [...entrances(net), ...counters(net)]
    const site =
      sites.find((site) => site.ride.id === p.prefer && key(...site.at) === key(...trip.at)) ||
      nearby(p, net, sites)
    if (!trip.look && site?.dir !== undefined && key(...site.at) === key(...trip.at)) {
      const face = ((site.dir - 1) * Math.PI) / 2
      if (site.food) {
        const dx = trip.at[0] - Math.sin(face) * 0.29 - p.x,
          dz = trip.at[1] + Math.cos(face) * 0.29 - p.z
        const ratio = Math.min(1, dt * 12)
        slide(p, net, dx * ratio, dz * ratio)
      }
      const delta = face - p.yaw
      const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
      p.yaw += clamp(turn, -dt * 3.4, dt * 3.4)
      p.pitch += ((site.food ? 0.247 : 0.14) - p.pitch) * Math.min(1, dt * 7)
      if (Math.abs(turn) > 0.04 || (site.food && p.pitch < 0.218)) return
    }
    p.trip = null
  }
}

export function look(p, dx, dy) {
  p.yaw = (p.yaw + dx) % TAU
  p.pitch = clamp(p.pitch + dy, -1.28, 1.28)
  if (p.trip) p.trip.look = true
  if (p.watch || p.attached) p.freeLook = 1.9
  if (p.friend) p.followLook = 1.9
}

// Real time, independent of the park clock. Substeps prevent fast movement
// from crossing a fence or a one-tile gap on a slow frame.
export function walkStep(p, net, input, dt, reduced = false) {
  const { forward = 0, right = 0, turn = 0, tilt = 0, run = false } = input
  const speed = run ? 4.4 : 2.28
  const x = p.x,
    z = p.z,
    yaw = p.yaw,
    pitch = p.pitch,
    bob = p.bob
  if (turn || tilt) look(p, turn * dt * 2.14, tilt * dt * 1.42)
  if (forward || right) {
    p.friend = null
    p.trip = null
    p.prefer = null
    const amount = (dt * speed) / Math.max(1, Math.hypot(forward, right))
    const sin = Math.sin(p.yaw),
      cos = Math.cos(p.yaw)
    slide(p, net, (forward * sin + right * cos) * amount, (right * sin - forward * cos) * amount)
  } else if (p.trip) stroll(p, net, dt * speed, dt)
  const distance = Math.hypot(p.x - x, p.z - z)
  p.stride = (p.stride + distance * 7.4) % TAU
  p.bob = !reduced && distance > 0.0001 ? 0.009 * Math.sin(p.stride) : 0
  return !!(distance || yaw !== p.yaw || pitch !== p.pitch || bob !== p.bob)
}

// Share the model's position, including its lane on the path. This keeps
// picking, map tracking and the final approach aimed at the same person.
export function guestPosition(g, out) {
  if (g.line && !out) return g.line
  out ??= []
  if (g.line) {
    out[0] = g.line[0]
    out[1] = g.line[1]
    return out
  }
  const next = (g.route.length <= 1 && g.approach) || g.route[0]
  const u = g.route.length ? g.u : 1
  const x = next ? g.x + (next[0] - g.x) * u : g.x
  const z = next ? g.z + (next[1] - g.z) * u : g.z
  // Merge onto the centerline over the final tile, including the tick before joining.
  const lane = !g.target || g.route.length > 1 ? 1 : 1 - u
  out[0] = g.seed == null ? x : x + ((g.seed % 19) / 19 - 0.5) * 0.58 * lane
  out[1] = g.seed == null ? z : z + ((g.seed % 11) / 11 - 0.5) * 0.56 * lane
  return out
}

export function nearestGuest(s, p) {
  let first,
    best = Infinity
  for (const guest of s.people) {
    if (guest.job || guest.seated || guest.leaving) continue
    const [x, z] = guestPosition(guest)
    const distance = Math.hypot(x - p.x, z - p.z)
    if (distance < best) {
      best = distance
      first = guest
    }
  }
  return first
}

// When the guest boards the caller switches to that train's on-ride camera.
export function trackVisitor(p, guest, net, dt, reduced, initial = false) {
  const [a, b] = guest.route[0] || [guest.x, guest.z]
  const [x, z] = guestPosition(guest)
  const d = Math.hypot(x - p.x, z - p.z)
  // Joining from a neighboring tile and multiplayer corrections can both leave
  // a gap. Catch up at a bounded speed while tracking normal steps directly.
  const blend = initial || !guest.queuing || d < 0.002 ? 1 : Math.min(1, (dt * 5.5) / d)
  p.x += (x - p.x) * blend
  p.z += (z - p.z) * blend
  p.queueGuest = guest.queuing ? guest : null
  p.bob = !reduced && guest.route.length && !guest.queuing ? Math.sin(guest.u * 7) * 0.008 : 0
  if (!p.watch && !p.attached) return
  p.freeLook = Math.max(0, (p.freeLook || 0) - dt)
  if (p.freeLook) return
  let angle = Math.PI - guest.dir
  if (guest.route.length) angle = fromAngle(a - guest.x, b - guest.z)
  else if (guest.wait > 0 && net.byId[guest.target]) {
    const shop = net.byId[guest.target]
    angle = fromAngle(shop.x - x, shop.z - z)
  }
  // On selection the moving camera handles the turn. Set its live destination
  // to the current heading, even if the guest just changed paths.
  if (initial) p.yaw = angle
  else {
    const diff = angle - p.yaw
    p.yaw += clamp(Math.atan2(Math.sin(diff), Math.cos(diff)), -dt * 4, dt * 4)
  }
  p.pitch += (0.08 - p.pitch) * Math.min(1, dt * 3)
}

export function interaction(s, net, p) {
  const ride = nearby(p, net)
  const food = nearby(p, net, serviceSites(s, net))
  if (
    food &&
    (!ride ||
      (key(...tileOf(p)) === key(...food.at) &&
        (p.prefer === food.ride.id || key(...tileOf(p)) !== key(...ride.at))))
  )
    return food
  return ride || food
}
