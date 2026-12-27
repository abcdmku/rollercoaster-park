import { count, headOffset, markers, pitch } from './blocks.js'
import { familyOf } from './families.js'

// Distances are in park squares, and slopes are the vertical part of the unit
// tangent. One step on the track editor's slope control loses exactly 1.0, so
// a single-step hop is a dip and anything from a double step up is a drop.
const minHeight = 1.5
const minSteep = 0.45
const tipping = 0.15
// Hands start up this far before the crest and are straight this far past it.
// They come down over the same distances around the foot of the drop.
const reach = 0.6
// Riders hold on while something is gripping or pushing the train.
const gripped = new Set(['station', 'brake', 'block', 'boost'])
const smooth = (x) => x * x * (3 - 2 * x)

const surveys = new WeakMap()

function measure({ b, frames, length, profile }) {
  const drops = []
  if (familyOf(b) === 'railway') return { drops }
  const n = frames.length - 1
  const step = length / n
  const at = (i) => frames[((i % n) + n) % n]
  const falls = (i) => at(i).t.y < -tipping
  // Trains stop with the head car on one of these lines, often right at the
  // crest of the next drop. A fixed layout uses its signals only when it runs
  // more than one train.
  const lines = b.blueprint || count(b) > 1 ? markers(b) : []
  const stops = lines.map((m) => (m.u + headOffset(b) / length) % 1)
  const held = new Set(stops.map((u) => Math.ceil(u * n) % n))
  const holding = (i) => gripped.has(at(i).id) || held.has(((i % n) + n) % n)
  const levels = new Float32Array(n + 1)
  // Start on level or rising track, so a drop across the end of the circuit
  // is measured in one piece.
  let first = 0
  while (first < n && falls(first)) first++
  if (first === n) return { drops }
  for (let i = first + 1; i < first + n; i++) {
    if (!falls(i)) continue
    const crest = i
    let steepest = i,
      seconds = 0
    for (; falls(i); i++) {
      if (at(i).t.y < at(steepest).t.y) steepest = i
      seconds += step / profile.speeds[i % n]
    }
    const height = at(crest).p.y - at(i).p.y
    if (height < minHeight || at(steepest).t.y > -minSteep) continue
    let up = crest,
      down = i
    while ((crest - up) * step < reach && !holding(up)) up--
    while ((down - i) * step < reach && !holding(down)) down++
    const raised = Math.min(steepest, crest + Math.ceil(reach / step))
    const lowering = Math.max(steepest, i - Math.ceil(reach / step))
    for (let j = up; j <= down; j++) {
      const level =
        j < raised ? smooth((j - up) / (raised - up)) : j > lowering ? smooth((down - j) / (down - lowering)) : 1
      levels[j % n] = Math.max(levels[j % n], level)
    }
    drops.push({ crest: (crest % n) / n, end: (i % n) / n, height, seconds })
  }
  levels[n] = levels[0]
  return { drops, stops, levels: drops.length ? levels : undefined }
}

function survey(runner) {
  let found = surveys.get(runner.frames)
  if (!found) surveys.set(runner.frames, (found = measure(runner)))
  return found
}

// Every drop on the circuit worth screaming at. `crest` and `end` are track
// positions from 0 to 1 and `seconds` is the time to fall at normal pace. A
// loop counts from its top: riders are pressed into their seats on the way up.
export const trackDrops = (runner) => survey(runner).drops

// Where one car of a train is on the circuit, from 0 to 1.
export const carPosition = (runner, car) =>
  (runner.u - (car * pitch(runner.b)) / runner.length + 1) % 1

// How far the riders in one car have raised their hands, from 0 (holding the
// bar) to 1 (arms straight up). `runner` is an entry of view.trains and `car`
// is an index into runner.train. Audio and poses both read the drop from here.
export function carThrill(runner, car = 0) {
  const { levels, stops } = survey(runner)
  if (!levels) return 0
  const n = levels.length - 1
  const u = carPosition(runner, car)
  const i = Math.min(n - 1, Math.floor(u * n))
  let level = levels[i] + (levels[i + 1] - levels[i]) * (u * n - i)
  if (!level) return 0
  // The whole train slows once its head car nears a stop line, and can wait
  // there with the back cars still on the drop. They hold on until they pass.
  const behind = car * pitch(runner.b)
  for (const stop of stops) {
    // Rounding can leave a train that is standing on the line just past it.
    const ahead = ((stop - u + 1 + 1e-9) % 1) * runner.length
    if (ahead < behind + reach)
      level = Math.min(level, smooth(Math.max(0, (ahead - behind) / reach)))
  }
  return level
}
