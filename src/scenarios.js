import { newPark, building, connect, person, plan, goods, ground, key, cells, rng } from './park.js'
import { template, cavernLine, junctionLine } from './families.js'
import { complete, changeDraft, setGate } from './build.js'
import { newLab } from './management.js'

export function createScenario(config) {
  const s = newPark(config.map)
  s.mode = 'challenge'
  s.name = config.name.trim().slice(0, 26) || 'New park'
  s.cash = config.cash
  s.challenge = { goal: config.goal, days: config.days, target: config.target }
  s.lab = newLab(config.research)
  if (config.map === 'pier')
    s.lab.done = [...new Set([...s.lab.done, 'flume', 'timber', 'planes', 'orbit', 'lookout'])]
  if (s.lab.done.includes(s.lab.target)) s.lab.target = 'railway'
  return s
}

export function pier() {
  const s = newPark('free'),
    r = rng(756)
  Object.assign(s, {
    mode: 'pier',
    cash: 14600,
    name: 'Juniper Pier',
    challenge: { goal: 'coasters', target: 3, days: 90 },
  })
  for (let x = -32; x <= 32; x++)
    for (let z = -32; z <= 32; z++) {
      let coast = -2.75 + 1.34 * Math.sin(x * 0.38)
      if (z < coast || Math.hypot(x + 14, z - 16) < 5.4 || Math.hypot(x - 13, z - 17) < 5.3)
        s.land[key(x, z)] = { kind: z < coast && z > coast - 0.77 ? 'sand' : 'water', h: 0 }
    }
  function path(x, z, a, b, t = 'plank') {
    for (let i = x; i <= a; i++) for (let j = z; j <= b; j++) s.paths[key(i, j)] = t
  }
  path(-22, 8, 22, 9)
  path(-22, -3, 22, -2)
  path(0, -2, 1, 11)
  path(-22, -3, -21, 7)
  path(-11, -2, -11, 1)
  path(21, -2, 22, 7)
  path(9, -2, 9, 7)
  path(-21, 0, 21, 0, 'brick')
  path(-18, 8, -16, 8, 'queue')
  path(2, -3, 3, -3, 'queue')
  path(2, 8, 4, 8, 'queue')
  path(12, 8, 16, 8, 'queue')
  path(-9, -3, -7, -3, 'queue')
  function clear(x, z) {
    delete s.land[key(x, z)]
  }
  for (const [family, x, z, name] of [
    ['flume', 2, -4, 'Foam Falls'],
    ['timber', -16, 7, 'Redwood Run'],
  ]) {
    for (let i = 0; i < 4; i++) {
      clear(x + i, z)
      clear(x + i, z + 1)
    }
    const bp = { ...template(family), x, z }
    const n = connect(s)
    changeDraft(s, n, bp)
    let b = complete(s, n)
    Object.assign(b, {
      name,
      open: true,
      ports: { in: [x, z + 1, 1], out: [x + 3, z + 1, 1] },
      progress: 0.34,
      running: true,
    })
  }
  function place(type, x, z, opts = {}, rot = 0) {
    const b = building(s, type, x, z, rot, opts)
    for (const c of cells(b)) {
      clear(...c)
      delete s.paths[key(...c)]
    }
    return b
  }
  function ride(type, x, z, entry, exit, elapsed) {
    place(type, x, z, {
      ports: { in: [entry[0], entry[1], 1], out: [exit[0], exit[1], 1] },
      elapsed,
      progress: elapsed / goods[type].time,
      running: true,
    })
  }
  ride('planes', 5, 4, [4, 8], [7, 8], 3)
  ride('orbit', 15, 4, [12, 8], [18, 8], 5)
  ride('lookout', -6, -6, [-7, -3], [-5, -3], 7)
  for (let [t, x, z] of [
    ['burger', -4, 11],
    ['ice', 4, 11],
    ['gift', 10, 11],
    ['drink', -11, 11],
    ['toilet', -18, 11],
    ['balloons', -1, 5],
    ['balloons', 8, 10],
    ['balloons', -9, -1],
    ['fountain', -14, -5],
    ['fountain', -7, 0],
  ])
    place(t, x, z)
  // The boardwalk goes around the central fountain.
  path(-9, -1, -5, -1)
  path(-9, 0, -9, 1)
  path(-5, 0, -5, 1)
  for (const o of s.objects) if (o.type !== 'gate') for (const c of cells(o)) delete s.paths[key(...c)]
  place('lighthouse', -1, -15)
  for (const [x, z] of [
    [5, -16],
    [-13, -14],
    [-3, -23],
    [14, -19],
    [22, -11],
    [-20, -12],
    [24, -23],
  ])
    building(s, 'sailboat', x, z, (x + 27) % 4)
  const used = new Set(s.objects.flatMap((b) => cells(b).map((c) => key(...c))))
  function scatter(type, x, z, rot = 0) {
    const k = key(x, z)
    if (used.has(k) || s.paths[k]) return
    used.add(k)
    place(type, x, z, {}, rot)
  }
  for (let x = -21; x <= 21; x++) {
    scatter(x % 5 === 0 ? 'lamp' : x % 3 === 0 ? 'bench' : 'flowers', x, -1)
    scatter(x % 4 === 0 ? 'flag' : x % 4 === 1 ? 'hut' : 'bunting', x, 10)
    if (x % 3 === 0) scatter('umbrella', x, 13)
  }
  for (let z = -10; z < 19; z++)
    for (let x = -28; x < 29; x++) {
      let island = z < -4 && Math.hypot((x - 7) / 6.3, (z + 6.6) / 1.64) < 1
      const inside = x < -2 && z > 2 && z < 7
      if ((island || (ground(s, x, z).kind !== 'water' && r() < 0.32)) && !used.has(key(x, z))) {
        const type = r()
        scatter(
          (island || inside) && (type > 0.4 || z === 3 || z === 6)
            ? type < 0.8
              ? 'hedge'
              : 'rock'
            : type < 0.37
              ? 'pine'
              : type < 0.62
                ? 'oak'
                : type < 0.75
                  ? 'pink'
                  : type < 0.85
                    ? 'flowers'
                    : 'rock',
          x,
          z,
        )
      }
    }
  s.cash = 14600
  s.expenses = 0
  s.today = 0
  s.log = []
  let net = connect(s)
  for (const job of ['cleaner', 'mechanic', 'host', ...Array(187).fill('')]) {
    const p = person(s, job, net.walk[Math.floor(r() * net.walk.length)], r)
    plan(s, p, net, r)
    p.u = r()
    p.age = r() * 80
  }
  s.guests = 187
  return s
}

