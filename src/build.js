import { families } from './families.js'
import { adjacent } from './access.js'
import { stationHeight, trainLimit } from './blocks.js'
import { setTrainCount } from './operations.js'
import { vectors, design, stationTiles, report, validateDesign, belowMap } from './track.js'
import {
  key,
  connect,
  height,
  ground,
  build,
  checkBuild,
  cells,
  near,
  building,
  pay,
  showCash,
  goods,
  inPark,
  notice,
  pathLink,
  pathY,
} from './park.js'

// Score overlapping construction sites from one small grid. Preserve the
// original scan order for equal scores, then validate only as far as needed.
export function nearestPlot(s, net, cx, cz, rotation, blueprintAt) {
  const reach = 26,
    margin = reach + 10,
    stride = margin * 2 + 1
  const terrain = new Uint8Array(stride * stride)
  const objects = new Float64Array(stride * stride)
  const index = (x, z) => (x + margin) * stride + z + margin
  for (let x = -margin; x <= margin; x++)
    for (let z = -margin; z <= margin; z++) {
      const k = key(x, z),
        i = index(x, z)
      if (!inPark(x, z) || s.paths[k] || ground(s, x, z).kind === 'water') terrain[i] = 2
      const b = net.occupied[k]
      if (b) objects[i] = goods[b.type].group === 'scenery' ? 0.36 : 3
    }
  const [dx, dz] = vectors[rotation]
  const offsets = []
  for (let i = -3; i <= 10; i++)
    for (let j = -6; j <= 6; j++) offsets.push((dx * i - dz * j) * stride + dz * i + dx * j)
  const plots = []
  for (let x = -reach; x <= reach; x++)
    for (let z = -reach; z <= reach; z++) {
      let score = Math.hypot(x - cx, z - cz)
      const origin = index(x, z)
      for (const offset of offsets) {
        score += terrain[origin + offset]
        score += objects[origin + offset]
      }
      plots.push({ x, z, score })
    }
  plots.sort((a, b) => a.score - b.score)
  for (const { x, z } of plots) if (!validateDesign(s, net, blueprintAt(x, z))) return { x, z }
}

