// A circuit is recorded as construction instructions. The preview, renderer,
// collision checks and saved park all use this one path through the pieces.
import { key, goods, ground, height, pathY, inPark, PI, TAU, clamp, LIMIT } from './park.js'
import { families, allowedPiece, stationCost, liftCost } from './families.js'
export const vectors = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]
export const directions = ['East', 'South', 'West', 'North']
export const sections = {
  station: ['Station', 650],
  rail: ['Straight', 48],
  left: ['Left turn', 60],
  right: ['Right turn', 60],
  brake: ['Brakes', 90],
  block: ['Block brake', 185],
  boost: ['Launch', 145],
  loop: ['Vertical loop', 520],
}
export const defaultPiece = () => ({ kind: 'rail', radius: 2, slope: 0, roll: 0, chain: false })
export const edgeKey = (p) => [p.x, p.z, p.dir, p.h].join(',')
export const startEdge = (b) => {
  const [dx, dz] = vectors[b.dir]
  return { x: b.x - dx * 0.5, z: b.z - dz * 0.5, dir: b.dir, h: -(b.depth || 0) || 0 }
}
export const stationTiles = (b) => {
  let [dx, dz] = vectors[b.dir]
  return Array.from({ length: b.size }, (_, i) => [b.x + dx * i, b.z + dz * i])
}
export const isBend = (p) => p.kind === 'left' || p.kind === 'right'
function validPiece(p) {
  if (
    !p ||
    !Object.hasOwn(sections, p.kind) ||
    ![1, 2, 3].includes(p.radius) ||
    ![-2, -1, 0, 1, 2].includes(p.slope) ||
    ![-1, 0, 1].includes(p.roll) ||
    typeof p.chain !== 'boolean' ||
    (p.chain && p.slope < 1)
  )
    return false
  if (p.dig !== undefined && typeof p.dig !== 'boolean') return false
  if (p.kind === 'station') return [3, 4, 5, 6].includes(p.size) && !p.slope && !p.roll
  if (isBend(p)) return Math.abs(p.slope) < 2
  return p.kind === 'rail' || (!p.slope && !p.roll)
}
export function segment(from, p, before, after) {
  if (!validPiece(p)) throw Error('Unknown track piece')
  let bend = isBend(p),
    turn = p.kind === 'left' ? -1 : 1,
    r = p.radius + 0.5,
    loop = p.kind === 'loop'
  let [dx, dz] = vectors[from.dir],
    length = p.kind === 'station' ? p.size : loop ? 5 : bend ? (r * PI) / 2 : p.slope ? 2 : 1
  let steps = loop ? 80 : Math.ceil(length * 6),
    samples = []
  for (let i = 1; i <= steps; i++) {
    let t = i / steps,
      e = (1 - Math.cos(t * PI)) / 2
    let forward = bend ? r * Math.sin((t * PI) / 2) : loop ? 5 * t + 1.9 * Math.sin(t * TAU) : length * t
    let across = bend ? turn * r * (1 - Math.cos((t * PI) / 2)) : loop ? e : 0
    // Match derivatives across repeated climb/descent sections. A hill
    // meets a level piece horizontally and a following slope tangentially.
    let grade = (q) =>
      q && q.slope * p.slope > 0
        ? Math.sign(p.slope) *
          Math.min(
            Math.abs(p.slope),
            (Math.abs(q.slope) * length) / (isBend(q) ? ((q.radius + 0.5) * PI) / 2 : 2),
          )
        : 0
    let rise = loop
      ? 2.12 * (1 - Math.cos(t * TAU))
      : p.slope * t * t * (3 - 2 * t) +
        grade(before) * t * (1 - t) * (1 - t) -
        grade(after) * t * t * (1 - t)
    let x = from.x + dx * forward - dz * across,
      z = from.z + dz * forward + dx * across
    if (i === steps) {
      x = Math.round(x * 2) / 2
      z = Math.round(z * 2) / 2
    }
    samples.push([
      x,
      from.h + rise,
      z,
      Math.sin(PI * t) * p.roll * 0.62,
      p.chain ? 'chain' : p.kind,
      from.dir,
      !!p.dig || (p.kind === 'station' && from.h < 0),
    ])
  }
  let [x, , z] = samples.at(-1)
  let end = { x, z, h: from.h + p.slope, dir: bend ? (from.dir + turn + 4) % 4 : from.dir }
  let cost =
    sections[p.kind][1] +
    (p.kind === 'station' ? p.size * 100 + liftCost(-from.h, p.size) : 0) +
    (p.dig && p.kind !== 'station' ? Math.round(length * 40) : 0) +
    (bend ? 28 * p.radius : 0) +
    Math.abs(p.slope) * 64 +
    (p.roll ? 20 : 0) +
    (p.chain ? 44 : 0) +
    12 * Math.max(0, end.h)
  return { samples, end, cost }
}
function blockMap(samples, datum) {
  let footprint = new Map(),
    clearance = {},
    ceiling = {},
    excavated = {}
  for (let [x, y, z, dig] of samples) {
    x = Math.round(x)
    z = Math.round(z)
    let i = key(x, z)
    footprint.set(i, [x, z])
    clearance[i] = Math.min(clearance[i] ?? Infinity, datum + y)
    ceiling[i] = Math.max(ceiling[i] ?? -Infinity, datum + y)
    if (dig) excavated[i] = true
  }
  return { foot: [...footprint.values()], clearance, ceiling, excavated }
}
export function design(b) {
  if (
    !b ||
    (b.family !== undefined && (typeof b.family !== 'string' || !Object.hasOwn(families, b.family))) ||
    !Number.isInteger(b.x) ||
    !Number.isInteger(b.z) ||
    !vectors[b.dir] ||
    !Number.isInteger(b.dir) ||
    !Number.isFinite(b.base) ||
    Math.abs(b.base) > 2 ||
    (b.trains !== undefined && (!Number.isInteger(b.trains) || b.trains < 1 || b.trains > 6)) ||
    (b.depth !== undefined && ![0, 3, 4, 5, 6, 7, 8].includes(b.depth)) ||
    ![3, 4, 5, 6].includes(b.size) ||
    !Array.isArray(b.pieces) ||
    b.pieces.length > 320
  )
    throw Error('Invalid station')
  let start = startEdge(b),
    end = { ...start },
    cost = stationCost(b.family, b.size, b.depth)
  let [dx, dz] = vectors[b.dir],
    samples = [[start.x, start.h, start.z, 0, 'station', b.dir, !!b.depth]]
  for (let i = 1; i <= b.size * 6; i++)
    samples.push([
      start.x + (dx * i) / 6,
      start.h,
      start.z + (dz * i) / 6,
      0,
      'station',
      b.dir,
      !!b.depth,
    ])
  end.x += b.size * dx
  end.z += b.size * dz
  let closed = false,
    stops = [],
    brakes = [],
    sites = []
  for (let [index, piece] of b.pieces.entries()) {
    if (closed) throw Error('Circuit already complete')
    if (!allowedPiece(b.family, piece)) throw Error('This track system cannot use that section')
    if (['rail', 'block', 'brake'].includes(piece.kind) && !piece.slope && !piece.roll) {
      const [vx, vz] = vectors[end.dir]
      sites.push({
        x: end.x + vx * 0.5,
        z: end.z + vz * 0.5,
        h: end.h,
        dir: end.dir,
        index,
        kind: piece.kind,
      })
    }
    if (piece.kind === 'block') {
      const [vx, vz] = vectors[end.dir]
      brakes.push({
        x: end.x + vx * 0.5,
        z: end.z + vz * 0.5,
        h: end.h,
        dir: end.dir,
        index: samples.length + 2,
        brake: brakes.length + 1,
      })
    }
    if (piece.kind === 'station') {
      const [vx, vz] = vectors[end.dir]
      stops.push({
        x: end.x + vx * 0.5,
        z: end.z + vz * 0.5,
        dir: end.dir,
        size: piece.size,
        h: end.h,
        index: samples.length - 1,
      })
    }
    let section = segment(end, piece, b.pieces[index - 1], b.pieces[index + 1])
    end = section.end
    cost += Math.round(section.cost * families[b.family || 'custom'].rate)
    samples.push(...section.samples)
    closed = edgeKey(end) === edgeKey(start)
  }
  // Boundary vertices are half a tile outside their piece, so only use midpoints for occupancy.
  let centers = samples
    .slice(1)
    .map(([x, y, z], i) => [
      (x + samples[i][0]) / 2,
      (y + samples[i][1]) / 2,
      (z + samples[i][2]) / 2,
      samples[i + 1][6],
    ])
  let plot = blockMap(centers, b.base + 0.65)
  let points = samples
    .slice(0, closed ? -1 : undefined)
    .map(([x, y, z, roll, id, axis]) => [x - b.x, y + 0.65, z - b.z, roll, id, axis])
  const blocks = [{ u: 0, station: 0 }]
  if (stops.length || brakes.length) {
    let cumulative = [0]
    for (let i = 1; i < samples.length; i++) {
      const [x, y, z] = samples[i],
        [a, h, c] = samples[i - 1]
      cumulative.push(cumulative[i - 1] + Math.hypot(x - a, y - h, z - c))
    }
    // Position zero is the first train's berth. Brake markers refer to the
    // front car at the centre of the brake, not to the rear of the train.
    const length = cumulative.at(-1),
      offset = b.size - 0.55
    for (const [i, stop] of stops.entries()) {
      stop.u = (cumulative[stop.index] + stop.size - b.size) / length
      blocks.push({ u: stop.u, station: i + 1 })
    }
    for (const brake of brakes) blocks.push({ ...brake, u: (cumulative[brake.index] - offset) / length })
    blocks.sort((a, b) => a.u - b.u)
  }
  return {
    start,
    end,
    cost,
    samples,
    closed,
    points,
    stops,
    blocks,
    sites,
    family: b.family || 'custom',
    ...plot,
  }
}
export function replaceBrake(b, site) {
  const pieces = b.pieces.slice(),
    piece = pieces[site.index]
  if (!piece || !['rail', 'block', 'brake'].includes(piece.kind) || piece.slope || piece.roll)
    throw Error('Select a level straight section')
  pieces[site.index] = { ...piece, kind: piece.kind === 'block' ? 'rail' : 'block' }
  return { ...b, pieces }
}
export const isBuried = (s, trace, x, z) => trace.ceiling[key(x, z)] <= height(s, x, z) - 1.32
export function belowMap(s, trace) {
  const halls = new Set(
    trace.samples
      .filter((p) => p[4] === 'station' && p[1] < 0)
      .map((p) => key(Math.round(p[0]), Math.round(p[2]))),
  )
  return Object.fromEntries(
    trace.foot
      .filter((c) => isBuried(s, trace, ...c))
      .map((c) => {
        const k = key(...c)
        return [k, trace.ceiling[k] + (halls.has(k) ? 0.73 : 0)]
      }),
  )
}
export function stationIssue(s, b, trace) {
  for (const st of [{ ...b, h: trace.start.h }, ...trace.stops]) {
    if (st.h !== 0 && st.h > -3) return 'Return to station height or dig at least 3 m down'
    if (st.h < 0)
      for (const [x, z] of stationTiles(st)) {
        if (height(s, x, z) - b.base - st.h < 2.7)
          return 'Leave at least 2.7 m of cover for the station hall'
        const k = key(x, z),
          deck = s.decks?.[k]
        if (deck && Math.min(deck.low, deck.low + deck.rise) * 0.38 - b.base - st.h < 2.7)
          return 'Footpath tunnel above the platform'
        if (trace.ceiling[k] - trace.clearance[k] > 0.1) return 'Track crosses the station hall'
      }
  }
  return ''
}
export function validateDesign(s, net, b, trace = design(b)) {
  if (trace.stops.length > 5) return 'A ride can have up to six stations'
  const levelIssue = stationIssue(s, b, trace)
  if (levelIssue) return levelIssue
  let station = new Set([b, ...trace.stops].flatMap((st) => stationTiles(st).map((c) => key(...c))))
  if (Math.abs(height(s, b.x, b.z) - b.base) > 0.001) return 'Station ground has changed'
  for (let [x, z] of trace.foot) {
    if (!inPark(x, z)) return 'Outside park limits'
    let k = key(x, z),
      gap = trace.clearance[k] - height(s, x, z),
      obstacle = net.occupied[k]
    if (gap < 0.37 && !trace.excavated[k]) return 'Track meets the ground. Enable Tunnel to dig.'
    if (
      net.below?.[k] &&
      (isBuried(s, trace, x, z) || trace.clearance[k] - net.below[k].buried[k] < 1.55)
    )
      return 'Another tunnel crosses this tile'
    if (isBuried(s, trace, x, z)) {
      if (
        net.ports?.[k]?.blueprint &&
        [net.ports[k], ...(net.ports[k].stops || [])].some(
          (st, i) =>
            (i ? st.h : -st.blueprint.depth) < 0 &&
            Object.values(st.ports).some((c) => c && key(...c) === k),
        )
      )
        return 'Station lift in the way'
      const deck = s.decks?.[k]
      if (deck && Math.min(deck.low, deck.low + deck.rise) * 0.38 < trace.ceiling[k] + 1.32)
        return 'Footpath tunnel in the way'
      continue
    }
    if (station.has(k) && (height(s, x, z) !== b.base || ground(s, x, z).kind === 'water'))
      return 'Station needs level, dry land'
    if (s.paths[k] && trace.clearance[k] - pathY(s, x, z) < 1.37) return 'Raise track above the path'
    if (obstacle && (goods[obstacle.type].group !== 'scenery' || goods[obstacle.type].w > 1))
      return 'Blocked by ' + obstacle.name
    if (net.ports?.[k]) return 'Gate in the way'
  }
  // Compare non-neighboring samples in nearby square bins, including the closing seam.
  // The whole footprint is inside the park at this point. Two extra cells
  // per side cover the floored edge samples and their one-tile neighbours.
  const stride = 2 * LIMIT + 5,
    bins = new Map(),
    segments = trace.samples
  let walked = 0,
    dist = [0]
  for (let i = 1; i < segments.length; i++) {
    let [x, y, z] = segments[i],
      [a, h, c] = segments[i - 1]
    walked += Math.hypot(x - a, y - h, z - c)
    dist.push(walked)
  }
  for (let i = 0; i < segments.length; i++) {
    const [x, h, z] = segments[i]
    if (h < -8.01) return 'Maximum depth is 8 m'
    if (h > 12.1) return 'Maximum height is 12 m'
    const bin = Math.floor(x) * stride + Math.floor(z)
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        const near = bins.get(bin + dx * stride + dz)
        if (!near) continue
        for (let j of near) {
          let d = dist[i] - dist[j]
          if (d < 1.4 || (trace.closed && walked - d < 1.4)) continue
          let [xx, y, zz] = segments[j]
          if (Math.abs(h - y) < 1.08 && Math.hypot(x - xx, z - zz) < 0.76) return 'Track would collide'
        }
      }
    const bucket = bins.get(bin)
    if (bucket) bucket.push(i)
    else bins.set(bin, [i])
  }
  return ''
}
export function advance(s, net, b, p) {
  if (b.pieces.length >= 320) throw Error('Track limit reached')
  const built = design(b)
  let section = segment(built.end, p, b.pieces.at(-1))
  section.cost = Math.round(section.cost * families[b.family || 'custom'].rate)
  let next = { ...b, pieces: [...b.pieces, { ...p }] }
  let trace = design(next),
    error = validateDesign(s, net, next, trace)
  if (!error && s.mode !== 'free' && s.cash < section.cost) error = 'Not enough cash'
  return { next, trace, error, ...section }
}
// Search for a short return using real pieces. Candidates cannot cross either
// committed rails or other parts of their proposed return at the same height.
export function routeHome(s, net, b) {
  let base = design(b)
  if (base.closed) return []
  let goal = edgeKey(base.start),
    seen = new Set(),
    open = [{ plan: b, at: base.end, score: 0, steps: [] }]
  let candidates = ['rail', 'left', 'right'].map((kind) => ({ ...defaultPiece(), kind, radius: 1 }))
  for (let i = 0; i < 180 && open.length; i++) {
    open.sort((a, b) => b.score - a.score)
    let cur = open.pop(),
      id = edgeKey(cur.at)
    if (id === goal) return cur.steps
    if (seen.has(id) || cur.steps.length > 65) continue
    seen.add(id)
    let delta = cur.at.h - base.start.h
    let choices = delta ? [{ ...defaultPiece(), slope: -Math.sign(delta) }, ...candidates] : candidates
    for (let p of choices) {
      if (cur.at.h < 0 || p.slope + cur.at.h < 0) p = { ...p, dig: true }
      let at = segment(cur.at, p).end
      if (seen.has(edgeKey(at))) continue
      let plan = { ...cur.plan, pieces: [...cur.plan.pieces, p] }
      if (plan.pieces.length > 320 || validateDesign(s, net, plan)) continue
      let steps = [...cur.steps, p]
      let d = Math.abs(at.x - base.start.x) + Math.abs(at.z - base.start.z)
      let score = d + Math.abs(at.h - base.start.h) * 2 + steps.length * 0.8 + (at.dir === b.dir ? 0 : 1)
      open.push({ at, plan, score, steps })
    }
  }
  throw Error('No short return found. Extend the track or remove a piece.')
}
export function report(trace) {
  let length = 0,
    peak = 0,
    drop = 0,
    top = -Infinity,
    turns = 0,
    prev
  for (let [x, h, z, , id] of trace.samples) {
    if (prev) length += Math.hypot(x - prev[0], h - prev[1], z - prev[2])
    if (id !== prev?.[3] && ['loop', 'left', 'right'].includes(id)) turns++
    prev = [x, h, z, id]
    peak = Math.max(peak, h)
    top = Math.max(top, h)
    drop = Math.max(drop, top - h)
  }
  return {
    length,
    peak,
    drop,
    thrill:
      trace.family === 'railway'
        ? 2
        : clamp(
            Math.round(2 + peak * 0.7 + turns * 0.45 + length * 0.018),
            1,
            trace.family === 'flume' ? 6 : 10,
          ),
  }
}
