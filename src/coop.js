import { applyEdit, makeEdit } from './edits.js'
import { decodePark } from './save.js'
import { goods } from './park.js'
import { Outing } from './outing.js'
import { gameId } from './identity.js'

function token(n) {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => a[x % a.length]).join('')
}

// Ride meshes, animation callbacks and speed profiles all belong to the live
// building object. Keep those bindings across validated snapshots, including
// construction elsewhere in the park. Rebuilt tracks can keep their old ID.
function sameBuilding(a, b) {
  if (!a || a.type !== b.type || a.x !== b.x || a.z !== b.z || a.rot !== b.rot) return false
  if (
    a.color !== b.color ||
    a.carColor !== b.carColor ||
    a.cars !== b.cars ||
    a.trainCount !== b.trainCount
  )
    return false
  if (a.ports !== b.ports && JSON.stringify(a.ports) !== JSON.stringify(b.ports)) return false
  if (b.type !== 'custom') return true
  return (
    JSON.stringify(a.blueprint ?? a.points) === JSON.stringify(b.blueprint ?? b.points) &&
    JSON.stringify(a.stops?.map((st) => st.ports)) === JSON.stringify(b.stops?.map((st) => st.ports))
  )
}

function replaceFields(live, incoming) {
  // Authoritative state also removes expired flags and former passes.
  for (const k of Object.keys(live)) if (!Object.hasOwn(incoming, k)) delete live[k]
  return Object.assign(live, incoming)
}

function retainBuildings(current, before, { s, net }) {
  let unchanged =
    net.links === before.links &&
    !Object.hasOwn(s, '__proto__') &&
    current.objects.length === s.objects.length &&
    JSON.stringify(current.draft) === JSON.stringify(s.draft)
  for (const [i, b] of s.objects.entries()) {
    const live = before.byId[b.id]
    if (!sameBuilding(live, b) || Object.hasOwn(b, '__proto__')) {
      unchanged = false
      continue
    }
    if (current.objects[i] !== live) unchanged = false
    // Decorative batches have no per-object animation or picking bindings.
    if (goods[b.type].group === 'scenery') continue
    s.objects[i] = net.byId[b.id] = replaceFields(live, b)
    // Secondary stops are already shared by live.stops and the station maps.
    for (const map of [net.trails, net.approaches, net.queuesBack]) {
      if (!map.has(b)) continue
      map.set(live, map.get(b))
      map.delete(b)
    }
  }
  for (const index of [net.occupied, net.below, net.ports, net.queueOwner, net.rides, net.places]) {
    for (const k of Object.keys(index)) index[k] = net.byId[index[k].id]
  }
  return unchanged
}

