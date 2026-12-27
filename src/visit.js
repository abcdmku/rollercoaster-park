import { active, admit, goods, key, money, visitors, height, pathY } from './park.js'
import { joinQueue, platform, seatsPerTrain, unload } from './operations.js'

export const menu = { burger: 'Burger', drink: 'Lemonade', ice: 'Ice cream' }
export const pocket = { wallet: 60, hunger: 45, thirst: 55, spent: 0, visits: 0 }
export const passFor = (s, owner) => s.passes?.find((p) => p.pass === owner)
const passLimit = 8

// Gate floors and fenced lines can share a wall with a shop. Only the
// promenade on the customer's side of the rail is a service point.
export const publicPath = (net, k) => !!net.links[k] && !net.ports[k] && !net.inLine[net.tileIndex[k]]

export function counters(net) {
  return (net.counters ??= Object.values(net.byId)
    .filter((b) => Object.hasOwn(menu, b.type) && b.access)
    .map((b) => {
      const [x, z] = b.access
      const dir = Math.abs(b.x - x) > Math.abs(b.z - z) ? (b.x > x ? 2 : 0) : b.z > z ? 3 : 1
      return { name: b.name, at: b.access, index: 0, ride: b, food: menu[b.type], dir }
    }))
}

export function unavailable(s, site, p) {
  const b = site.ride,
    st = platform(b, site.index)
  if (!s.open) return 'Park closed'
  if (!active(b) || !st?.access) return b.broken ? 'Broken down' : 'Closed'
  if (b.price < 0 || p.wallet < b.price) return 'Not enough cash'
  if (site.food && visitors(s, b) >= goods[b.type].seats) return 'Counter busy'
  if (!site.food && st.lineCount >= st.lineLimit) return 'Queue full'
  return ''
}

function cancel(s, net, p, exit) {
  const ride = net.byId[p.target],
    st = platform(ride, p.board)
  if (p.queuing && st) {
    st.lineCount = Math.max(0, st.lineCount - 1)
    ride.waiting = Math.max(0, ride.waiting - 1)
    for (const other of [...s.people, ...s.passes]) {
      if (
        other.queuing &&
        other.target === p.target &&
        (other.board || 0) === p.board &&
        other.position > p.position
      )
        other.position--
    }
  }
  unload(p, exit ? st : null)
}

export function dropPass(s, net, owner) {
  const p = passFor(s, owner)
  if (!p) return
  cancel(s, net, p, false)
  s.passes = s.passes.filter((other) => other !== p)
  return true
}

// Execute on the host. No client supplies cash, income, line positions or train numbers.
export function transactVisit(s, net, owner, request) {
  const { kind, id, index, price } = request
  let p = passFor(s, owner)
  if (kind === 'leave') {
    if (p && (p.queuing || p.seated) && p.target === id) cancel(s, net, p, p.seated)
    return
  }
  if (p?.target) throw Error('Finish your current visit first')
  if (kind === 'renew') {
    if (!p || p.wallet >= pocket.wallet) throw Error('Your wallet is full')
    Object.assign(p, pocket)
    return
  }
  const b = net.byId[id]
  if (!b || !Number.isInteger(index) || index < 0 || !platform(b, index))
    throw Error('Entrance unavailable')
  const food = Object.hasOwn(menu, b.type)
  if (!((kind === 'buy' && food && !index) || (kind === 'queue' && goods[b.type].thrill)))
    throw Error('Choose a ride or food stand')
  if (b.price !== price) throw Error('Price changed to ' + money(b.price) + '. Try again.')
  const issue = unavailable(s, { ride: b, index, food }, p || pocket)
  if (issue) throw Error(issue)
  if (!p) {
    s.passes ??= []
    if (s.passes.length >= passLimit) throw Error('No visitor passes available')
    p = {
      ...pocket,
      pass: owner,
      id: s.next++,
      seed: 7,
      happy: 80,
      thrill: 10,
      nausea: 0,
      dir: 0,
      route: [],
      u: 0,
    }
    s.passes.push(p)
  }
  Object.assign(p, { target: b.id, board: index, quote: b.price })
  if (food) {
    ;[p.x, p.z] = b.access
    admit(s, p, b, goods[b.type])
  } else joinQueue(s, p, b, net)
}

// File saves contain the saving player's visit only. Room snapshots carry all passes.
export function personalSave(s, owner) {
  if (!s.passes?.length) return JSON.stringify(s)
  const current = passFor(s, owner)
  return JSON.stringify({
    ...s,
    passes: current ? [{ ...current, pass: 'solo', party: undefined }] : [],
  })
}

export function atEntrance(p) {
  return key(Math.round(p.x), Math.round(p.z)) === '0,20'
}

export function serviceSites(s, net) {
  // Every path alongside a counter can be used, including the side opposite
  // the preferred access tile that simulated guests use.
  if (net.foodSpots) return net.foodSpots
  const spots = []
  for (const spot of counters(net)) {
    const b = spot.ride
    for (const [dx, dz, dir] of [
      [0, 1, 1],
      [0, -1, 3],
      [1, 0, 0],
      [-1, 0, 2],
    ]) {
      for (let d = -1; d <= 1; d++) {
        const at = [b.x + 2 * dx + dz * d, b.z + 2 * dz + dx * d]
        if (publicPath(net, key(...at)) && Math.abs(pathY(s, ...at) - height(s, b.x, b.z)) < 0.38)
          spots.push({ ...spot, at, dir })
      }
    }
  }
  return (net.foodSpots = spots)
}

export function partyLimit(b, index) {
  return Math.min(passLimit, seatsPerTrain(b, goods[b.type]), platform(b, index)?.lineLimit || 0)
}

// Preflight the whole group before creating passes or taking any space in line.
// A temporarily full gate can be retried without spending anything.
export function queueParty(s, net, owners, order) {
  const { id, index, price } = order,
    ride = net.byId[id],
    stop = platform(ride, index)
  if (!s.open || !ride || !goods[ride.type].thrill || !active(ride) || !stop?.access)
    throw Error('Ride unavailable')
  if (ride.price !== price || price < 0) throw Error('Fare changed. Invite your friends again.')
  if (
    owners.length < 2 ||
    new Set(owners).size !== owners.length ||
    owners.length > partyLimit(ride, index)
  )
    throw Error('Group too large for this station or train')
  const passes = owners.map((owner) => passFor(s, owner))
  if ((s.passes?.length || 0) + passes.filter((p) => !p).length > passLimit)
    throw Error('No visitor passes available')
  if (passes.some((p) => p?.target || (p || pocket).wallet < price))
    throw Error('Someone is busy or short of cash')
  if (stop.lineCount + owners.length > stop.lineLimit) return false
  for (const owner of owners) transactVisit(s, net, owner, { kind: 'queue', id, index, price })
  const party = s.next++
  for (const owner of owners) passFor(s, owner).party = party
  return true
}

// Reserve the row and side when the first guest boards. A partner may still
// be walking through the gate, but their arrival shouldn't move the camera.
export function rideParty(s, me) {
  if (!me?.seated || !me.party) return null
  const riders = s.passes
    .filter(
      (p) =>
        p.party === me.party &&
        p.target === me.target &&
        (p.queuing || (p.seated && p.train === me.train)),
    )
    .sort((a, b) => a.id - b.id)
  const index = riders.indexOf(me)
  if (index < 0 || riders.length < 2) return null
  const neighbor = riders[index ^ 1]
  return {
    row: Math.floor(index / 2),
    side: index % 2 ? 1 : -1,
    paired: !!neighbor,
    partner: neighbor?.seated ? neighbor : undefined,
  }
}
