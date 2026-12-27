// Signed distance along a station's path. Zero is the centre of the entrance
// tile. The gate posts are 0.39 tiles towards the ride, past the first guest.
const boardingPoint = -0.72
export const approach = 0.37
const spacing = 1 / 3
const radius = 0.22
const pace = 1.3
const outward = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]
const place = (index) => index * spacing - 0.3

function gateNormal(stop) {
  if (stop.ports?.in) return outward[stop.ports.in[2]]
  // On older rides with automatic access, infer which side faces the path.
  const x = stop.access[0] - stop.x,
    z = stop.access[1] - stop.z
  return outward[Math.abs(x) > Math.abs(z) ? (x > 0 ? 0 : 2) : z < 0 ? 3 : 1]
}

// Trace from the gate towards the midway. A painted tile belongs to only one
// station, even when two nearby entrances connect to the same strip of paint.
export function queueTrail(s, net, stop, claimed) {
  if (!stop.access) return []
  const tiles = [stop.access]
  while (tiles.length < 40) {
    const tail = tiles.at(-1).join(',')
    const next = net.links[tail]?.find((tile) => {
      const k = tile.join(',')
      return s.paths[k] === 'queue' && !claimed.has(k) && !net.ports[k]
    })
    if (!next) break
    tiles.push(next)
    claimed.add(next.join(','))
  }
  return tiles
}

// Round the bend at each tile centre with a short quadratic curve. Position
// and facing use the same tangent so both walkers and their cameras turn
// gradually. The gate normal also gives single-tile lines their direction.
export function poseInLine(p, trail, stop) {
  p.lineDistance = Math.max(
    boardingPoint,
    Math.min(trail.length - 1 + approach, p.lineDistance ?? place(p.position - 1)),
  )
  const i = Math.max(0, Math.min(trail.length - 1, Math.round(p.lineDistance)))
  const [x, z] = trail[i]
  const prev = trail[i - 1],
    next = trail[i + 1]
  const gate = gateNormal(stop)
  const dx = prev ? x - prev[0] : gate[0],
    dz = prev ? z - prev[1] : gate[1]
  const turnX = next ? next[0] - x - dx : 0,
    turnZ = next ? next[1] - z - dz : 0
  const d = p.lineDistance - i
  const turn = Math.min(1, Math.max(0, (d + radius) / (2 * radius)))
  const bend = d >= radius ? d : radius * turn * turn
  p.line ??= [0, 0]
  p.line[0] = x + d * dx + bend * turnX
  p.line[1] = z + d * dz + bend * turnZ
  p.dir = Math.atan2(-dx - turn * turnX, -dz - turn * turnZ)
}

export function advanceInLine(p, trail, stop, ahead, boarding, dt) {
  const last = trail.length - 1 + approach
  const waiting = place(stop.lineCount)
  const d = p.lineDistance
  // Simultaneous arrivals wait for the previous guest to clear the tail.
  // Never backpedal to recover spacing while both people are walking.
  const goal = boarding
    ? boardingPoint
    : Math.min(last, Math.max(waiting, ahead ? Math.min(d, ahead.lineDistance + spacing) : waiting))
  const next = d + Math.max(-pace * dt, Math.min(pace * dt, goal - d))
  p.lineMoving = Math.abs(next - d) > 1e-8
  if (p.lineDistance !== next || !p.line) {
    p.lineDistance = next
    poseInLine(p, trail, stop)
  }
  return boarding && next <= boardingPoint
}

export function leaveLine(p) {
  p.queuing = false
  p.line = undefined
  p.lineDistance = undefined
  p.lineMoving = undefined
  p.position = undefined
}