export class Coop {
  constructor(hooks) {
    this.h = hooks
    this.outing = new Outing(this)
    this.lan = document.body.dataset.network === 'lan'
    this.name = 'Builder ' + token(3)
    this.code = ''
    this.id = ''
    this.members = []
    this.history = []
    this.receipts = []
    window.addEventListener('pagehide', () => this.leave())
  }
  get guest() {
    return !!this.code && !this.host
  }
  start(host, code, name) {
    if (this.code) return
    code = host ? token(6) : code.trim().toUpperCase()
    if (!/^[A-Z2-9]{6}$/.test(code)) throw Error('Enter the six-character room code')
    this.name = name.trim().slice(0, 18) || this.name
    this.code = code
    this.host = host
    this.ready = false
    this.leader = ''
    this.pending = false
    this.revision = 0
    this.history = []
    this.members = []
    this.seen = new Map()
    this.last = Date.now()
    this.id = token(18)
    this.beforeJoin = host ? null : { state: JSON.stringify(this.h.park()), speed: this.h.speed() }
    try {
      if (this.lan) {
        const ws = (this.ws = new WebSocket('ws://' + location.host + '/coop'))
        ws.onopen = () => ws.send(JSON.stringify({ k: host ? 'host' : 'join', code }))
        ws.onmessage = (e) => {
          if (this.ws === ws) this.receive(JSON.parse(e.data))
        }
        ws.onclose = (e) => {
          if (this.ws === ws) this.leave(e.reason || 'Connection lost')
        }
      } else {
        const bc = (this.bc = new BroadcastChannel(gameId + '.2.' + code))
        bc.onmessage = (e) => {
          if (this.bc === bc) this.receive(e.data)
        }
        this.connected()
      }
      this.timer = setInterval(() => this.tick(), 1250)
      this.h.update()
    } catch (e) {
      this.leave()
      throw Error('Could not start co-op here. Use the bundled LAN server.')
    }
  }
  connected() {
    if (this.host) {
      this.ready = true
      this.members = [{ id: this.id, name: this.name, slot: 0 }]
    } else this.send({ k: 'hello', name: this.name })
    this.h.update()
  }
  send(data) {
    const packet = { ...data, from: this.id }
    if (this.bc) this.bc.postMessage(packet)
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(packet))
  }
  leave(reason, restore = false) {
    if (!this.code) return
    this.send({ k: this.host ? 'end' : 'leave' })
    this.h.endVisits?.(this.guest ? this.id : 'solo')
    this.visitPending = false
    clearInterval(this.timer)
    this.bc?.close()
    this.ws?.close()
    this.ws = this.bc = null
    this.code = ''
    this.receipts.length = 0
    this.outing.reset()
    this.ready = this.host = this.pending = false
    this.members = []
    if (restore && this.beforeJoin) {
      const { state, speed } = this.beforeJoin
      this.h.replace(decodePark(state), speed, { first: true })
    }
    this.beforeJoin = null
    this.h.update()
    if (reason) this.h.note(reason)
  }
  roster() {
    this.send({ k: 'roster', members: this.members })
    this.h.update()
  }
  tick() {
    if ((!this.ready || this.guest) && Date.now() - this.last > (this.ready ? 30000 : 7000)) {
      this.leave(this.ready ? 'Host disconnected' : 'Room not found. Check the code and connection.')
      return
    }
    if (!this.ready) return
    if (this.guest) this.send({ k: 'alive' })
    else {
      for (const [id, time] of this.seen) if (Date.now() - time > 35000) this.remove(id)
      if (this.members.length > 1) {
        if (this.h.speed()) this.sync()
        else this.send({ k: 'clock' })
      }
    }
  }
  sync(extra = {}) {
    if (this.host && this.ready)
      this.send({
        k: 'state',
        revision: this.revision,
        speed: this.h.speed(),
        park: extra.park ?? JSON.stringify(this.h.park()),
        receipts: extra.to ? [] : this.receipts.splice(0),
        ...extra,
      })
  }
  remove(id) {
    this.seen.delete(id)
    const person = this.members.find((p) => p.id === id)
    if (!person) return
    this.members = this.members.filter((p) => p !== person)
    this.outing.remove(id)
    if (this.h.dropPass?.(id)) this.sync()
    this.roster()
    this.h.note(person.name + ' left the park')
  }
  chat(text) {
    const line = text.trim().slice(0, 120)
    if (!line || !this.ready) return
    if (this.host) this.publish(this.name, line)
    else this.send({ k: 'chat', text: line })
  }
  publish(name, text) {
    this.send({ k: 'chat', name, text })
    this.hear(name, text)
  }
  hear(name, text) {
    this.history = [...this.history, { name, text }].slice(-6)
    this.h.update()
    this.h.note(name + ' · ' + text)
  }
  replace(saved, speed, options) {
    const before = !options.first && this.h.network?.()
    const unchanged = before && retainBuildings(this.h.park(), before, saved)
    const correction = !!(options.correction && unchanged)
    // The renderer and its cached scenery still reference this park on clock updates.
    if (correction) saved.s = replaceFields(this.h.park(), saved.s)
    this.h.replace(saved, speed, { ...options, correction })
  }
  receive(m) {
    if (!this.code || m.from === this.id || (m.to && m.to !== this.id)) return
    if (m.k === 'ready' && this.ws) {
      this.id = m.id
      this.connected()
      return
    }
    if (this.host) {
      if (!this.ready) return
      const peer = this.members.find((p) => p.id === m.from)
      if (m.k === 'hello') {
        if (!peer && this.members.length >= 8) {
          this.send({ k: 'end', to: m.from })
          return
        }
        const name = String(m.name).slice(0, 18)
        if (typeof m.from !== 'string' || !/^[a-zA-Z0-9-]{1,50}$/.test(m.from) || m.from === 'solo')
          return
        if (!peer) {
          let slot = 1
          while (this.members.some((p) => p.slot === slot)) slot++
          this.members.push({ name, id: m.from, slot })
        }
        this.seen.set(m.from, Date.now())
        this.roster()
        this.sync({ to: m.from })
        this.outing.welcome(m.from)
        this.h.note(name + ' joined the park')
        return
      }
      if (!peer) return
      this.seen.set(peer.id, Date.now())
      if (m.k === 'leave') this.remove(peer.id)
      if (m.k === 'pose') return this.outing.receivePosition(peer.id, m.pose)
      if (m.k === 'together') {
        try {
          this.outing.handle(peer.id, m.command)
        } catch (e) {
          this.send({ k: 'outing', to: peer.id, invite: this.outing.invite, note: e.message })
        }
        return
      }
      if (m.k === 'chat') this.publish(peer.name, String(m.text).slice(0, 120))
      if (m.k === 'visit') {
        try {
          this.h.visit(peer.id, m.request)
          this.sync({ visitor: peer.id })
          this.h.update()
        } catch (e) {
          this.sync({ to: peer.id, visitor: peer.id, visitError: e.message })
        }
      }
      if (m.k === 'edit') {
        try {
          if (m.revision !== this.revision) throw Error()
          const saved = applyEdit(this.h.park(), m.edit, this.h.network?.())
          this.replace(saved, this.h.speed(), {})
          this.revision++
          this.sync({ author: peer.id, remap: saved.remap })
        } catch {
          this.sync({ to: peer.id, rejected: true })
        }
      }
      return
    }
    if (m.k === 'roster' && m.members?.some((p) => p.id === this.id)) {
      if (this.ready && this.leader !== m.from) return
      this.leader = m.from
      this.members = m.members
      for (const id of this.outing.poses.keys())
        if (!this.members.some((p) => p.id === id)) this.outing.poses.delete(id)
      this.h.update()
    }
    if (m.k === 'end' && !this.ready) return this.leave('Could not join the room')
    if (m.from !== this.leader) return
    this.last = Date.now()
    if (m.k === 'end') return this.leave('Host closed the room. Continuing offline.')
    if (m.k === 'location' && m.id !== this.id) return this.outing.store(m.id, m.pose)
    if (m.k === 'outing') {
      this.outing.invite = m.invite
      this.h.update()
      if (m.note) this.h.note(m.note)
      return
    }
    if (m.k === 'chat' && m.name) this.hear(m.name, m.text)
    if (m.k === 'state') {
      const own = m.author === this.id
      if (this.pending && !own && !m.rejected) return
      if (m.revision < this.revision) return
      try {
        const first = !this.ready
        const correction = this.ready && !m.rejected && m.revision === this.revision
        const previous = !first && { s: this.h.park(), net: this.h.network?.() }
        const saved = decodePark(m.park, previous)
        if (m.visitor === this.id) this.visitPending = false
        this.replace(saved, m.speed, { first, correction, own, remap: own ? m.remap : null })
        if (!first && Array.isArray(m.receipts))
          for (const receipt of m.receipts) this.h.receipt?.(receipt)
        this.ready = true
        this.pending = false
        this.revision = m.revision
        if (first) this.h.update()
        if (m.visitError) this.h.note(m.visitError, true)
        if (m.rejected) this.h.note('Another change came first. Check the park and try again.')
      } catch (e) {
        console.error(e)
        this.leave('Could not read the shared park')
      }
    }
  }
  visit(request) {
    if (!this.guest) return this.h.visit('solo', request)
    if (!this.ready || this.pending || this.visitPending) throw Error('Waiting for the host')
    this.visitPending = true
    this.send({ k: 'visit', request })
    this.h.update()
  }
  edit(action) {
    if (!this.ready) return action()
    const code = this.code,
      old = JSON.stringify(this.h.park()),
      speed = this.h.speed()
    action()
    if (!this.ready || this.code !== code) return
    const changed = JSON.stringify(this.h.park())
    if (old === changed) {
      if (speed !== this.h.speed() && this.host) this.sync({ park: changed })
      return
    }
    if (this.host) {
      this.revision++
      this.sync({ park: changed })
      return
    }
    if (this.pending) {
      this.replace(decodePark(old), speed, { own: true })
      throw Error('Waiting for the host. Try the last step again.')
    }
    this.pending = true
    this.send({
      k: 'edit',
      revision: this.revision,
      edit: makeEdit(JSON.parse(old), JSON.parse(changed)),
    })
  }
}