export function valley() {
  const s = newPark('free'),
    r = rng(853)
  const road = (x, z, a, b, t = 'brick') => {
    for (let u = x; u <= a; u++) for (let v = z; v <= b; v++) s.paths[key(u, v)] = t
  }
  road(0, 6, 1, 11)
  // Leave the centre lane of each midway clear between opposing stations.
  road(-14, 6, 14, 8)
  road(-14, -3, 14, -1, 'path')
  road(13, 0, 14, 5, 'plank')
  road(-15, -2, -14, 7, 'plank')
  road(-11, 6, -10, 6, 'queue')
  road(1, -1, 3, -1, 'queue')
  road(-8, -3, -6, -3, 'queue')
  road(4, -3, 6, -3, 'queue')
  road(5, 8, 7, 8, 'queue')
  road(-7, 8, -5, 8, 'queue')
  const bp = { ...cavernLine(), x: -10, z: 5 }
  changeDraft(s, connect(s), bp)
  const train = complete(s, connect(s))
  for (const [i, x, z] of [
    [0, -10, 6],
    [1, 1, -1],
  ]) {
    setGate(s, connect(s), train, 'in', x, z, i)
    setGate(s, connect(s), train, 'out', x + (i ? -2 : 2), z, i)
  }
  Object.assign(train, {
    open: true,
    name: 'Cavern Express',
    cars: 4,
    price: 2,
    carColor: '#dc3b22',
    color: '#ab342d',
    maxWait: 3,
  })
  Object.assign(s, {
    mode: 'valley',
    cash: 17700,
    expenses: 0,
    today: 0,
    log: [],
    name: 'Copper Valley',
    challenge: { goal: 'attendance', target: 300, days: 90 },
    decks: {},
  })
  // A second way to walk between stations runs beneath the eastern pond.
  road(15, -3, 18, -3)
  road(14, -3, 14, -3)
  road(14, 8, 18, 8)
  let low = 0
  for (let z = -2; z < 8; z++) {
    const rise = z < 1 ? -1 : z >= 5 ? 1 : 0
    s.paths[key(18, z)] = 'plank'
    s.decks[key(18, z)] = { low, dir: 1, rise }
    low += rise
  }
  for (let x = -27; x < 27; x++)
    for (let z = -21; z < 22; z++) {
      if (
        Math.hypot((x - 18.6) / 3.35, (z - 2.5) / 1.94) < 1 ||
        Math.hypot((x + 4) / 5.82, (z - 2.62) / 1.63) < 1 ||
        Math.hypot((x + 21) / 4.24, (z + 3) / 7) < 1
      )
        s.land[key(x, z)] = { h: 0, kind: 'water' }
    }
  for (let [type, x, z, start, end, d] of [
    ['wheel', -6, -6, -8, -4, 1],
    ['planes', 6, -7, 4, 8, 1],
    ['carousel', 7, 12, 5, 9, 3],
    ['lookout', -8, 11, -7, -9, 3],
  ]) {
    const gate = d === 1 ? -3 : 8
    building(s, type, x, z, 0, {
      ports: { in: [start, gate, d], out: [end, gate, d] },
      running: true,
      progress: 0.37,
    })
  }
  for (const [type, x, z] of [
    ['burger', -3, 10],
    ['drink', -12, -5],
    ['ice', -12, 10],
    ['balloons', -1, -4],
    ['gift', 11, -5],
    ['toilet', 1, -5],
    ['bench', 3, 9],
    ['hut', 11, 9],
    ['lamp', -1, 9],
    ['arch', -2, 12],
  ])
    building(s, type, x, z)
  const used = new Set(s.objects.flatMap((b) => cells(b).map((c) => key(...c))))
  for (let z = -20; z <= 20; z++)
    for (let x = -26; x <= 26; x++) {
      const k = key(x, z)
      if (used.has(k) || s.paths[k] || ground(s, x, z).kind === 'water') continue
      if (z === 1 || z === 4 || z === 9 || z === -4) {
        building(
          s,
          x % 6 === 0 ? 'lamp' : x % 5 === 0 ? 'flag' : x % 3 === 0 ? 'flowers' : 'hedge',
          x,
          z,
        )
      } else if (r() < (Math.abs(z) > 13 ? 0.24 : 0.42)) {
        const t = r()
        building(
          s,
          t < 0.46 ? 'pine' : t < 0.65 ? 'oak' : t < 0.76 ? 'pink' : t < 0.86 ? 'rock' : 'flowers',
          x,
          z,
        )
      }
    }
  const net = connect(s)
  for (const job of ['cleaner', 'mechanic', 'host', ...Array(173).fill('')]) {
    const p = person(s, job, net.walk[Math.floor(r() * net.walk.length)], r)
    plan(s, p, net, r)
    p.age = r() * 70
    p.u = r()
  }
  s.guests = 173
  return s
}