export function changeDraft(s, net, next) {
  const current = s.draft ? design(s.draft).cost : 0
  const draft = next || s.draft
  let end
  let cost = 0
  if (next) {
    let plan = design(next),
      err = validateDesign(s, net, next, plan)
    if (err) throw Error(err)
    cost = plan.cost
    end = plan.end
    next.reserved = plan.clearance
  }
  if (cost > current && s.mode !== 'free' && cost - current > s.cash) throw Error('Not enough cash')
  let delta = current - cost
  pay(s, delta)
  if (delta > 0) s.expenses -= delta
  if (delta && draft) {
    const site = end && s.draft ? end : { x: draft.x, z: draft.z, h: -(draft.depth || 0) }
    showCash(s, { ...site, base: draft.base + site.h, pieces: draft.pieces }, delta, 'track')
  }
  s.draft = next
  return delta
}
function rideSettings(b) {
  const {
    music,
    pace,
    cars,
    trainCount,
    carColor,
    laps,
    inspect,
    minLoad,
    maxWait,
    dispatches,
    lastInspection,
  } = b
  return {
    music,
    pace,
    cars,
    trainCount,
    carColor,
    laps,
    inspect,
    minLoad,
    maxWait,
    dispatches,
    lastInspection,
  }
}
export function editTrack(s, b) {
  if (s.draft) throw Error('Finish the current track first')
  if (!b.blueprint || !s.objects.includes(b)) throw Error('Select a custom coaster')
  if (b.open || b.testing) throw Error('Close the ride before changing its track')
  if (b.broken) throw Error('Repair the ride before changing its track')
  // Move the existing paid-for rails to the builder. Only subsequent edits cost money.
  let objects = s.objects.filter((o) => o !== b)
  let err = validateDesign(s, connect({ ...s, objects, people: [] }), b.blueprint)
  if (err) throw Error(err)
  const { id, name, price, rides, income, condition, color, ports } = b
  s.draft = {
    ...b.blueprint,
    reserved: b.clearance,
    previous: {
      id,
      name,
      price,
      rides,
      income,
      condition,
      color,
      ports,
      otherPorts: b.stops?.map((st) => st.ports),
      ...rideSettings(b),
    },
  }
  s.objects = objects
}
export function complete(s, net) {
  let draft = s.draft,
    track = design(draft)
  if (!track.closed) throw Error('Track must return to the station')
  let error = validateDesign(s, net, draft, track)
  if (error) throw Error(error)
  let buried = belowMap(s, track)
  let plots = new Set(track.foot.map((c) => key(...c)).filter((k) => !Object.hasOwn(buried, k)))
  s.objects = s.objects.filter((b) => goods[b.type].group !== 'scenery' || !plots.has(key(b.x, b.z)))
  let { previous, reserved, ...blueprint } = draft
  let b = building(s, 'custom', draft.x, draft.z, 0, {
    blueprint,
    points: track.points,
    blocks: track.blocks,
    foot: track.foot,
    clearance: track.clearance,
    buried,
    stops: track.stops.map((st) => ({ ...st, ports: { in: null, out: null } })),
    spent: track.cost,
    open: false,
    ports: { in: null, out: null },
    metrics: report(track),
  })
  const family = families[draft.family || 'custom']
  if (draft.family && draft.family !== 'custom') {
    const count = s.objects.filter((o) => o.blueprint?.family === draft.family).length
    b.name = family.name + (count > 1 ? ' ' + count : '')
    b.price = family.price
    b.color = family.color
  }
  s.draft = null
  if (previous) {
    const { id, name, price, rides, income, condition, color } = previous
    Object.assign(b, { id, name, price, rides, income, condition, color, ...rideSettings(previous) })
    for (const [i, stop] of stations(b).entries())
      for (let side of ['in', 'out']) {
        let gate = (i ? previous.otherPorts?.[i - 1] : previous.ports)?.[side]
        if (!gate) continue
        let [x, z] = gate
        if (s.paths[key(x, z)] && !net.occupied[key(x, z)] && !gateError(s, net, b, side, x, z, i))
          stop.ports[side] = gateChoices(b, i).find((c) => c[0] === x && c[1] === z)
      }
  }
  if (b.stops.length) b.laps = 1
  if (b.trainCount || blueprint.trains)
    setTrainCount(b, Math.min(b.trainCount || blueprint.trains, trainLimit(b)))
  notice(s, b.name + (previous ? ' rebuilt.' : ' built.'))
  return b
}
export const stations = (b) => [b, ...(b.stops || [])]
export const missingStation = (b) => stations(b).findIndex((st) => !st.ports?.in || !st.ports?.out)
export function gateChoices(b, index = 0) {
  // The two prebuilt coasters have their train shed on one short section of
  // the perimeter. Rotate those four bays with the model, including the facing.
  if (b.type === 'rocket' || b.type === 'junior') {
    const dir = (5 - (b.rot || 0)) % 4
    const [dx, dz] = vectors[dir]
    const [start, offset] = b.type === 'rocket' ? [-6, 6] : [-3, 4]
    return Array.from({ length: 4 }, (_, i) => [
      b.x + dz * (start + i) + dx * offset,
      b.z - dx * (start + i) + dz * offset,
      dir,
    ]).filter(([x, z]) => inPark(x, z))
  }
  return legacyGateChoices(b, index)
}
export function legacyGateChoices(b, index = 0) {
  const station = index ? b.stops[index - 1] : b.blueprint
  const tiles = station ? stationTiles(station) : cells(b),
    mask = new Set(cells(b).map((c) => key(...c)))
  const choices = new Map()
  for (let [x, z] of tiles) {
    for (let [i, [dx, dz]] of vectors.entries()) {
      if (station && i % 2 === station.dir % 2) continue
      let k = key(x + dx, z + dz)
      if (mask.has(k) || !inPark(x + dx, z + dz)) continue
      choices.set(k, [x + dx, z + dz, i])
    }
  }
  return [...choices.values()]
}
const parkEntry = (x, z) => x >= 0 && x <= 1 && z >= 20
function otherQueue(net, b, index, k) {
  const owner = net.queueOwner?.[k]
  return owner && (owner !== b || !net.trails.get(stations(b)[index])?.some((c) => key(...c) === k))
}
export function gateError(s, net, b, which, x, z, index = 0) {
  let k = key(x, z)
  if (!gateChoices(b, index).some((c) => c[0] === x && c[1] === z))
    return b.blueprint || b.type === 'rocket' || b.type === 'junior'
      ? 'Choose the side of the station'
      : 'Choose an edge of the ride'
  if (parkEntry(x, z)) return 'Keep the park entrance clear'
  if (s.draft?.reserved?.[k] !== undefined) return 'Unfinished track in the way'
  if (
    (net.ports[k] && net.ports[k] !== b) ||
    stations(b).some((st, i) =>
      ['in', 'out'].some(
        (side) => (i !== index || side !== which) && st.ports?.[side]?.slice(0, 2).join(',') === k,
      ),
    )
  )
    return 'Gate already here'
  if (otherQueue(net, b, index, k)) return 'Queue belongs to another station'
  if (which === 'out' && s.paths[k] === 'queue') return 'Exits need an ordinary footpath'
  if (
    net.occupied[k] &&
    (goods[net.occupied[k].type].group !== 'scenery' || goods[net.occupied[k].type].w > 1)
  )
    return 'Blocked by ' + net.occupied[k].name
  const h = stationHeight(b, index),
    deck = s.decks?.[k]
  if (h < 0) {
    if (net.below[k]) return 'Lift shaft crosses another tunnel'
    if (deck) {
      if (deck.rise || Math.abs(deck.low * 0.38 - (b.blueprint.base + h)) > 0.2)
        return 'Connect a level path at platform height'
    } else if (ground(s, x, z).kind === 'water' || height(s, x, z) < b.blueprint.base + h + 2.2)
      return 'Lift needs dry land over the station'
  } else if (ground(s, x, z).kind === 'water' || height(s, x, z) !== height(s, b.x, b.z) || deck)
    return 'Needs level ground'
  return ''
}
export function setGate(s, net, b, which, x, z, index = 0) {
  const error = gateError(s, net, b, which, x, z, index)
  if (error) throw Error(error)
  const k = key(x, z)
  const stop = stations(b)[index]
  stop.ports ??= { in: null, out: null }
  const old = stop.ports[which]
  if (old && which === 'in' && s.paths[key(...old)] === 'queue') s.paths[key(...old)] = 'path'
  stop.ports[which] = gateChoices(b, index).find((c) => c[0] === x && c[1] === z)
  b.open = false
  b.testing = false
  s.objects = s.objects.filter((o) => o !== net.occupied[k])
  s.paths[k] = which === 'in' ? 'queue' : s.paths[k] || 'path'
}
// A spare square on a wide promenade is usable, but never cut off the path
// beyond a station by replacing the only way through with a private walkway.
function keepsPaths(net, publicPaths, taken) {
  const removed = taken.filter((k) => publicPaths.has(k))
  if (!removed.length) return true
  const seen = new Set(['0,20'])
  for (const k of seen) {
    for (const c of net.links[k]) {
      const next = key(...c)
      if (publicPaths.has(next) && !removed.includes(next)) seen.add(next)
    }
  }
  return seen.size === publicPaths.size - removed.length
}

