import { findRoute, key, money } from './park.js'
import { nearestPath, tileOf } from './walk.js'
import { swatches } from './outing.js'
import { publicPath } from './visit.js'

export function memberRows(coop, { esc, button }) {
  const friends = coop.outing.friends
  return coop.members
    .map((m, i) => {
      const f = friends.find((f) => f.id === m.id)
      const controls = f?.pose && !f.pass?.queuing
      return (
        '<div class="member"><i style="background:' +
        swatches[m.slot] +
        '"></i>' +
        '<div><strong>' +
        esc(m.name) +
        (f ? '' : ' (you)') +
        '</strong><small>' +
        (i ? '' : 'Host' + (f ? ' · ' : '')) +
        (f ? esc(f.status) : i ? 'Player' : '') +
        '</small></div>' +
        (controls
          ? button('meet:' + m.id, 'Meet', 'good', 'Meet ' + m.name) +
            button('trail:' + m.id, 'Follow', '', 'Follow ' + m.name)
          : '') +
        '</div>'
      )
    })
    .join('')
}

export function invitation(coop, { esc, button }) {
  const { invite: q, joined } = coop.outing,
    me = coop.id
  if (!q || q.declined.includes(me) || (!joined && (q.wait || q.in.length >= q.limit))) return ''
  const name = (id) => esc(coop.members.find((m) => m.id === id)?.name || 'Friend')
  const lead = q.leader === me
  const atGate = q.ready.includes(me)
  const title = joined ? esc(q.name) : name(q.leader) + ' invited you to ' + esc(q.name)
  const cost = money(q.price) + ' each'
  const status = !joined
    ? cost + ' · Walk to the entrance'
    : q.wait
      ? q.ready.length === q.in.length
        ? 'Waiting for queue space'
        : 'Waiting for friends'
      : q.in.length < 2
        ? 'Waiting for friends · ' + cost
        : q.ready.length + ' / ' + q.in.length + ' at gate · ' + cost
  let actions = ''
  if (!joined) actions += button('group:join', 'Join & walk', 'good')
  else {
    if (!atGate) actions += button('gatewalk', 'Go to gate')
    if (lead && !q.wait && q.in.length >= 2) actions += button('group:queue', 'Queue together', 'good')
  }
  actions += button('group:leave', lead ? 'Cancel' : joined ? 'Leave' : 'Decline', 'bad')
  return (
    '<div class="invite-body"><strong>' +
    title +
    '</strong><span>' +
    status +
    '</span>' +
    (joined && q.in.length > 1
      ? '<small>' +
        q.in.map((id) => (q.ready.includes(id) ? '✓ ' : '') + name(id)).join(' · ') +
        '</small>'
      : '') +
    '</div><div class="invite-keys">' +
    actions +
    '</div>'
  )
}

// Pick a connected path near your friend so the cameras don't coincide.
export function meet(p, net, f) {
  const target = tileOf(f.pose),
    neighbors = (net.links[key(...target)] || []).filter((at) => publicPath(net, key(...at)))
  const [x, z] =
    neighbors.sort(
      ([x, z], [u, v]) => (u - x) * Math.sin(f.pose.yaw) - (v - z) * Math.cos(f.pose.yaw),
    )[0] ||
    nearestPath(net, ...target, true) ||
    target
  p.x = x
  p.z = z
  p.yaw = Math.atan2(f.pose.x - x, z - f.pose.z)
  p.pitch = 0.045
  p.bob = 0
  p.trip = p.friend = null
}

// Reuse the path graph and normal walking speed. Stop one tile short and
// only replan when the other player changes tiles or a build clears the route.
export function followFriend(p, net, f, dt) {
  if (!f?.pose || f.pass?.queuing) {
    p.friend = p.trip = null
    return false
  }
  const target = tileOf(f.pose),
    from = tileOf(p)
  const distance = Math.hypot(p.x - f.pose.x, p.z - f.pose.z)
  if (p.followLook > 0) p.followLook -= dt
  if (!p.trip || key(...p.trip.at) !== key(...target)) {
    const path = findRoute(net, from, target)
    if (!path) {
      p.friend = p.trip = null
      return false
    }
    if (path.length > 1) {
      const next = path[0]
      const steps = path.slice(0, -1)
      if (
        (next[0] !== from[0] && Math.abs(p.z - from[1]) > 0.02) ||
        (next[1] !== from[1] && Math.abs(p.x - from[0]) > 0.02)
      )
        steps.unshift(from)
      p.trip = { name: f.name, at: target, steps, look: p.followLook > 0, following: true }
    } else p.trip = null
  }
  if (!p.trip && distance > 0.12 && !(p.followLook > 0)) {
    const diff = Math.atan2(f.pose.x - p.x, p.z - f.pose.z) - p.yaw
    p.yaw += Math.atan2(Math.sin(diff), Math.cos(diff)) * Math.min(1, dt * 8)
  }
  return true
}