export function junction() {
  const s = newPark('free'),
    r = rng(6723)
  const road = (x, z, x2, z2, type = 'path') => {
    for (let a = x; a <= x2; a++) for (let b = z; b <= z2; b++) s.paths[key(a, b)] = type
  }
  road(0, 7, 1, 11)
  road(-16, 5, 15, 7, 'brick')
  road(-16, -6, 15, -4)
  road(14, -3, 15, 4, 'plank')
  road(-16, -3, -15, 4, 'plank')
  road(-11, 5, -10, 5, 'queue')
  road(1, -4, 3, -4, 'queue')
  road(-10, -6, -8, -6, 'queue')
  road(4, -6, 5, -6, 'queue')
  road(-9, 7, -7, 7, 'queue')
  road(6, 7, 8, 7, 'queue')
  road(-14, 6, -14, 13)
  road(-14, 13, 1, 13)
  road(1, 15, 14, 15, 'plank')
  road(14, 7, 14, 14, 'plank')
  changeDraft(s, connect(s), { ...junctionLine(), x: -10, z: 4 })
  const rail = complete(s, connect(s))
  for (const [i, x, z] of [
    [0, -10, 5],
    [1, 1, -4],
  ]) {
    setGate(s, connect(s), rail, 'in', x, z, i)
    setGate(s, connect(s), rail, 'out', x + (i ? -2 : 2), z, i)
  }
  Object.assign(rail, {
    name: 'Junction Line',
    open: true,
    price: 2,
    color: '#c43d28',
    minLoad: 0.5,
    maxWait: 5,
  })
  Object.assign(s, {
    name: 'Signal Bay',
    mode: 'junction',
    cash: 19800,
    today: 0,
    expenses: 0,
    log: [],
    challenge: { goal: 'sales', target: 16000, days: 90 },
  })
  for (const [type, x, z, a, b, d] of [
    ['wheel', -7, -9, -10, -5, 1],
    ['junior', 7, -10, 5, 7, 1],
    ['ship', -7, 10, -9, -5, 3],
    ['swing', 8, 11, 6, 10, 3],
  ]) {
    const gate = d === 1 ? -6 : 7
    building(s, type, x, z, 0, {
      ports: { in: [a, gate, d], out: [b, gate, d] },
      running: true,
      progress: 0.15 + r() * 0.65,
    })
  }
  for (const [type, x, z] of [
    ['gift', -12, 9],
    ['drink', -2, 9],
    ['ice', 3, 9],
    ['burger', -1, -8],
    ['toilet', -13, -8],
    ['balloons', 12, 8],
    ['balloons', 2, -7],
    ['lighthouse', -7, 0],
    ['sailboat', 2, 0],
    ['arch', -1, 12],
    ['arch', 2, 12],
  ])
    building(s, type, x, z)
  const used = new Set(s.objects.flatMap((b) => cells(b).map((c) => key(...c))))
  for (let x = -30; x <= 30; x++)
    for (let z = -25; z <= 23; z++) {
      const k = key(x, z),
        pool = Math.hypot((x - 1) / 9.9, (z - 0.39) / 2.77) < 1 && Math.hypot(x + 7, z) > 1.9
      const bay =
        Math.hypot((x - 19) / 5.8, (z - 8) / 11) < 1 || Math.hypot((x + 19) / 6, (z + 1) / 5.3) < 1
      if (pool || bay) {
        s.land[k] = { kind: 'water', h: 0 }
        continue
      }
      if (used.has(k) || s.paths[k]) continue
      if (z === 3 || z === -2 || z === 8 || z === 13) {
        building(
          s,
          x % 6 === 0
            ? 'lamp'
            : x % 5 === 0
              ? 'flag'
              : x % 3 === 0
                ? 'flowers'
                : z === 3
                  ? 'picket'
                  : 'hedge',
          x,
          z,
        )
        continue
      }
      const hill = Math.min(5, Math.floor(7 - Math.hypot((x + 6) * 0.47, z + 18)))
      if (hill > 0) s.land[k] = { kind: 'grass', h: hill }
      if (r() < (hill > 0 ? 0.67 : 0.29)) {
        const pick = r()
        building(
          s,
          pick < 0.47
            ? 'pine'
            : pick < 0.61
              ? 'oak'
              : pick < 0.76
                ? 'pink'
                : pick < 0.85
                  ? 'flowers'
                  : 'rock',
          x,
          z,
        )
      }
    }
  const net = connect(s)
  for (const job of ['cleaner', 'cleaner', 'mechanic', 'host', ...Array(210).fill('')]) {
    const p = person(s, job, net.walk[Math.floor(r() * net.walk.length)], r)
    plan(s, p, net, r)
    p.age = r() * 85
    p.u = r()
  }
  s.guests = 210
  return s
}
