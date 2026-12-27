import { familyOf } from './families.js'

// The first vehicle retains the original ride fields for park compatibility.
// Extra vehicles carry only motion state. A passenger's train index is stable
// until the ride closes, even when a second train arrives at the same station.
export const vehicles = (b) => [b, ...(b.extraTrains || [])]
export const count = (b) => b.trainCount ?? 1
export const carCount = (b) =>
  familyOf(b) === 'flume' ? 1 : (b.cars ?? (b.type === 'rocket' ? 7 : familyOf(b) === 'railway' ? 4 : 5))
export const pitch = (b) => (familyOf(b) === 'railway' ? 1.035 : 0.644)
export const span = (b) =>
  (carCount(b) - 1) * pitch(b) + (familyOf(b) === 'custom' || familyOf(b) === 'timber' ? 0.78 : 1.1)
export const headOffset = (b) =>
  b.blueprint && (b.blueprint.depth || b.stops?.length || b.blocks?.length > 1)
    ? b.blueprint.size - 0.55
    : 0
const origin = [{ station: 0, u: 0 }]
const builtin = {
  rocket: [...origin, { u: 0.22, brake: 1 }, { u: 0.48, brake: 2 }, { u: 0.89, brake: 3 }],
  junior: [...origin, { u: 0.27, brake: 1 }, { u: 0.64, brake: 2 }],
}
export const markers = (b) => b.blocks || builtin[b.type] || origin
export const routeLength = (b) => b.metrics?.length || (b.type === 'rocket' ? 53.34 : 22.96)
export function gap(lines, i) {
  return (lines[i + 1]?.u ?? 1) - lines[i].u
}
export function trainLimit(b) {
  const lines = markers(b)
  if (lines.some((_, i) => gap(lines, i) * routeLength(b) < span(b) + 0.05)) return 1
  return Math.max(1, Math.min(6, lines.length - 1))
}
export const nextLine = (lines, u) => lines.findIndex((m) => m.u > u)
export function berth(b, index, testing = false) {
  const lines = markers(b),
    at = Math.floor((index * lines.length) / count(b)),
    line = lines[at]
  const station = lines.slice(0, at + 1).findLast((m) => m.station !== undefined)
  return {
    progress: line.u,
    dock: station.station,
    running: testing || line.brake !== undefined,
    held: false,
    loading: 0,
    turn: 0,
    travel: 0,
  }
}
// At a signal the train still occupies the section behind it. Keep it
// reserved after departure until the last car has passed the stop line.
export function clearAhead(b, index, except = null) {
  const lines = markers(b),
    start = lines[index].u,
    space = gap(lines, index) + span(b) / routeLength(b)
  return vehicles(b).every((t) => {
    if (t === except) return true
    const distance = ((t.progress || 0) - start + 1) % 1
    return distance < 1e-9 || distance >= space
  })
}
export function validSeparation(b) {
  if (count(b) === 1) return true
  const lines = markers(b),
    fleet = vehicles(b),
    seen = new Set()
  for (const t of fleet) {
    const block = lines.findIndex((m) => m.u >= t.progress)
    const index = block < 0 ? 0 : block
    if (seen.has(index)) return false
    seen.add(index)
    for (const other of fleet)
      if (other !== t && ((other.progress - t.progress + 1) % 1) * routeLength(b) < span(b) - 1e-6)
        return false
  }
  return true
}
export const stationHeight = (b, i) => (i ? b.stops[i - 1].h : -(b.blueprint?.depth || 0))
