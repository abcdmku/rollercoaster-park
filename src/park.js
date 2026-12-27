import { connectStations } from './access.js'
import { gateChoices } from './build.js'
import { pier, valley, junction } from './scenarios.js'
import { gameName } from './identity.js'
import { stationHeight } from './blocks.js'
import {
  compileLines,
  compileOperations,
  joinQueue,
  moveRides,
  platform,
  queueApproach,
  queueEntry,
  ratings,
  unload,
} from './operations.js'
import {
  newLab,
  checkGoal,
  benefit,
  available,
  drawRate,
  dailyManagement,
  welcomeGuest,
  priceFor,
  stockCost,
  patrolCovers,
  serviceDue,
} from './management.js'
export const PI = Math.PI,
  TAU = 2 * PI,
  LIMIT = 32,
  DAY = 24
export const key = (x, z) => x + ',' + z
export const clamp = (n, a, b) => Math.max(a, Math.min(n, b))
export const near = (x, z) => [
  [x - 1, z],
  [x, z - 1],
  [x + 1, z],
  [x, z + 1],
]
export const money = (n) => (n < 0 ? '-' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('en-US')
export function rng(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
export const goods = {}
function category(group, rows) {
  for (const [id, name, cost, w = 1, d = w, price = 0, time = 0, seats = 0, thrill = 0, color] of rows)
    goods[id] = { group, id, name, cost, w, d, price, time, seats, thrill, color }
}
category('rides', [
  ['custom', 'Steel Coaster', 1200, 1, 1, 7, 18, 20, 8, '#f64329'],
  ['rocket', 'Firebolt', 5400, 15, 11, 8, 21, 26, 9, '#f33221'],
  ['junior', 'Forest Flyer', 2800, 9, 7, 5, 14, 16, 6, '#13a8b1'],
  ['wheel', 'Sky Wheel', 1950, 9, 5, 4, 19, 32, 2, '#167df5'],
  ['carousel', 'Carousel', 990, 7, 7, 3, 12, 18, 2, '#ed3343'],
  ['drop', 'Cloud Hopper', 1600, 3, 3, 5, 13, 12, 9, '#9932db'],
  ['swing', 'Chair Swings', 1450, 7, 7, 4, 14, 18, 5, '#0789a3'],
  ['tea', 'Teacups', 820, 5, 5, 3, 10, 12, 4, '#d34eab'],
  ['ship', 'Pirate Ship', 1300, 7, 5, 4, 12, 14, 7, '#9e3525'],
  ['planes', 'Cloud Racers', 1280, 7, 7, 4, 14, 16, 3, '#de352a'],
  ['orbit', 'Star Pendulum', 2630, 11, 7, 6, 16, 16, 9, '#3666dd'],
  ['lookout', 'Vista Tower', 2300, 5, 5, 5, 22, 24, 2, '#16ac96'],
])
category('shops', [
  ['burger', 'Burger Shack', 260, 3, 3, 5, 2, 6],
  ['ice', 'Ice Cream', 190, 3, 3, 3, 2, 5],
  ['drink', 'Lemonade', 160, 3, 3, 2, 1, 6],
  ['balloons', 'Balloon Cart', 135, 1, 1, 3, 1, 4],
  ['toilet', 'Restrooms', 210, 3, 3, 0, 4, 8],
  ['gift', 'Gift Shop', 320, 3, 3, 6, 3, 6],
])
category('paths', [
  ['path', 'Sandstone', 10],
  ['brick', 'Red brick', 13],
  ['plank', 'Boardwalk', 15],
  ['queue', 'Queue path', 18],
])
category('scenery', [
  ['pine', 'Pine tree', 18],
  ['oak', 'Oak tree', 23],
  ['pink', 'Cherry blossom', 35],
  ['flowers', 'Flower bed', 10],
  ['hedge', 'Hedge', 12],
  ['lamp', 'Street lamp', 17],
  ['bench', 'Bench', 12],
  ['bin', 'Litter bin', 7],
  ['fountain', 'Fountain', 300, 3],
  ['flag', 'Pennants', 19],
  ['rock', 'Boulders', 8],
  ['umbrella', 'Picnic table', 35],
  ['picket', 'Picket fence', 9],
  ['bunting', 'Festival flags', 26],
  ['arch', 'Garden arch', 44],
  ['lighthouse', 'Lighthouse', 485, 3],
  ['sailboat', 'Sailboat', 145, 3],
  ['hut', 'Beach hut', 115, 1],
])
category('terrain', [
  ['raise', 'Raise land', 30],
  ['lower', 'Lower land', 30],
  ['grass', 'Grass', 6],
  ['sand', 'Sand', 8],
  ['water', 'Water', 25],
])
category('park', [['gate', 'Park entrance', 0, 5, 1]])
export const jobs = { cleaner: ['Custodian', 55], mechanic: ['Mechanic', 85], host: ['Entertainer', 65] }
export const scenarios = {
  pine: [gameName, 'Reach 400 guests with a 4.5 star rating by the end of year 1.'],
  lake: ['Lakewood', 'Start small and earn $20,000 in sales by the end of year 1.'],
  junction: [
    'Signal Bay',
    'Earn $16,000 in 90 days with a three-train railway and an underground station.',
  ],
  valley: ['Copper Valley', 'Grow a two-station railway park to 300 guests in 90 days.'],
  pier: ['Juniper Pier', 'Operate three different custom track systems within 90 days.'],
  free: ['Meadow Park', 'Build on open land with unlimited funds and no deadlines.'],
}
export const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
const parkDay = (s) => Math.floor(s.time / DAY) + (s.mode === 'pine' ? 102 : 60)
export const dateOf = (s) => {
  const d = parkDay(s)
  return {
    day: d,
    label:
      months[Math.floor(d / 30) % 12] + ' ' + ((d % 30) + 1) + ', Year ' + (1 + Math.floor(d / 360)),
  }
}
export const weather = (s) => {
  const d = parkDay(s)
  return {
    sky: d % 13 === 1 || d % 13 === 2 ? 'rain' : d % 6 === 2 ? 'cloud' : 'sun',
    temp: Math.round(73 + 6 * Math.sin(d * 0.5)),
  }
}
export function cells(b) {
  if (b.type === 'custom') return b.foot
  let { w, d } = goods[b.type]
  if (b.rot % 2) [w, d] = [d, w]
  let list = []
  for (let i = -(w - 1) / 2; i < w / 2; i++)
    for (let j = -(d - 1) / 2; j < d / 2; j++) list.push([b.x + i, b.z + j])
  return list
}
export const ground = (s, x, z) => s.land[key(x, z)] || { kind: 'grass', h: 0 }
export const height = (s, x, z) => ground(s, x, z).h * 0.38
export const isPath = (t) => goods[t]?.group === 'paths'
export const inPark = (x, z) => Math.abs(x) <= LIMIT && Math.abs(z) <= LIMIT
export const active = (b) => b.open && b.access && !b.broken && !b.testing
export function pathY(s, x, z) {
  let d = s.decks?.[key(x, z)]
  return d ? (d.low + 0.5 * d.rise) * 0.38 : height(s, x, z)
}
export function pathLink(s, x, z, a, b) {
  function level(x, z, dx, dz) {
    let d = s.decks?.[key(x, z)]
    if (!d) return ground(s, x, z).h
    let dot = [dx, dz, -dx, -dz][d.dir]
    if (!dot && d.rise) return NaN
    return d.low + (dot > 0 ? d.rise : 0)
  }
  return !!s.paths[key(a, b)] && level(x, z, a - x, b - z) === level(a, b, x - a, z - b)
}
export function building(s, type, x, z, rot = 0, opts = {}) {
  let g = goods[type],
    n = s.objects.filter((b) => b.type === type).length
  let b = {
    type,
    x,
    z,
    rot,
    id: s.next++,
    name: (type === 'custom' ? 'Custom Coaster' : g.name) + (n ? ' ' + (n + 1) : ''),
    price: g.price,
    open: !g.thrill || !!(opts.ports?.in && opts.ports.out),
    ...(g.thrill ? { ports: { in: null, out: null } } : {}),
    rides: 0,
    income: 0,
    condition: 100,
    color: g.color,
    spent: g.cost,
    ...opts,
  }
  s.objects.push(b)
  return b
}
const names =
  'Alex Jules Daisy Maya Jo Luka Akira Max Rosa Mateo Lily Sofie Amir Ira Scarlett Finn Luca Grace Oliver Bree Jordan Evan Jade Maria Emma Luis Sasha Nell Rory Sam Robin Nora Ben Hana'.split(
    ' ',
  )
export function person(s, job, at = [0, 20], random = Math.random) {
  let r = random,
    seed = Math.floor(r() * 100000)
  const p = restorePerson({
    id: s.next++,
    job,
    seed,
    name: names[seed % names.length] + ' ' + String.fromCharCode(65 + (seed % 26)) + '.',
    x: at[0],
    z: at[1],
    u: 0,
    dir: 0,
    route: [],
    happy: 70 + r() * 28,
    hunger: r() * 45,
    thirst: r() * 55,
    energy: 70 + r() * 30,
    thrill: 1 + Math.floor(9 * r()),
    visits: 0,
    spent: 0,
    age: 0,
    wallet: 45 + (seed % 56),
    nausea: 0,
    balloon: r() < 0.063 && !job,
  })
  s.people.push(p)
  return p
}
// Keep frequently used movement and queue fields in the same slots for new
// and loaded guests. Inactive fields remain absent from JSON park saves.
export function restorePerson(p) {
  return {
    target: undefined,
    board: undefined,
    approach: undefined,
    thought: undefined,
    queuing: undefined,
    joined: undefined,
    position: undefined,
    line: undefined,
    lineDistance: undefined,
    lineMoving: undefined,
    wait: undefined,
    last: undefined,
    served: undefined,
    departing: undefined,
    seated: undefined,
    train: undefined,
    seatIndex: undefined,
    resting: undefined,
    leaving: undefined,
    gone: undefined,
    souvenir: undefined,
    ...p,
  }
}
export function newPark(mode = 'pine') {
  if (mode === 'pier') return pier()
  if (mode === 'junction') return junction()
  if (mode === 'valley') return valley()
  let s = {
    version: 1,
    mode,
    name: scenarios[mode][0],
    time: 0,
    next: 1,
    open: true,
    fee: 2,
    rating: 4.6,
    cash: mode === 'lake' ? 8200 : 24860,
    debt: 0,
    ads: 0,
    guests: 0,
    objects: [],
    land: {},
    paths: {},
    people: [],
    litter: [],
    history: [],
    log: [],
    sales: 0,
    arrivals: 0,
    expenses: 0,
    revenue: { gates: 0, rides: 0, shops: 0 },
    today: 0,
    yesterday: 0,
    spawn: 0,
    goal: 0,
    lab: newLab(false),
  }
  let rand = rng(35)
  for (let x = -LIMIT; x <= LIMIT; x++)
    for (let z = -LIMIT; z <= LIMIT; z++) {
      let lake =
        Math.hypot((x + 7) / 8, (z - 18) / 5.6) < 1 + 0.06 * Math.cos(x * 1.6) + 0.08 * Math.sin(z)
      let river = Math.abs(x - 15 - 2.4 * Math.sin(z * 0.37)) < 3.3 + 0.6 * Math.cos(z * 1.2) && z < -6
      if (mode !== 'free' && (lake || river || (x > 13 && z < -4 && Math.hypot(x - 16, z + 8) < 5)))
        s.land[key(x, z)] = { kind: 'water', h: 0 }
    }
  function road(x1, z1, x2, z2, t = 'path') {
    for (let x = x1; x <= x2; x++)
      for (let z = z1; z <= z2; z++) s.paths[key(x, z)] = ground(s, x, z).kind === 'water' ? 'plank' : t
  }
  function add(...args) {
    return building(s, ...args)
  }
  road(0, mode === 'pine' ? -21 : 11, 1, 32)
  add('gate', 0, 20)
  if (mode === 'pine') {
    road(-21, 10, 20, 11)
    road(-20, -4, -19, 11)
    road(-20, -4, 11, -3)
    road(10, -18, 11, -4)
    road(-12, -17, 10, -16)
    road(-12, -16, -12, -5)
    road(0, 0, 21, 1)
    road(7, 1, 7, 10)
    road(15, 1, 15, 10)
    road(20, -15, 21, 10)
    road(11, -13, 20, -13)
    road(-1, 2, 5, 6)
    road(2, 7, 3, 10)
    road(-1, 7, -1, 10)
    road(-7, 11, -7, 25)
    road(-7, 25, 1, 25)
    // Keep the end of each queue on the public side of the gates.
    road(-18, 3, -17, 3, 'queue')
    road(-17, 3, -17, 9, 'queue')
    road(-16, 9, -15, 9, 'queue')
    road(-13, 9, -13, 9)
    road(3, -3, 4, -3, 'queue')
    road(7, -2, 8, -1)
    road(13, 8, 13, 9, 'queue')
    road(11, 8, 11, 9)
    road(-8, -7, -8, -5, 'queue')
    road(-5, -7, -5, -5)
    road(-20, -10, -19, -10)
    road(-18, -10, -16, -10, 'queue')
    road(-14, -10, -13, -10)
    road(-13, -8, -13, -8)
    road(-20, -9, -20, -4)
    road(3, -12, 3, -11, 'queue')
    road(6, -12, 6, -11)
    road(2, -10, 10, -10)
    road(16, 7, 16, 9, 'queue')
    function ride(id, x, z, entry, exit) {
      add(id, x, z, 0, {
        ports: { in: entry, out: exit },
        running: true,
        progress: id === 'rocket' ? 0.307 : rand() * 0.55,
      })
    }
    ride('rocket', -9, 3, [-15, 9, 1], [-13, 9, 1])
    ride('wheel', 6, -6, [4, -3, 1], [8, -3, 1])
    ride('carousel', 11, 4, [13, 8, 1], [11, 8, 1])
    ride('swing', -6, -11, [-8, -7, 1], [-5, -7, 1])
    ride('drop', -15, -8, [-16, -10, 3], [-13, -8, 0])
    ride('ship', 5, -15, [3, -12, 1], [6, -12, 1])
    ride('tea', 17, 4, [16, 7, 1], [20, 4, 0])
    add('fountain', 2, 4)
    add('burger', -4, 13)
    add('ice', 5, 9)
    add('drink', 5, -1)
    add('gift', -2, -6)
    add('toilet', -10, -6)
    add('balloons', -1, 1)
    add('balloons', 12, -3)
    add('balloons', -10, 9)
    add('ice', -14, 13)
    add('burger', 14, -1)
    add('drink', -14, -12)
    add('toilet', 18, 9)
    // The promenade widens around the fountain and the ride entrances.
    for (let b of s.objects) if (b.type !== 'gate') for (let c of cells(b)) delete s.paths[key(...c)]
  } else if (mode === 'lake') {
    road(-2, 10, 6, 11)
    road(-3, 10, -3, 11, 'queue')
    road(-3, 12, -1, 12)
    add('tea', -2, 7, 0, { ports: { in: [-3, 10, 1], out: [-1, 10, 1] } })
    add('drink', 3, 8)
    add('oak', -4, 11)
  }
  for (let b of s.objects) for (let cell of cells(b)) delete s.land[key(...cell)]
  let occ = new Set(s.objects.flatMap((b) => cells(b).map((c) => key(...c))))
  function scatter(t, x, z, r = 0) {
    let k = key(x, z)
    if (occ.has(k) || s.paths[k] || ground(s, x, z).kind === 'water') return
    occ.add(k)
    add(t, x, z, r)
  }
  if (mode === 'pine') {
    for (let [x, z] of [
      [-1, 0],
      [6, 3],
      [6, 6],
      [3, 2],
      [-2, 5],
      [4, 6],
      [8, 0],
      [2, -2],
      [9, -2],
      [-3, 9],
      [-12, 9],
      [-6, 12],
      [2, 12],
      [14, 9],
      [16, 6],
      [9, 8],
      [2, 17],
      [-1, 17],
    ])
      scatter('lamp', x, z)
    for (let [x, z] of [
      [-2, 3],
      [6, 4],
      [6, 5],
      [-8, 12],
      [2, 14],
      [2, 15],
      [3, 7],
      [4, 2],
      [4, 3],
      [4, 4],
      [4, 5],
      [5, 4],
      [5, 5],
      [-2, 8],
      [-2, 9],
      [-2, 7],
      [-3, 12],
      [-2, 12],
      [-1, 12],
      [3, 12],
      [4, 12],
      [5, 12],
      [8, 8],
      [10, 8],
      [11, 8],
      [12, 8],
      [-9, 9],
      [-8, 9],
      [2, -1],
      [2, 0],
      [8, -2],
    ])
      scatter('flowers', x, z)
    for (let x of [4, 5, 6, 7, 8]) scatter('bunting', x, 13)
    for (let z of [5, 6, 7]) scatter('picket', -1, z, 1)
    scatter('arch', 6, 7)
    for (let x of [-8, -7, -3, -2, 4, 5, 6, 7]) for (let z of [14, 16]) scatter('umbrella', x, z)
    for (let [x, z] of [
      [-2, 2],
      [2, 16],
      [4, 7],
      [-7, 9],
      [-4, 9],
      [9, -1],
      [8, 9],
      [6, 12],
      [-1, -2],
      [-9, -5],
      [16, 8],
      [9, 9],
      [12, -2],
    ])
      scatter('bench', x, z, x % 2 === 0 ? 1 : 0)
    for (let [x, z] of [
      [-2, 4],
      [3, 13],
      [8, -1],
      [-1, -1],
      [-7, 12],
      [12, 9],
      [-1, 16],
      [9, -5],
    ])
      scatter('bin', x, z)
    for (let [x, z] of [
      [3, 15],
      [-2, 15],
      [-1, -8],
      [6, 2],
      [-6, 9],
      [12, 8],
      [16, 9],
      [9, -9],
    ])
      scatter('flag', x, z)
  }
  if (mode !== 'free') {
    for (let x = -26; x <= 26; x++)
      for (let z = -25; z < 27; z++) {
        let dist = Math.hypot(x, z)
        let edge = near(x, z).some((c) => s.paths[key(...c)])
        let chance = mode === 'lake' ? 0.045 : edge ? 0.48 : dist > 16 ? 0.51 : 0.39
        if (dist > 22) chance *= 0.5
        if (rand() < chance) {
          let n = rand()
          scatter(
            n < 0.39
              ? 'pine'
              : n < 0.73
                ? 'oak'
                : n < 0.78
                  ? 'pink'
                  : n < 0.86
                    ? 'hedge'
                    : n < 0.92
                      ? 'rock'
                      : 'flowers',
            x,
            z,
          )
        }
      }
  }
  let net = connect(s)
  for (let j of mode === 'pine'
    ? ['cleaner', 'cleaner', 'mechanic', 'host']
    : mode === 'lake'
      ? ['mechanic']
      : [])
    person(s, j, net.walk[Math.floor(rand() * net.walk.length)], rand)
  for (let i = 0; i < (mode === 'pine' ? 236 : mode === 'lake' ? 21 : 0); i++) {
    let p = person(s, '', net.walk[Math.floor(rand() * net.walk.length)], rand)
    p.age = rand() * 105
    p.visits = Math.floor(rand() * 4)
    p.spent = p.visits * 4 + s.fee
    p.wallet -= p.spent
    plan(s, p, net, rand)
    p.u = rand()
  }
  s.guests = s.people.filter((p) => !p.job).length
  return s
}

// Build the public network before assigning shops, seats or destinations.
export function connect(s, previous) {
  const occupied = {},
    below = {},
    ports = {},
    places = [],
    byId = {},
    rides = []
  for (const b of s.objects) {
    byId[b.id] = b
    if (goods[b.type].thrill) rides.push(b)
    for (const c of cells(b)) {
      const k = key(...c)
      if (b.buried?.[k] !== undefined) below[k] = b
      else occupied[k] = b
    }
  }
  const net = { occupied, below, ports, places, byId, rides }
  connectStations(s, net, previous)
  const { links, tileIndex } = net
  const publicPath = (c) => tileIndex[key(...c)] < net.publicCount
  for (const b of s.objects) {
    const g = goods[b.type]
    if (!g.time) continue
    if (!g.thrill) {
      const adj = cells(b)
        .flatMap((c) => near(...c))
        .filter((c) => publicPath(c) && Math.abs(pathY(s, ...c) - height(s, b.x, b.z)) < 0.38)
      adj.sort((a, c) => Math.hypot(a[0] - b.x, a[1] - b.z) - Math.hypot(c[0] - b.x, c[1] - b.z))
      b.access = adj[0] || null
    }
    if (active(b)) places.push(b)
  }
  compileLines(net)
  for (let p of s.people) {
    const b = byId[p.target]
    const station = platform(b, p.board)
    if ((p.target && (!b || !active(b) || !station?.access)) || !links[key(p.x, p.z)]) {
      unload(p, p.seated ? station : null)
      if (!links[key(p.x, p.z)]) {
        // Releasing a line after a path edit should leave its guests near
        // the attraction, even when the old gate no longer has a route.
        let distance = Infinity
        let nearest = [0, 20]
        for (let i = 0; i < net.publicCount; i++) {
          const at = net.tiles[i]
          const d = (at[0] - p.x) ** 2 + (at[1] - p.z) ** 2
          if (d < distance) {
            distance = d
            nearest = at
          }
        }
        ;[p.x, p.z] = nearest
      }
      continue
    }
    // A new gate can break an edge even if both of its tiles still exist.
    let from = [p.x, p.z]
    for (const at of p.route) {
      if (!links[key(...from)]?.some(([x, z]) => x === at[0] && z === at[1])) {
        p.route = []
        p.u = 0
        p.approach = undefined
        break
      }
      from = at
    }
    if (!p.target || p.queuing || p.seated || p.served) continue
    // Old saves targeted the gate. Extending a line can also move the tail
    // while a guest is walking there. Keep the step already in progress.
    const to = queueEntry(net, b, p.board)
    if (key(...to) !== key(...(p.route.at(-1) || [p.x, p.z]))) {
      const next = p.route[0]
      p.route = findRoute(net, next || [p.x, p.z], to) || []
      if (next) p.route.unshift(next)
    }
    if (p.route.length || p.approach) p.approach = queueApproach(net, b, p.board)
  }
  compileOperations(s, net, goods)
  net.seating = s.objects
    .filter((b) => b.type === 'bench' || b.type === 'umbrella')
    .flatMap((b) => near(b.x, b.z).filter(publicPath))
  return net
}
// All station paths are dead ends, so even a shortest route between two
// midway tiles can never cut through a line or cross a gate.
export function findRoute(net, from, to) {
  const start = net.tileIndex[key(...from)],
    end = net.tileIndex[key(...to)]
  if (start === undefined || end === undefined) return null
  if (start === end) return []
  let tree = net.trees.get(end)
  if (!tree) {
    net.edges ??= net.tiles.map((c) => net.links[key(...c)].map((n) => net.tileIndex[key(...n)]))
    tree = new Int16Array(net.tiles.length).fill(-1)
    tree[end] = end
    const queue = [end]
    for (const a of queue) {
      for (const b of net.edges[a]) {
        if (tree[b] !== -1) continue
        tree[b] = a
        queue.push(b)
      }
    }
    if (net.trees.size >= 80) net.trees.delete(net.trees.keys().next().value)
    net.trees.set(end, tree)
  }
  if (tree[start] === -1) return null
  const route = []
  for (let c = start; c !== end; c = tree[c]) route.push(net.tiles[tree[c]])
  return route
}
export function plan(s, p, net, r = Math.random) {
  if (p.pass) {
    if (p.target) unload(p)
    return
  }
  let to
  p.approach = undefined
  p.target = 0
  p.board = 0
  if (p.job) {
    if (p.job === 'cleaner' && s.litter.length) {
      let best = Infinity
      for (let c of s.litter) {
        if (!net.links[key(...c)] || !patrolCovers(p, ...c)) continue
        let d = Math.abs(c[0] - p.x) + Math.abs(c[1] - p.z) + r() * 5
        if (d < best) {
          best = d
          to = c
        }
      }
    }
    if (p.job === 'mechanic') {
      let b = net.rides
        .filter((b) => b.access && patrolCovers(p, ...b.egress) && serviceDue(s, b))
        .sort((a, b) => Number(!!b.broken) - Number(!!a.broken) || a.condition - b.condition)[0]
      if (b) {
        p.service = b.id
        to = b.egress
      }
    }
    if (!to && p.patrol) {
      let options = net.walk.filter((c) => patrolCovers(p, ...c))
      to = options[Math.floor(r() * options.length)]
    }
  } else if (
    !s.open ||
    p.age > 230 + (p.seed % 150) ||
    p.happy < 15 ||
    (p.wallet <= 0 && !p.voucher) ||
    p.leaving
  ) {
    p.leaving = true
    to = [0, 20]
    p.thought = 'Heading home'
  } else if ((p.energy < 28 || p.nausea > 58) && net.seating.length) {
    to = net.seating.reduce((a, b) =>
      Math.hypot(p.x - a[0], p.z - a[1]) < Math.hypot(p.x - b[0], p.z - b[1]) ? a : b,
    )
    p.resting = true
    p.thought = 'I need a place to sit.'
  } else if (net.places.length && r() > 0.12) {
    let best = -Infinity
    for (let b of net.places) {
      const charge = priceFor(b, p)
      if (charge > p.wallet || (b.queueLimit && b.waiting >= b.queueLimit)) continue
      let g = goods[b.type],
        interest = g.thrill
          ? 8 -
            Math.abs(ratings(b, g).intensity - p.thrill) -
            (b.waiting || 0) * 0.22 -
            (p.nausea || 0) * 0.062
          : 2
      if (b.type === 'drink') interest = p.thirst * 0.14
      if (b.type === 'burger' || b.type === 'ice') interest = p.hunger * 0.125
      if (b.type === 'toilet') interest = p.energy < 30 ? 12 : 0
      let score =
        interest +
        (b.id === p.voucher ? 24 : 0) +
        r() * 9 -
        (b.id === p.last ? 10 : 0) -
        Math.max(0, charge - g.price) * 1.8 -
        Math.hypot(p.x - b.x, p.z - b.z) * 0.09
      if (score > best) {
        best = score
        p.target = b.id
        to = queueEntry(net, b, 0)
        p.board = 0
        let bestStop = Infinity
        if (b.stops?.length)
          for (const [index, st] of [b, ...b.stops].entries()) {
            if (st.lineCount >= st.lineLimit) continue
            const entry = queueEntry(net, b, index)
            let d = Math.hypot(p.x - entry[0], p.z - entry[1]) + (st.lineCount || 0) * 0.6
            if (d < bestStop) {
              bestStop = d
              to = entry
              p.board = index
            }
          }
      }
    }
    p.thought =
      p.thirst > 74
        ? 'I could use a drink.'
        : p.hunger > 75
          ? 'Time for a snack!'
          : p.happy > 85
            ? 'I love this park!'
            : 'What should I try next?'
  }
  if (!to) to = net.walk[Math.floor(r() * net.walk.length)]
  p.route = findRoute(net, [p.x, p.z], to) || []
  if (p.route.length && p.target) p.approach = queueApproach(net, net.byId[p.target], p.board)
}
export function pay(s, n, category) {
  if (s.mode !== 'free') s.cash += n
  if (category) {
    s.sales += n
    s.revenue[category] += n
  }
  if (n < 0) s.expenses -= n
  s.today += n
}

// Live receipts belong to the current session, never a saved park or an undo snapshot.
const displays = new WeakMap()
export function watchCash(s, display) {
  displays.set(s, display)
}
export function showCash(s, site, amount, kind, index = 0) {
  if (!amount || s.mode === 'free' || !displays.has(s)) return
  const stop = site.stops?.[index - 1] || site
  const station = site.blueprint || site.type === 'rocket' || site.type === 'junior'
  const [x, z] = (station && stop.ports?.in) || [stop.x, stop.z]
  const surface = height(s, Math.round(x), Math.round(z))
  const level = site.blueprint
    ? site.blueprint.base + stationHeight(site, stop === site ? 0 : index)
    : (site.base ?? surface)
  displays.get(s)({
    x,
    z,
    level,
    surface,
    kind,
    amount,
    id: site.id || 0,
    track: !!(site.blueprint || site.pieces),
  })
}
export function notice(s, message) {
  s.log.unshift({ when: dateOf(s).label, message })
  s.log.length = Math.min(40, s.log.length)
}
export const wages = (s) => s.people.reduce((a, p) => a + (p.job ? jobs[p.job][1] : 0), 0)
export const monthlyUpkeep = (b) => Math.ceil(b.spent * 0.013)
export function upkeep(s, show = false) {
  let total = 0
  for (const b of s.objects) {
    if (!goods[b.type].time || !b.open) continue
    const cost = monthlyUpkeep(b)
    total += cost
    // Keep fractional dollars here. The park rounds the combined daily bill once.
    if (show) showCash(s, b, -cost / 30, 'upkeep')
  }
  return total
}
export function visitors(s, b) {
  let n = 0
  for (const p of s.people) if (p.target === b.id && p.wait > 0) n++
  if (s.passes) for (const p of s.passes) if (p.target === b.id && p.wait > 0) n++
  return n
}
export function admit(s, p, b, g) {
  const charge = priceFor(b, p)
  p.last = b.id
  // Players explicitly accept the price displayed when they join the line.
  const limit = p.pass ? p.quote : (b.blueprint?.family === 'railway' ? 4 : g.price) * 1.7 + 1
  if (charge > limit || charge > p.wallet) {
    p.thought = b.name + ' costs too much.'
    p.happy = Math.max(0, p.happy - 7)
    return false
  }
  if (p.voucher === b.id) {
    if (s.campaign && s.campaign.end === p.campaignEnd) s.campaign.redeemed++
    p.voucher = 0
  }
  p.served = true
  p.seated = !!g.thrill
  p.wait = g.time
  p.visits++
  p.spent += charge
  p.wallet = (p.wallet ?? 70) - charge
  b.rides++
  b.income += charge
  pay(s, charge, g.thrill ? 'rides' : 'shops')
  if (g.thrill) {
    showCash(s, b, charge, 'ticket', p.board)
    const { intensity, nausea } = ratings(b, g)
    p.nausea = clamp((p.nausea || 0) + nausea * 1.8, 0, 100)
    p.thought = intensity > p.thrill + 3 ? 'That was too intense!' : 'I enjoyed ' + b.name + '!'
    if (intensity > p.thrill + 3) p.happy -= 10
  } else {
    const supply = Math.max(0, stockCost(b) - Number(benefit(s, 'kitchen')))
    b.supplies = (b.supplies || 0) + supply
    pay(s, -supply)
    showCash(s, b, charge - supply, 'sale')
  }
  p.happy = clamp(p.happy + 6 - Math.max(0, charge - g.price), 0, 100)
  if (b.type === 'burger' || b.type === 'ice') p.hunger = 0
  if (b.type === 'drink') p.thirst = 0
  if (b.type === 'toilet') p.energy = 100
  if (b.type === 'balloons') p.balloon = true
  if (b.type === 'gift') p.souvenir = true
  if (!g.thrill && Math.random() < 0.045 && s.litter.length < 180) {
    if (!s.objects.some((o) => o.type === 'bin' && Math.hypot(o.x - p.x, o.z - p.z) < 2.5))
      s.litter.push([p.x, p.z])
  }
  return true
}
function arrive(s, p, net) {
  if (p.job) {
    if (p.job === 'cleaner') {
      let index = s.litter.findIndex(([x, z]) => x === p.x && z === p.z)
      if (index >= 0) {
        s.litter.splice(index, 1)
        p.tasks = (p.tasks || 0) + 1
      }
    }
    if (p.job === 'host') {
      for (const guest of s.people)
        if (!guest.job && Math.hypot(p.x - guest.x, p.z - guest.z) < 3) {
          guest.happy = Math.min(100, guest.happy + 3)
          p.tasks = (p.tasks || 0) + 1
        }
    }
    let obj = net.byId[p.service]
    if (obj?.access && key(...obj.egress) === key(p.x, p.z)) {
      if (obj.broken) notice(s, obj.name + ' has been repaired.')
      obj.broken = false
      obj.lastInspection = s.time
      p.tasks = (p.tasks || 0) + 1
      obj.condition = 100
      p.service = 0
      if (active(obj) && !net.places.includes(obj)) net.places.push(obj)
    }
  } else if (p.leaving && p.x === 0 && p.z === 20) {
    p.gone = true
    return
  } else if (p.resting && !p.leaving && s.open) {
    p.resting = false
    p.energy = Math.min(100, p.energy + 44)
    p.nausea = Math.max(0, p.nausea - 46)
    p.happy = Math.min(100, p.happy + 3)
    p.thought = 'That was a good rest.'
    p.wait = 4
    return
  } else if (p.target) {
    let b = net.byId[p.target],
      g = goods[b?.type]
    if (b && active(b)) {
      const stop = platform(b, p.board)
      if (p.wait <= 0 && p.last === b.id && p.served) {
        p.served = false
        if (stop.egress) {
          p.x = stop.egress[0]
          p.z = stop.egress[1]
          p.u = 0
        }
      } else if (g.thrill) {
        const entry = queueEntry(net, b, p.board)
        if (p.x !== entry[0] || p.z !== entry[1]) {
          p.route = findRoute(net, [p.x, p.z], entry) || []
          if (p.route.length) {
            p.approach = queueApproach(net, b, p.board)
            return
          }
        } else {
          if (joinQueue(s, p, b, net)) return
          p.thought = 'The queue for ' + b.name + ' is full.'
          p.last = b.id
        }
      } else if (key(...stop.access) === key(p.x, p.z) && visitors(s, b) < g.seats) {
        if (admit(s, p, b, g, net)) return
      }
    }
  }
  p.seated = false
  p.train = undefined
  p.seatIndex = undefined
  p.queuing = false
  plan(s, p, net)
}
export function step(s, net, dt) {
  const previous = parkDay(s)
  s.time += dt
  const day = parkDay(s)
  moveRides(s, net, dt, goods, admit, plan, notice)
  for (const p of s.passes || []) {
    if (p.wait > 0 && !p.seated && (p.wait -= dt) <= 0) unload(p)
    if (day !== previous) {
      p.hunger = Math.min(100, p.hunger + 9)
      p.thirst = Math.min(100, p.thirst + 13)
    }
  }
  const walkSpeed = benefit(s, 'signage') ? 1.15 : 1
  for (let p of s.people) {
    p.age += dt
    if (p.queuing || (p.seated && p.wait > dt)) continue
    if (p.wait > 0) {
      p.wait -= dt
      if (p.wait > 0) continue
    }
    if (!p.route.length) {
      arrive(s, p, net)
      continue
    }
    const c = p.route[0]
    const end = p.route.length === 1 && p.approach ? p.approach : c
    p.dir = Math.atan2(end[0] - p.x, end[1] - p.z)
    const stride = dt * (p.departing ? 1 : p.job ? 1.13 : (0.74 + (p.seed % 16) * 0.028) * walkSpeed)
    if (end === c) p.u += stride
    else {
      // Approach the outside edge of the tail, leaving room for whoever
      // just joined to clear it before stepping into the line.
      const stop = platform(net.byId[p.target], p.board)
      const distance = Math.hypot(end[0] - p.x, end[1] - p.z)
      if (stop.lineCount >= stop.lineLimit) {
        // The last place was taken mid-stride. Walk back to the path
        // before selecting a new destination.
        p.dir += PI
        p.u = Math.max(0, p.u - stride / distance)
        if (!p.u) {
          p.last = p.target
          plan(s, p, net)
        }
        continue
      }
      const back = net.queuesBack.get(stop)
      let limit = 1
      if (back?.queuing && back.line) {
        const gap = Math.hypot(end[0] - back.line[0], end[1] - back.line[1])
        if (gap < 1 / 3) limit -= (1 / 3 - gap) / distance
      }
      p.u = Math.max(p.u, Math.min(limit, p.u + stride / distance))
    }
    if (p.u >= 1) {
      p.u -= 1
      p.x = c[0]
      p.z = c[1]
      p.departing = undefined
      p.route.shift()
      if (p.approach && !p.route.length) arrive(s, p, net)
      if (p.job === 'cleaner' && s.litter.length) {
        const before = s.litter.length
        s.litter = s.litter.filter(
          ([x, z]) => !patrolCovers(p, x, z) || Math.hypot(x - p.x, z - p.z) > 1.5,
        )
        p.tasks = (p.tasks || 0) + before - s.litter.length
      }
    }
  }
  // Preserve arrival order without allocating two crowd arrays every tick.
  let kept = 0
  s.guests = 0
  for (const p of s.people) {
    if (p.gone) continue
    if (!p.job) s.guests++
    if (s.people[kept] !== p) s.people[kept] = p
    kept++
  }
  s.people.length = kept
  let capacity = 20 + net.places.length * 3
  for (const b of net.places) if (goods[b.type].thrill) capacity += 44
  s.spawn +=
    (dt *
      clamp((capacity - s.guests) * 0.013 + 0.37, 0.06, 2.8) *
      (s.ads > s.time ? 1.8 : drawRate(s)) *
      (weather(s).sky === 'rain' ? 0.63 : 1) *
      clamp(1.14 - s.fee * 0.07, 0.08, 1.2) *
      s.rating) /
    4.6
  if (s.spawn > 1 && s.open && s.guests < 650) {
    s.spawn -= 1
    let p = person(s, '')
    s.guests++
    welcomeGuest(s, p)
  }
  if (!s.open) s.spawn = 0
  if (day !== previous) {
    const rides = net.places.filter((b) => goods[b.type].thrill)
    dailyManagement(s)
    let scenery = s.objects.filter((b) => goods[b.type].group === 'scenery').length
    let morale = 0
    for (let p of s.people)
      if (!p.job) {
        p.hunger = Math.min(100, p.hunger + 9)
        p.thirst = Math.min(100, p.thirst + 13)
        p.energy = Math.max(0, p.energy - 6)
        p.nausea = Math.max(0, (p.nausea || 0) - 10)
        p.happy = clamp(
          p.happy -
            1.5 -
            3 * (p.hunger > 80) -
            3 * (p.thirst > 80) -
            2 * (p.energy < 25) -
            Math.min(5, s.litter.length * 0.2) +
            Math.min(1, scenery / 100),
          0,
          100,
        )
        morale += p.happy
      }
    s.rating = clamp(
      0.4 * s.rating +
        0.6 *
          (1 +
            (morale / Math.max(s.guests, 1)) * 0.034 +
            Math.min(0.8, rides.length * 0.1) +
            Math.min(0.3, scenery * 0.003) -
            Math.min(1, s.litter.length * 0.025)),
      1,
      5,
    )
    for (let b of rides) {
      b.condition -=
        (1 + Math.random() * 2.5) * (benefit(s, 'longevity') ? 0.7 : 1) * (b.pace === 2 ? 1.25 : 1)
      if (b.condition < 8) {
        b.condition = 0
        b.broken = true
        net.places = net.places.filter((a) => a !== b)
        notice(s, b.name + ' needs a mechanic.')
      }
    }
    let bill = Math.ceil((upkeep(s, true) + wages(s) + s.debt * 0.015) / 30)
    pay(s, -bill)
    s.yesterday = s.today
    s.today = 0
    s.history.push({ day, cash: s.cash, attendance: s.guests, profit: s.yesterday })
    if (s.history.length > 30) s.history.shift()
    checkGoal(s, day)
  }
}
export function checkBuild(s, net, type, x, z, rot, foot) {
  let g = goods[type],
    cost = g?.cost || 0,
    k = key(x, z),
    obj = net.occupied[k]
  if (!inPark(x, z)) return 'Outside park limits'
  if (type === 'remove') {
    if (s.draft?.reserved?.[k] !== undefined && s.paths[k]) return null
    if (net.ports?.[k]) return 'Move the gate in ride construction first'
    if (obj?.type === 'gate' || (x >= 0 && x <= 1 && z >= 20)) return 'Keep the entrance clear'
    return obj || s.paths[k] ? null : 'Nothing to remove'
  }
  if (!available(s, type)) return 'Research this ride first'
  if ((type === 'rocket' || type === 'junior') && gateChoices({ type, x, z, rot: rot || 0 }).length < 2)
    return 'Leave space beside the station for both gates'
  if (s.mode !== 'free' && cost > s.cash) return 'Not enough cash'
  let h = height(s, x, z)
  for (let c of cells({ type, x, z, rot, foot })) {
    let i = key(...c),
      l = ground(s, ...c)
    if (!inPark(...c)) return 'Outside park limits'
    let obstacle = net.occupied[i]
    const deck = s.decks?.[i],
      tunnel = deck && Math.max(deck.low, deck.low + deck.rise) <= l.h - 3
    if (net.below?.[i] && g.group === 'terrain') return 'Tunnel below'
    if (net.ports?.[i]) return 'Ride gate in the way'
    if (type === 'queue' && c[0] >= 0 && c[0] <= 1 && c[1] >= 20) return 'Keep the entrance clear'
    if (Object.hasOwn(s.draft?.reserved || {}, i)) return 'Unfinished track in the way'
    if (g.group === 'paths' && obstacle?.clearance?.[i] - height(s, ...c) >= 1.37) obstacle = null
    if (
      obstacle &&
      (goods[obstacle.type].group !== 'scenery' ||
        goods[obstacle.type].w > 1 ||
        g.group === 'scenery' ||
        g.group === 'terrain')
    )
      return 'Blocked by ' + obstacle.name
    if (s.paths[i] && g.group !== 'paths' && (!tunnel || g.group === 'terrain')) return 'Path in the way'
    if (deck && g.group === 'paths') return 'Remove the existing ramp or tunnel first'
    if (g.group !== 'terrain') {
      if (type === 'sailboat' && l.kind !== 'water') return 'Choose a 3 × 3 area of water'
      if (l.kind === 'water' && !['plank', 'sailboat'].includes(type))
        return g.group === 'paths' ? 'Use a boardwalk over water' : 'Choose dry land'
      if (l.h * 0.38 !== h) return 'Requires level ground'
    }
    if (s.paths[i] === type) return 'Path already built'
    if ((type === 'raise' && l.h >= 5) || (type === 'lower' && l.h <= -2)) return 'Height limit'
  }
  return null
}
export function build(s, net, type, x, z, rot = 0, options = {}) {
  const ride =
    type === 'remove' && options.rideId && s.objects.find((o) => o.id === options.rideId && o.blueprint)
  let error = ride ? null : checkBuild(s, net, type, x, z, rot, options.foot)
  if (error) throw Error(error)
  let k = key(x, z),
    g = goods[type],
    cost = options.spent ?? g?.cost
  if (type !== 'remove' && s.mode !== 'free' && cost > s.cash) throw Error('Not enough cash')
  let old = ride || net.occupied[k]
  if (type === 'remove') {
    if (old && !options.pathOnly && (ride || !s.paths[k] || s.decks?.[k]?.low < ground(s, x, z).h)) {
      s.objects = s.objects.filter((o) => o !== old)
      // Leave the player's paid queue tiles in place, but retire the
      // entrance's own marker so another station cannot claim a ghost gate.
      if (old.ports)
        for (const st of [old, ...(old.stops || [])]) {
          const gate = st.ports.in
          if (gate && s.paths[key(...gate)] === 'queue') s.paths[key(...gate)] = 'path'
        }
      cost = -Math.floor(old.spent * 0.45)
    } else {
      delete s.paths[k]
      if (s.decks) delete s.decks[k]
      cost = -4
      s.litter = s.litter.filter((c) => key(...c) !== k)
    }
  } else if (g.group === 'terrain') {
    let l = { ...ground(s, x, z) }
    if (type === 'raise' || type === 'lower') l.h += type === 'raise' ? 1 : -1
    else l.kind = type
    s.land[k] = l
  } else {
    let remove = new Set(
      cells({ type, x, z, rot, foot: options.foot }).map((c) => net.occupied[key(...c)]),
    )
    s.objects = s.objects.filter((b) => !remove.has(b) || goods[b.type].group !== 'scenery')
    if (isPath(type)) {
      s.paths[k] = type
      if (s.decks) delete s.decks[k]
    } else building(s, type, x, z, rot, options)
  }
  pay(s, -cost)
  if (g?.time) showCash(s, s.objects.at(-1), -cost, 'build')
  else if (old && goods[old.type].time && !s.objects.includes(old)) showCash(s, old, -cost, 'refund')
  return cost
}
