import { active, goods, key } from './park.js'
import { queueEntry } from './operations.js'
import { partyLimit, passFor, pocket, queueParty } from './visit.js'

export const swatches = [
  '#ff5753',
  '#19c6ed',
  '#ffc738',
  '#b48cff',
  '#4bd580',
  '#ff83be',
  '#ff9040',
  '#73a2ff',
]
const path = (net, p) => net.links[key(Math.round(p.x), Math.round(p.z))]
export function byGate(net, p, at) {
  if (!p || p.travelling || Math.hypot(p.x - at[0], p.z - at[1]) > 1.52) return false
  return (
    key(Math.round(p.x), Math.round(p.z)) === key(...at) ||
    !!path(net, p)?.some(([x, z]) => x === at[0] && z === at[1])
  )
}
function cleanPose(net, pose) {
  if (!pose || ![pose.x, pose.z, pose.yaw].every(Number.isFinite) || !path(net, pose)) return null
  return { x: pose.x, z: pose.z, yaw: pose.yaw % (2 * Math.PI), travelling: !!pose.travelling }
}

// Positions are ephemeral. Only accepted tickets and the train assignment
// enter the park simulation. The host relays validated poses for both transports.
export class Outing {
  constructor(room) {
    this.room = room
    this.reset()
  }
  reset() {
    this.poses = new Map()
    this.invite = null
    this.lastPose = ''
    this.sent = 0
    this.stamp = ''
    this.serial = 0
    this.checked = 0
  }
  owner(id) {
    return id === this.room.members[0]?.id ? 'solo' : id
  }
  ticket(id) {
    return passFor(this.room.h.park(), this.owner(id))
  }
  get self() {
    return this.room.id
  }
  get joined() {
    return this.invite?.in.includes(this.self)
  }
  get friends() {
    const room = this.room
    if (!room.ready) return []
    const net = room.h.network()
    return room.members
      .filter((m) => m.id !== room.id)
      .map((m) => {
        const pass = this.ticket(m.id)
        let pose = this.poses.get(m.id)
        if (pass?.seated) pose = null
        else if (pass?.queuing) {
          const [x, z] = pass.line || [pass.x, pass.z]
          pose = { x, z, yaw: Math.PI - pass.dir }
        }
        const ride = pass?.target && net.byId[pass.target]
        return {
          ...m,
          pass,
          // The host controls queued positions, including the step off-path into the gate.
          pose: pose && (pass?.queuing || path(net, pose)) ? pose : null,
          color: swatches[m.slot],
          status: pass?.seated
            ? 'Riding ' + ride?.name
            : pass?.queuing
              ? 'In line · ' + ride?.name
              : pose
                ? 'Walking'
                : 'Managing',
        }
      })
  }
  location(p, now, force = false) {
    const room = this.room
    if (!room.ready) return
    if (!force && now - this.sent < 75 && !!p === this.poses.has(this.self)) return
    const pose = p
      ? { x: +p.x.toFixed(3), z: +p.z.toFixed(3), yaw: +p.yaw.toFixed(3), travelling: !!p.trip }
      : null
    const value = JSON.stringify(pose)
    if (!force && value === this.lastPose && now - this.sent < 2000) return
    this.sent = now
    this.lastPose = value
    if (room.host) this.receivePosition(this.self, pose)
    else {
      this.store(this.self, pose)
      room.send({ k: 'pose', pose })
    }
  }
  store(id, pose) {
    if (pose) this.poses.set(id, pose)
    else this.poses.delete(id)
  }
  receivePosition(id, pose) {
    const value = cleanPose(this.room.h.network(), pose)
    this.store(id, value)
    this.room.send({ k: 'location', id, pose: value })
  }
  welcome(id) {
    for (const [player, pose] of this.poses) this.room.send({ k: 'location', to: id, id: player, pose })
    if (this.invite) this.room.send({ k: 'outing', to: id, invite: this.invite })
  }
  remove(id) {
    this.poses.delete(id)
    const q = this.invite
    if (!q) return
    if (q.leader === id || this.room.members.length < 2) return this.finish('Ride invitation ended')
    q.in = q.in.filter((player) => player !== id)
    q.ready = q.ready.filter((player) => player !== id)
    if (q.in.length < 2) q.wait = false
    this.announce()
  }
  announce(note) {
    this.room.send({ k: 'outing', invite: this.invite, note })
    this.room.h.update()
    if (note) this.room.h.note(note)
  }
  finish(note) {
    this.invite = null
    this.announce(note)
  }
  request(action, site) {
    const r = this.room
    if (!r.ready || r.pending || r.visitPending) throw Error('Wait for the host to finish syncing')
    const command = { action, serial: this.invite?.serial }
    if (site) Object.assign(command, { id: site.ride.id, index: site.index, price: site.ride.price })
    if (r.host) this.handle(this.self, command)
    else r.send({ k: 'together', command })
  }
  handle(id, cmd) {
    const r = this.room,
      s = r.h.park(),
      net = r.h.network(),
      q = this.invite
    if (cmd?.action === 'invite') {
      const b = net.byId[cmd.id],
        index = cmd.index
      if (q) throw Error('Another ride invitation is open')
      if (r.members.length < 2) throw Error('Invite another player to this room first')
      if (
        !s.open ||
        !Number.isInteger(index) ||
        index < 0 ||
        !b ||
        !active(b) ||
        !goods[b.type].thrill ||
        cmd.price !== b.price
      )
        throw Error('Ride unavailable or price changed')
      const at = queueEntry(net, b, index)
      if (!at || !byGate(net, this.poses.get(id), at)) throw Error('Walk up to the entrance first')
      if (this.ticket(id)?.target || (this.ticket(id) || pocket).wallet < b.price)
        throw Error('Check your wallet and finish your current visit')
      this.invite = {
        serial: ++this.serial,
        id: b.id,
        index,
        price: b.price,
        at,
        name: b.name + (b.stops?.length ? ' · Station ' + (index + 1) : ''),
        leader: id,
        limit: partyLimit(b, index),
        in: [id],
        ready: [id],
        declined: [],
        wait: false,
      }
      this.expires = Date.now() + 180000
    } else {
      if (!q || q.serial !== cmd?.serial) throw Error('That invitation has ended')
      if (cmd.action === 'leave') {
        if (q.leader === id) return this.finish('Ride invitation cancelled')
        q.in = q.in.filter((player) => player !== id)
        q.ready = q.ready.filter((player) => player !== id)
        if (!q.declined.includes(id)) q.declined.push(id)
        if (q.in.length < 2) q.wait = false
      } else if (cmd.action === 'join') {
        if (q.in.includes(id)) return
        if (q.wait || q.in.length >= q.limit) throw Error('This group is full or already queuing')
        if (this.ticket(id)?.target || (this.ticket(id) || pocket).wallet < q.price)
          throw Error('Check your wallet and finish your current visit')
        q.in.push(id)
        q.declined = q.declined.filter((player) => player !== id)
      } else if (cmd.action === 'queue' && q.leader === id && q.in.length >= 2) {
        q.wait = true
        if (id === r.id && !r.h.speed()) r.h.resume()
      } else return
    }
    this.announce()
  }
  // Called from both the animation loop and the background host clock.
  advance(now) {
    const room = this.room
    if (!room.host || !room.ready || !room.h.network) return
    const s = room.h.park(),
      net = room.h.network()
    const q = this.invite
    if (q && now - this.checked >= 100) {
      this.checked = now
      const b = net.byId[q.id],
        at = b && queueEntry(net, b, q.index)
      if (
        !b ||
        !active(b) ||
        !s.open ||
        b.price !== q.price ||
        !at ||
        key(...at) !== key(...q.at) ||
        partyLimit(b, q.index) < q.in.length ||
        q.in.some((id) => this.ticket(id)?.target)
      ) {
        this.finish('Ride or group changed. Invite your friends again.')
      } else if (Date.now() > this.expires) this.finish('Ride invitation expired')
      else {
        const ready = q.in.filter((id) => byGate(net, this.poses.get(id), q.at))
        if (ready.join() !== q.ready.join()) {
          q.ready = ready
          this.announce()
        }
        if (q.wait && ready.length === q.in.length && ready.length >= 2) {
          try {
            if (
              queueParty(
                s,
                net,
                q.in.map((id) => this.owner(id)),
                q,
              )
            ) {
              this.finish()
            }
          } catch (e) {
            this.finish(e.message)
          }
        }
      }
    }
    const stamp = (s.passes || [])
      .filter((p) => p.party)
      .map((p) => p.id + '-' + p.party + '-' + p.train)
      .join(',')
    if (stamp !== this.stamp) {
      this.stamp = stamp
      room.sync()
      room.h.update()
    }
  }
}