// Follow a player's unclaimed strip of paint to its actual public end. A
// curved queue may not touch any public tile near the proposed entrance.
function queueTail(s, net, reserved, entry, first) {
  const seen = new Set([key(...entry)])
  const available = (k) =>
    s.paths[k] === 'queue' && !net.ports[k] && !net.queueOwner[k] && !reserved.has(k) && !seen.has(k)
  let prev = entry,
    tail = first
  while (seen.size < 39) {
    seen.add(key(...tail))
    const next = adjacent(s, tail, [tail[0] - prev[0], tail[1] - prev[1]], available)
    if (!next) break
    prev = tail
    tail = next
  }
  return tail
}

// Consider both gates and the first painted queue square together so the
// exit cannot take the only possible queue tile (or vice versa).
function gatePlan(s, net, b, index, publicPaths, reserved) {
  const stop = stations(b)[index]
  const choices = gateChoices(b, index)
  const options = (side) => {
    const current = stop.ports?.[side]
    if (current && !gateError(s, net, b, side, current[0], current[1], index)) return [current]
    return choices.filter(
      ([x, z]) => !reserved.has(key(x, z)) && !gateError(s, net, b, side, x, z, index),
    )
  }
  const paths = ([x, z, dir]) =>
    near(x, z)
      .filter((c) => {
        if (dir !== undefined && c[0] === x - vectors[dir][0] && c[1] === z - vectors[dir][1])
          return false
        return publicPaths.has(key(...c)) && pathLink(s, x, z, ...c)
      })
      .map((c) => key(...c))
  const exits = options('out').map((out) => ({ out, links: paths(out) }))
  const cost = (k) => (publicPaths.has(k) ? 10 : 0) + (net.occupied[k] ? 4 : 0)
  const trail = net.trails.get(stop)
  let best
  for (const entry of options('in')) {
    const [x, z, dir] = entry
    const [dx, dz] = vectors[dir]
    const tiles = near(x, z).filter(([a, c]) => {
      const k = key(a, c)
      if (parkEntry(a, c) || reserved.has(k) || net.ports[k]) return false
      if (a === x - dx && c === z - dz) return false
      if (s.paths[k] === 'queue') return !otherQueue(net, b, index, k) && pathLink(s, x, z, a, c)
      return height(s, a, c) === pathY(s, x, z) && !checkBuild(s, net, 'queue', a, c, 0)
    })
    const painted = adjacent(
      s,
      entry,
      vectors[dir],
      (k) => s.paths[k] === 'queue' && tiles.some((c) => key(...c) === k),
      true,
    )
    for (const queue of painted ? [painted] : [...tiles, null]) {
      const q = queue && key(...queue)
      const tail =
        trail?.[1] && key(...trail[1]) === q
          ? trail.at(-1)
          : queue && queueTail(s, net, reserved, entry, queue)
      const links = tail ? paths(tail) : []
      const straight = queue && queue[0] === x + dx && queue[1] === z + dz
      for (const { out, links: outLinks } of exits) {
        const end = key(...out)
        if (end === key(x, z) || end === q) continue
        const taken = [key(x, z), end, q]
        const reachable = (k) => !taken.includes(k)
        const score =
          (queue ? 200 : 0) +
          (links.some(reachable) ? 100 : 0) +
          (outLinks.some(reachable) ? 100 : 0) +
          (painted ? 40 : 0) +
          (straight ? 3 : 0) +
          (dir === out[2] ? 2 : 0) +
          (Math.hypot(out[0] - x, out[1] - z) >= 2 ? 1 : 0) -
          cost(key(x, z)) -
          cost(end) -
          cost(q)
        if (best && best.score >= score) continue
        if (!keepsPaths(net, publicPaths, taken)) continue
        best = {
          in: entry,
          out,
          queue,
          score,
          taken,
          mouth: links.find(reachable),
          exit: outLinks.find(reachable),
        }
      }
    }
  }
  return best
}
export function autoGates(s, net, b) {
  const chosen = []
  const publicPaths = new Set(net.tiles.slice(0, net.publicCount).map((c) => key(...c)))
  const reserved = new Set()
  // Leave each existing station's connection to the public path intact.
  for (const k of publicPaths) if (net.links[k].some((c) => !publicPaths.has(key(...c)))) reserved.add(k)
  for (const [index, stop] of stations(b).entries()) {
    if (stop.connected) continue
    const plan = gatePlan(s, net, b, index, publicPaths, reserved)
    if (!plan) continue
    for (const which of ['in', 'out']) {
      if (stop.ports?.[which] === plan[which]) continue
      const [x, z] = plan[which]
      setGate(s, net, b, which, x, z, index)
      chosen.push(which)
    }
    if (plan.queue && s.paths[key(...plan.queue)] !== 'queue') build(s, net, 'queue', ...plan.queue)
    for (const k of plan.taken) {
      reserved.add(k)
      publicPaths.delete(k)
    }
    if (plan.mouth) reserved.add(plan.mouth)
    if (plan.exit) reserved.add(plan.exit)
  }
  return chosen
}
export function pathSection(s, net, type, cursor, dir, rise, dig = false) {
  let [dx, dz] = vectors[dir],
    x = cursor.x + dx,
    z = cursor.z + dz,
    k = key(x, z)
  let deck = s.decks?.[key(cursor.x, cursor.z)],
    groundLevel = ground(s, x, z).h
  let low = cursor.h,
    high = low + rise,
    span = Math.min(low, high) - groundLevel
  let cost = goods[type].cost + Math.max(0, span) * 6 + (rise ? 10 : 0) + (span < 0 ? 28 : 0)
  let error = checkBuild(s, net, type, x, z, 0)
  if (error === 'Use a boardwalk over water' && span >= 1) error = ''
  const buried = Math.max(low, high) <= groundLevel - 3
  if (
    dig &&
    buried &&
    inPark(x, z) &&
    !s.paths[k] &&
    s.draft?.reserved?.[k] === undefined &&
    !net.ports[k]
  )
    error = ''
  if (deck?.rise && dir !== deck.dir) error = 'Finish the slope straight ahead'
  if (span < 0 && !dig) error = 'Ground too high. Turn on Tunnel.'
  if (span < 0 && s.paths[k]) error = 'Path already built'
  if (Math.min(low, high) < -18) error = 'Maximum path depth reached'
  if (net.below?.[k] && net.below[k].buried[k] > Math.min(low, high) * 0.38 - 1.32)
    error = 'Ride tunnel in the way'
  if (high > 10) error = 'Height limit'
  if (cost > s.cash && s.mode !== 'free') error = 'Not enough cash'
  if (net.occupied[k]?.clearance && net.occupied[k].clearance[k] - Math.max(low, high) * 0.38 < 1.37)
    error = 'Coaster above'
  return { x, z, cost, dir, low, rise, h: high, span, error }
}
export function extendPath(s, net, type, section) {
  if (section.error) throw Error(section.error)
  let { x, z, dir, rise, low, cost, span } = section,
    k = key(x, z)
  s.paths[k] = type
  if (span || rise) {
    s.decks ??= {}
    s.decks[k] = { dir, rise, low }
  } else if (s.decks) delete s.decks[k]
  if (Math.max(low, low + rise) > ground(s, x, z).h - 3)
    s.objects = s.objects.filter((o) => o !== net.occupied[k] || goods[o.type].group !== 'scenery')
  pay(s, -cost)
}
