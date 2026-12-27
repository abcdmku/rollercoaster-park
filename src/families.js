// Rail systems share the station and grid editor but impose their own design limits.
export const families = {
  custom: {
    name: 'Steel Coaster',
    group: 'coaster',
    cost: 1200,
    rate: 1,
    color: '#ef4326',
    price: 7,
    preset: 'Skyline Loop',
    notes: 'Inversions, powered launches and banked turns.',
  },
  timber: {
    name: 'Wooden Coaster',
    group: 'coaster',
    cost: 1050,
    rate: 0.85,
    color: '#a44628',
    price: 6,
    preset: 'Timber Ridge',
    notes: 'Cross-braced wooden trestles, lift hills and banked curves.',
  },
  flume: {
    name: 'Log Flume',
    group: 'water',
    cost: 1350,
    rate: 1.12,
    color: '#077d97',
    price: 5,
    preset: 'Echo Falls',
    notes: 'Build a flowing channel with lift conveyors and splash drops.',
  },
  railway: {
    name: 'Mini Railway',
    group: 'gentle',
    cost: 950,
    rate: 0.72,
    color: '#0b7755',
    price: 4,
    preset: 'Pioneer Express',
    notes: 'A miniature steam train with gentle grades and covered coaches.',
  },
}
export const familyOf = (b) => b?.blueprint?.family || 'custom'
export const rideName = (b) => (b.blueprint ? families[familyOf(b)].name : null)
export const liftCost = (depth, size) => (depth > 0 ? depth * 100 + size * 40 : 0)
export function stationCost(family, size, depth = 0) {
  return families[family || 'custom'].cost + (size - 3) * 100 + liftCost(depth, size)
}
export function allowedPiece(family, p) {
  if (!family || family === 'custom') return true
  if (['boost', 'loop'].includes(p.kind)) return false
  if (family === 'timber') return true
  if (p.roll) return false
  if (family === 'railway') return !p.chain && Math.abs(p.slope) <= 1
  return p.kind !== 'brake'
}
export function template(family) {
  const pieces = []
  const section = (kind = 'rail', slope = 0, roll = 0, radius = 2) =>
    pieces.push({ kind, radius, slope, roll, chain: slope > 0 && family !== 'railway' })
  const run = (n) => {
    for (let i = 0; i < n; i++) section()
  }
  const turn = () => section('left', 0, ['timber', 'custom'].includes(family) ? -1 : 0)
  const hill = () => {
    section('rail', 1)
    section('rail', -1)
  }
  if (family === 'custom') {
    section('boost')
    section('loop')
    run(2)
  } else if (family === 'railway') {
    section('rail', 1)
    run(4)
    section('rail', -1)
  } else {
    section('rail', 1)
    section('rail', 1)
    section('rail', 1)
    section('rail', -2)
  }
  turn()
  if (family === 'custom') run(1)
  turn()
  if (family === 'timber' || family === 'flume') {
    section('rail', 1)
    section('rail', -2)
    if (family === 'timber') {
      hill()
      run(3)
      section('brake')
    } else run(8)
  } else if (family === 'custom') {
    hill()
    hill()
    run(3)
    section('brake')
  } else run(12)
  turn()
  turn()
  return { name: families[family].preset, family, x: 0, z: 0, base: 0, dir: 0, size: 4, pieces }
}

export function cavernLine() {
  const pieces = []
  const piece = (options = {}) =>
    pieces.push({ kind: 'rail', radius: 2, roll: 0, chain: false, slope: 0, ...options })
  const repeat = (n, opts) => {
    for (let i = 0; i < n; i++) piece(opts)
  }
  repeat(3, { slope: -1, dig: true })
  repeat(4, { dig: true })
  repeat(3, { slope: 1, dig: true })
  repeat(2, { kind: 'left' })
  repeat(8)
  piece({ kind: 'station', size: 4 })
  repeat(8)
  repeat(2, { kind: 'left' })
  return { name: 'Cavern Express', family: 'railway', x: 0, z: 0, base: 0, dir: 0, size: 4, pieces }
}

export function junctionLine(family = 'railway') {
  const pieces = []
  const add = (n, kind = 'rail', slope = 0) => {
    for (let i = 0; i < n; i++)
      pieces.push({
        kind,
        radius: 3,
        roll: 0,
        slope,
        chain: family !== 'railway' && slope > 0,
        dig: !!slope || kind === 'station',
        ...(kind === 'station' ? { size: 4 } : {}),
      })
  }
  add(5)
  add(1, 'block')
  add(8)
  add(1, 'block')
  add(1)
  add(2, 'left')
  add(2)
  add(3, 'rail', -1)
  add(1, 'station')
  add(3, 'rail', 1)
  add(1, 'block')
  add(1)
  add(2, 'left')
  return { name: 'Junction Line', family, x: 0, z: 0, base: 0, dir: 0, size: 4, trains: 3, pieces }
}
