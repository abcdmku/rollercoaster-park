import { key, near, pathLink } from './park.js'
import { gateChoices, stations } from './build.js'
import { vectors } from './track.js'

// Only ordinary footpaths can carry through traffic. Add each entrance and
// exit back as a dead end once its connection to the public path is known.
function publicPaths(s, ports) {
  const links = {},
    tileIndex = {},
    tiles = []
  const publicTile = (at) => {
    const k = key(...at)
    return !ports[k] && s.paths[k] && s.paths[k] !== 'queue'
  }
  const pending = [[0, 20]]
  for (const at of pending) {
    const k = key(...at)
    if (links[k] || !publicTile(at)) continue
    tileIndex[k] = tiles.length
    tiles.push(at)
    links[k] = near(...at).filter((n) => publicTile(n) && pathLink(s, ...at, ...n))
    for (const n of links[k]) if (!links[key(...n)]) pending.push(n)
  }
  const walk = tiles.filter(([, z]) => z < 20)
  if (!walk.length) walk.push([0, 20])
  return { links, tiles, tileIndex, walk, publicCount: tiles.length }
}

// Prefer a straight continuation when two queue runs touch side by side.
export function adjacent(s, [x, z], [dx, dz], accept, gate = false) {
  const options = near(x, z).filter(
    (at) =>
      (!gate || at[0] !== x - dx || at[1] !== z - dz) && accept(key(...at)) && pathLink(s, x, z, ...at),
  )
  return options.find(([a, b]) => a === x + dx && b === z + dz) || options[0]
}

function attach(graph, start, trail) {
  let prev = start
  for (let i = trail.length - 1; i >= 0; i--) {
    const at = trail[i],
      k = key(...at)
    graph.tileIndex[k] = graph.tiles.length
    graph.tiles.push(at)
    graph.links[key(...prev)].push(at)
    graph.links[k] = [prev]
    prev = at
  }
}

function trace(s, net, stops, overlap) {
  const graph = publicPaths(s, net.ports)
  const claimed = new Set()
  const routes = stops.map(({ b, stop, index }) => {
    const { in: entry, out: exit } = stop.ports
    const choices = gateChoices(b, index)
    const valid = (gate) => {
      if (!gate) return false
      const k = key(...gate)
      return (
        !overlap.has(k) &&
        !net.occupied[k] &&
        s.paths[k] &&
        choices.some((slot) => slot.join() === gate.join())
      )
    }
    const line = valid(entry) ? [entry.slice(0, 2)] : []
    return { line, exit: valid(exit) && s.paths[key(...exit)] !== 'queue' ? exit.slice(0, 2) : null }
  })

  // Grow every line one square per round. No station can swallow the start
  // of a neighbouring line simply because it was built first.
  const freeQueue = (k) => s.paths[k] === 'queue' && !net.ports[k] && !claimed.has(k)
  const publicTile = (k) => graph.tileIndex[k] < graph.publicCount
  for (let depth = 1; depth <= 40; depth++) {
    let extended = false
    for (const [i, route] of routes.entries()) {
      const { line } = route
      if (line.length !== depth) continue
      const tail = line.at(-1),
        prev = line.at(-2)
      const dir = prev ? [tail[0] - prev[0], tail[1] - prev[1]] : vectors[stops[i].stop.ports.in[2]]
      const next = depth < 40 && adjacent(s, tail, dir, freeQueue, depth === 1)
      if (next) {
        line.push(next)
        claimed.add(key(...next))
        extended = true
      } else if (depth > 1) route.mouth = adjacent(s, tail, dir, publicTile)
    }
    if (!extended) break
  }
  for (const [i, route] of routes.entries()) {
    if (route.mouth) attach(graph, route.mouth, route.line)
    if (route.exit) {
      const dir = vectors[stops[i].stop.ports.out[2]]
      const path = adjacent(s, route.exit, dir, publicTile, true)
      if (path) {
        attach(graph, path, [route.exit])
        route.egress = route.exit
      }
    }
  }
  const inLine = new Uint8Array(graph.tiles.length)
  inLine.fill(1, graph.publicCount)
  return { ...graph, routes, inLine, trees: new Map() }
}

function issue(stop, route) {
  if (!route.line.length) return stop.ports.in ? 'Move the entrance to the station' : 'Place an entrance'
  if (!route.exit) return stop.ports.out ? 'Move the exit onto a clear tile' : 'Place an exit'
  if (route.line.length < 2) return 'Build at least 1 Queue path tile beside the entrance'
  if (!route.mouth) return 'Connect the end of the queue to a public footpath'
  if (!route.egress) return 'Connect the exit directly to a public footpath'
  return ''
}

export function connectStations(s, net, previous) {
  const stops = []
  const overlap = new Set()
  for (const b of net.rides) {
    for (const [index, stop] of stations(b).entries()) {
      // Old parks could open a ride on any adjacent path. Keep the ride and
      // the player's paths intact and let them place the missing gates.
      stop.ports ??= { in: null, out: null }
      for (const port of [stop.ports.in, stop.ports.out]) {
        if (!port) continue
        const k = key(...port)
        if (net.ports[k]) overlap.add(k)
        net.ports[k] = b
      }
      stops.push({ b, index, stop })
    }
  }
  const layout = JSON.stringify(
    stops.map(({ b, index, stop }) => [
      b.id,
      b.type,
      b.x,
      b.z,
      b.rot,
      index,
      stop.ports.in,
      stop.ports.out,
    ]),
  )
  // The save reader has already checked the paths, decks and terrain.
  const graph = previous?.layout === layout ? previous.graph : trace(s, net, stops, overlap)
  Object.assign(net, graph, {
    graph,
    layout,
    edges: previous?.graph === graph ? previous.edges : undefined,
  })
  net.queueOwner = {}
  net.trails = new Map()
  for (const [i, { b, stop }] of stops.entries()) {
    const route = graph.routes[i]
    for (const at of route.line) net.queueOwner[key(...at)] = b
    stop.queueLength = Math.max(0, route.line.length - 1)
    stop.queueMouth = route.mouth
    stop.repairGate = !route.line.length ? 'in' : !route.exit ? 'out' : null
    stop.accessError = stop.stationError = issue(stop, route)
    stop.connected = !stop.stationError
    stop.access = stop.connected ? route.line[0] : null
    stop.egress = route.egress || null
    net.trails.set(stop, route.line)
  }
  for (const b of net.rides) {
    const all = stations(b)
    const index = all.findIndex((stop) => !stop.connected)
    if (index === -1) continue
    b.access = null
    b.open = false
    b.accessError = (all.length > 1 ? 'Station ' + (index + 1) + ' · ' : '') + all[index].stationError
  }
}
