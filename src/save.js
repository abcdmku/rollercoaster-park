import {
  goods,
  jobs,
  scenarios,
  isPath,
  inPark,
  cells,
  height,
  ground,
  connect,
  key,
  LIMIT,
  restorePerson,
} from './park.js'
import { design, report, validateDesign, belowMap, stationIssue } from './track.js'
import { trainLimit, count, vehicles, validSeparation, stationHeight } from './blocks.js'
import { legacyGateChoices } from './build.js'
import { newLab, projects, campaigns, objectives } from './management.js'
import { trackPlan } from './coaster.js'
import { parkName } from './identity.js'
import { musicChoices } from './rideAudio.js'

// These lists are all literals in the validator. Split each once rather than
// allocating a new array for every building and visitor in every snapshot.
const fieldLists = new Map()
function fieldNames(keys) {
  if (!fieldLists.has(keys)) fieldLists.set(keys, keys.split(' '))
  return fieldLists.get(keys)
}

// Reject invalid files before replacing the active simulation or passing data to the renderer.
export function decodePark(raw, previous) {
  const fail = () => {
    throw Error('Invalid park file')
  }
  const valid = (condition) => {
    if (!condition) fail()
  }
  const num = (n) => Number.isFinite(n) && Math.abs(n) < 1e12
  const id = (n) => Number.isSafeInteger(n) && n > 0
  const text = (n) => typeof n === 'string' && n.length <= 240
  const validTile = (x, z) => Number.isInteger(x) && Number.isInteger(z) && inPark(x, z)
  const coords = (c) => Array.isArray(c) && c.length === 2 && validTile(c[0], c[1])
  const tile = (k) => {
    const comma = k.indexOf(',')
    const x = Number(k.slice(0, comma)),
      z = Number(k.slice(comma + 1))
    return validTile(x, z) && key(x, z) === k
  }
  const fields = (obj, keys) => {
    for (const k of fieldNames(keys)) if (!num(obj[k])) return false
    return true
  }
  const optNum = (obj, keys) => {
    for (const k of fieldNames(keys)) if (obj[k] !== undefined && !num(obj[k])) return false
    return true
  }
  valid(typeof raw === 'string' && raw.length < 8000000)
  const s = JSON.parse(raw)
  if (s?.name) s.name = parkName(s)
  valid(
    s?.version === 1 &&
      text(s.mode) &&
      (Object.hasOwn(scenarios, s.mode) || s.mode === 'challenge') &&
      text(s.name),
  )
  if (s.mode === 'challenge' || s.mode === 'pier' || s.challenge) {
    const c = s.challenge
    valid(
      c &&
        text(c.goal) &&
        Object.hasOwn(objectives, c.goal) &&
        fields(c, 'target days') &&
        c.days >= 1 &&
        c.days <= 720 &&
        c.target > 0,
    )
  }
  s.lab ??= newLab(false)
  const l = s.lab
  const known = (id) => text(id) && Object.hasOwn(projects, id)
  valid(Array.isArray(l.done) && l.done.every(known) && new Set(l.done).size === l.done.length)
  valid(
    [0, 1, 2, 3].includes(l.budget) &&
      (l.target === '' || (known(l.target) && !l.done.includes(l.target))),
  )
  valid(
    l.progress &&
      typeof l.progress === 'object' &&
      Object.entries(l.progress).every(([k, p]) => known(k) && num(p) && p >= 0),
  )
  if (s.campaign)
    valid(
      text(s.campaign.kind) &&
        Object.hasOwn(campaigns, s.campaign.kind) &&
        fields(s.campaign, 'target end arrivals redeemed cost'),
    )
  const validateOperations = (b, ride) => {
    if (b.music != null) valid(ride && musicChoices.some(([key]) => key === b.music))
    valid(
      optNum(
        b,
        'distance elapsed velocity runSeconds turn lastWait maxWait maxSpeed testTime loading supplies dispatches lastInspection',
      ),
    )
    valid(b.carColor === undefined || (text(b.carColor) && /^#[0-9a-f]{6}$/i.test(b.carColor)))
    valid([undefined, 0, 1, 2].includes(b.pace) && [undefined, 1, 2, 3, 4].includes(b.laps))
    valid([undefined, 0, 3, 7, 14].includes(b.inspect) && [undefined, 0, 0.5, 1].includes(b.minLoad))
    valid(
      b.trainCount === undefined ||
        (Number.isInteger(b.trainCount) && b.trainCount >= 1 && b.trainCount <= 6),
    )
    valid(b.cars === undefined || (Number.isInteger(b.cars) && b.cars >= 2 && b.cars <= 8))
  }
  valid(
    fields(
      s,
      'time next fee rating cash debt ads guests sales arrivals expenses today yesterday spawn goal',
    ),
  )
  valid(typeof s.open === 'boolean' && id(s.next) && s.time >= 0 && s.time < 1e9)
  valid(fields(s.revenue, 'gates rides shops'))
  valid(
    Array.isArray(s.people) &&
      s.people.length < 760 &&
      Array.isArray(s.objects) &&
      s.objects.length <= 4225,
  )
  // A room revision is only a hint. Match each path and elevation while
  // validating it, without serializing both maps again on every correction.
  valid(s.paths?.['0,20'] && s.paths['0,20'] !== 'queue')
  const paths = Object.keys(s.paths),
    land = Object.keys(s.land),
    decks = Object.keys(s.decks || {})
  const prior = previous?.s
  let sameGraph =
    previous?.net &&
    paths.length === Object.keys(prior.paths).length &&
    land.length === Object.keys(prior.land).length &&
    decks.length === Object.keys(prior.decks || {}).length
  for (const k of paths) {
    const t = s.paths[k]
    valid(tile(k) && text(t) && isPath(t))
    if (sameGraph && t !== prior.paths[k]) sameGraph = false
  }
  for (const k of land) {
    const l = s.land[k]
    valid(
      tile(k) &&
        Number.isInteger(l.h) &&
        l.h >= -2 &&
        l.h <= 5 &&
        ['sand', 'grass', 'water'].includes(l.kind),
    )
    if (sameGraph && (l.h !== prior.land[k]?.h || l.kind !== prior.land[k].kind)) sameGraph = false
  }
  for (const k of decks) {
    const d = s.decks[k]
    valid(
      s.paths[k] &&
        Number.isInteger(d.low) &&
        d.low >= -18 &&
        d.low + d.rise >= -18 &&
        d.low + d.rise <= 10 &&
        d.low <= 10 &&
        [-1, 0, 1].includes(d.rise) &&
        [0, 1, 2, 3].includes(d.dir),
    )
    if (
      sameGraph &&
      (d.low !== prior.decks[k]?.low || d.rise !== prior.decks[k].rise || d.dir !== prior.decks[k].dir)
    )
      sameGraph = false
  }
  valid(Array.isArray(s.litter) && s.litter.length <= 760 && s.litter.every(coords))
  valid(
    Array.isArray(s.history) &&
      s.history.length <= 30 &&
      s.history.every((r) => fields(r, 'day cash attendance profit')),
  )
  valid(
    Array.isArray(s.log) && s.log.length <= 40 && s.log.every((e) => text(e.message) && text(e.when)),
  )
  let ids = new Set(),
    occupied = new Set(),
    underground = new Set(),
    portKeys = new Map()
  for (let o of [...s.objects, ...s.people]) {
    valid(id(o.id) && o.id < s.next && !ids.has(o.id) && text(o.name) && validTile(o.x, o.z))
    ids.add(o.id)
  }
  for (let b of s.objects) {
    valid(
      text(b.type) &&
        Object.hasOwn(goods, b.type) &&
        ['rides', 'shops', 'park', 'scenery'].includes(goods[b.type].group),
    )
    valid(
      fields(b, 'rot price spent rides income condition') &&
        optNum(b, 'progress elapsed') &&
        typeof b.open === 'boolean',
    )
    valid(b.color === undefined || (text(b.color) && /^#[0-9a-f]{6}$/i.test(b.color)))
    valid(
      [0, 1, 2, 3].includes(b.rot) && (b.progress === undefined || (b.progress >= 0 && b.progress < 1)),
    )
    if (b.ports != null) valid(goods[b.type].thrill && typeof b.ports === 'object')
    validateOperations(b, goods[b.type].thrill)
    valid(b.testing === undefined || typeof b.testing === 'boolean')
    if (b.blueprint) {
      valid(b.type === 'custom' && b.rot === 0 && b.blueprint.x === b.x && b.blueprint.z === b.z)
      let t = design(b.blueprint)
      valid(
        t.closed &&
          t.stops.length <= 5 &&
          !stationIssue(s, b.blueprint, t) &&
          t.samples.every((p) => p[1] >= -8 && p[1] <= 12.1),
      )
      b.blocks = t.blocks
      b.foot = t.foot
      b.points = t.points
      b.clearance = t.clearance
      b.metrics = report(t)
      b.buried = belowMap(s, t)
      valid((b.stops?.length || 0) === t.stops.length)
      b.stops = t.stops.map((stop, i) => ({ ...stop, ports: b.stops[i].ports }))
      valid(
        b.dock === undefined || (Number.isInteger(b.dock) && b.dock >= 0 && b.dock <= t.stops.length),
      )
      if (b.stops.length) {
        valid(!!b.ports)
        b.laps = 1
      }
    } else if (b.type === 'custom') {
      valid(b.rot === 0 && Array.isArray(b.points) && b.points.length >= 4 && b.points.length <= 64)
      valid(
        b.points.every(([x, y, z]) => coords([b.x + x, b.z + z]) && num(y) && y >= 0.75 && y <= 7.75),
      )
      valid(b.points[0][0] === 0 && b.points[0][2] === 0)
      b.foot = trackPlan(b.points.map(([x, y, z]) => [b.x + x, y, b.z + z])).options.foot
    } else delete b.points
    if (!b.blueprint) {
      delete b.blocks
      delete b.stops
      delete b.buried
    }
    valid(count(b) <= trainLimit(b))
    valid(
      (b.extraTrains === undefined || Array.isArray(b.extraTrains)) &&
        (b.extraTrains?.length || 0) === count(b) - 1,
    )
    if (count(b) > 1) {
      for (const t of vehicles(b)) {
        valid(
          fields(t, 'progress loading turn dock travel') &&
            optNum(t, 'velocity') &&
            Number.isInteger(t.dock) &&
            t.dock >= 0 &&
            t.dock <= (b.stops?.length || 0),
        )
        valid(
          t.progress >= 0 &&
            t.progress < 1 &&
            t.loading >= 0 &&
            t.travel >= 0 &&
            typeof t.running === 'boolean',
        )
      }
      valid(validSeparation(b))
    }
    if (b.ports)
      for (const [i, st] of [b, ...(b.stops || [])].entries()) {
        valid(st.ports && typeof st.ports === 'object' && !Array.isArray(st.ports))
        if (st.ports.in === null && st.ports.out === null) continue
        // Older prebuilt coasters allowed gates on any outside edge. Load
        // those parks, then let connect mark misplaced gates for repair.
        const slots = legacyGateChoices(b, i)
        const h = stationHeight(b, i)
        for (const c of [st.ports.in, st.ports.out]) {
          if (c === null) continue
          valid(
            Array.isArray(c) &&
              c.length === 3 &&
              slots.some(([x, z, dir]) => c[0] === x && c[1] === z && c[2] === dir),
          )
          const k = key(...c),
            deck = s.decks?.[k]
          valid(s.paths[k] && !portKeys.has(k))
          if (h < 0) {
            const platform = b.blueprint.base + h
            if (deck) valid(!deck.rise && Math.abs(deck.low * 0.38 - platform) <= 0.2)
            else valid(ground(s, ...c).kind !== 'water' && height(s, ...c) >= platform + 2.2)
          } else valid(!deck && height(s, ...c) === height(s, b.x, b.z))
          portKeys.set(k, h < 0)
        }
      }
    if (!b.blueprint) {
      delete b.clearance
      delete b.metrics
    }
    for (let c of cells(b)) {
      const set = b.buried?.[key(...c)] !== undefined ? underground : occupied
      valid(coords(c) && !set.has(key(...c)))
      set.add(key(...c))
    }
  }
  // A gate can precede the obstructing building or tunnel in the save.
  for (const [k, shaft] of portKeys) valid(!occupied.has(k) && !(shaft && underground.has(k)))
  const rides = new Map(s.objects.map((b) => [b.id, b]))
  const linePoint = (at) =>
    Array.isArray(at) && at.length === 2 && at.every((n) => num(n) && Math.abs(n) < LIMIT + 1)
  const validateLine = (p) => {
    if (p.line !== undefined) valid(linePoint(p.line))
    if (p.approach !== undefined) valid(!p.pass && p.target && linePoint(p.approach))
    valid(p.lineMoving === undefined || typeof p.lineMoving === 'boolean')
    valid(p.lineDistance === undefined || (num(p.lineDistance) && Math.abs(p.lineDistance) <= 50))
  }
  if (s.passes !== undefined) {
    valid(Array.isArray(s.passes) && s.passes.length <= 8)
    const owners = new Set()
    for (const p of s.passes) {
      valid(text(p.pass) && /^[a-zA-Z0-9-]{1,50}$/.test(p.pass) && !owners.has(p.pass))
      owners.add(p.pass)
      valid(id(p.id) && p.id < s.next && !ids.has(p.id) && coords([p.x, p.z]))
      ids.add(p.id)
      valid(
        fields(p, 'wallet spent visits hunger thirst happy nausea thrill quote dir seed board target') &&
          optNum(p, 'joined wait position') &&
          p.wallet >= 0 &&
          p.wallet <= 60 &&
          p.quote >= 0,
      )
      valid(Number.isInteger(p.board) && p.board >= 0 && p.board <= 5 && !(p.seated && p.queuing))
      valid(!p.queuing || num(p.joined))
      valid(p.party === undefined || (id(p.party) && (p.queuing || p.seated)))
      const b = rides.get(p.target)
      if (b) {
        valid(
          p.queuing || p.seated ? !!goods[b.type].thrill : ['burger', 'ice', 'drink'].includes(b.type),
        )
        if (p.seated) valid(Number.isInteger(p.train) && p.train >= 0 && p.train < count(b))
      }
      p.route = []
      p.u = 0
      delete p.voucher
      validateLine(p)
    }
  }
  for (const [i, p] of s.people.entries()) {
    valid(p.pass === undefined && p.party === undefined)
    valid(p.departing === undefined || typeof p.departing === 'boolean')
    validateLine(p)
    if (!p.seated || !rides.has(p.target)) delete p.train
    if (p.train !== undefined)
      valid(Number.isInteger(p.train) && p.train >= 0 && p.train < count(rides.get(p.target) || {}))
    valid(p.job === '' || (text(p.job) && Object.hasOwn(jobs, p.job)))
    valid(
      fields(p, 'u dir age seed visits spent happy thirst hunger energy thrill') &&
        optNum(p, 'wait target last service'),
    )
    valid(Number.isInteger(p.seed) && p.seed >= 0 && Array.isArray(p.route) && p.route.every(coords))
    p.wallet ??= Math.max(0, 65 - p.spent)
    p.nausea ??= 0
    if (p.board !== undefined) valid(Number.isInteger(p.board) && p.board >= 0 && p.board <= 5)
    if (p.queuing) p.joined ??= s.time
    valid(optNum(p, 'joined wallet nausea tasks voucher campaignEnd'))
    if (p.patrol) valid(coords([p.patrol.x, p.patrol.z]) && [3, 6, 10].includes(p.patrol.radius))
    valid(p.thought === undefined || text(p.thought))
    valid(p.type === undefined)
    s.people[i] = restorePerson(p)
  }
  const net = connect(s, sameGraph ? previous.net : undefined)
  if (s.draft) {
    const previous = s.draft.previous
    if (previous) {
      validateOperations(previous, true)
      if (previous.otherPorts)
        valid(
          Array.isArray(previous.otherPorts) &&
            previous.otherPorts.length <= 5 &&
            previous.otherPorts.every(
              (g) =>
                g &&
                [g.in, g.out].every(
                  (c) => c === null || (Array.isArray(c) && c.length === 3 && coords(c.slice(0, 2))),
                ),
            ),
        )
      valid(id(previous.id) && previous.id < s.next && !ids.has(previous.id))
      valid(text(previous.name) && text(previous.color) && /^#[0-9a-f]{6}$/i.test(previous.color))
      valid(fields(previous, 'price rides income condition') && previous.ports)
      for (let c of [previous.ports.in, previous.ports.out])
        valid(c === null || (Array.isArray(c) && c.length === 3 && coords(c.slice(0, 2))))
    }
    valid(!validateDesign(s, net, s.draft))
    s.draft.reserved = design(s.draft).clearance
  }
  return { s, net }
}
