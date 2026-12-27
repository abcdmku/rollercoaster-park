import test from 'node:test'
import { strict as assert } from 'node:assert'
import { once, EventEmitter } from 'node:events'
import { Coop } from '../src/coop.js'
import { connect, newPark, step } from '../src/park.js'
import { rideParty } from '../src/visit.js'
import { queueEntry } from '../src/operations.js'

// Exercise the real BroadcastChannel transport with independent game states.
// Only the two browser lifecycle hooks need a substitute under Node.
test(
  'three players converge after simultaneous edits, stale builds and a host disconnect',
  { timeout: 5000 },
  async (t) => {
    globalThis.document = { body: { dataset: {} } }
    globalThis.window = { addEventListener() {} }
    const updates = new EventEmitter()
    const rooms = []
    function player(name, host) {
      let park = newPark('free')
      park.name = name
      const send = () => updates.emit('tick')
      const room = new Coop({
        park: () => park,
        speed: () => 0,
        note: send,
        update: send,
        replace: ({ s }) => {
          park = s
          send()
        },
      })
      rooms.push(room)
      room.start(host, rooms[0].code, name)
      return room
    }
    t.after(() => {
      rooms.forEach((room) => room.leave())
      delete globalThis.document
      delete globalThis.window
    })
    const until = async (fn) => {
      while (!fn()) await once(updates, 'tick')
    }
    const host = player('Morgan', true),
      a = player('Ray', false),
      b = player('June', false)
    await until(() => rooms.every((r) => r.ready && r.members.length === 3))
    assert.equal(a.h.park().name, 'Morgan')
    a.edit(() => {
      a.h.park().fee = 7
    })
    b.edit(() => {
      b.h.park().fee = 9
    })
    await until(() => rooms.every((r) => r.revision === 1 && !r.pending))
    assert.ok([7, 9].includes(host.h.park().fee))
    for (const r of rooms) assert.equal(r.h.park().fee, host.h.park().fee)
    b.edit(() => {
      b.h.park().name = 'Joint park'
    })
    await until(() => rooms.every((r) => r.revision === 2))
    for (const r of rooms) assert.equal(r.h.park().name, 'Joint park')
    a.leave('', true)
    await until(() => host.members.length === 2)
    assert.equal(a.h.park().name, 'Ray')
    host.leave()
    await until(() => !b.ready)
    assert.equal(b.h.park().name, 'Joint park')
  },
)

test(
  'a guest can invite the full room, board in four pairs and share the same dispatch across tabs',
  { timeout: 10000 },
  async (t) => {
    globalThis.document = { body: { dataset: {} } }
    globalThis.window = { addEventListener() {} }
    const rooms = []
    t.after(() => {
      for (const room of rooms) room.leave()
      delete globalThis.document
      delete globalThis.window
    })
    for (let i = 0; i < 8; i++) {
      let park = newPark('pine')
      park.people = []
      park.rating = 0
      let net = connect(park)
      const room = new Coop({
        park: () => park,
        network: () => net,
        speed: () => 0,
        note() {},
        update() {},
        replace: (saved) => {
          park = saved.s
          net = saved.net
        },
      })
      rooms.push(room)
      room.start(!i, rooms[0].code, 'Friend ' + i)
    }
    const until = async (condition) => {
      for (let i = 0; i < 500 && !condition(); i++)
        await new Promise((resolve) => setTimeout(resolve, 8))
      assert(condition())
    }
    const [host, leader] = rooms
    await until(() => rooms.every((r) => r.ready && r.members.length === 8))
    const net = host.h.network()
    const ride = net.rides.find((b) => b.name === 'Firebolt')
    const [x, z] = queueEntry(net, ride)
    for (const r of rooms) r.outing.location({ x, z, yaw: 0.5 }, 500, true)
    await until(() =>
      rooms.every((r) => r.outing.friends.every((f) => f.pose?.x === x && f.pose.z === z)),
    )
    leader.outing.request('invite', { ride, index: 0 })
    await until(() => rooms.every((r) => r.outing.invite?.leader === leader.id))
    for (const r of rooms) if (r !== leader) r.outing.request('join')
    await until(() => rooms.every((r) => r.outing.invite?.in.length === 8))
    leader.outing.request('queue')
    await until(() => host.outing.invite?.wait)
    host.outing.advance(1000)
    await until(() => rooms.every((r) => r.h.park().passes?.length === 8))
    ride.running = false
    ride.progress = 0
    const park = host.h.park()
    for (let i = 0; i < 600 && park.passes.some((p) => !p.seated); i++) {
      const before = park.passes.filter((p) => p.seated).length
      step(park, net, 0.1)
      host.outing.advance(1100 + i * 100)
      assert(park.passes.filter((p) => p.seated).length <= before + 1)
    }
    assert(park.passes.every((p) => p.seated))
    await until(() => rooms.every((r) => r.h.park().passes.every((p) => p.seated)))
    const pairs = new Set()
    for (const r of rooms) {
      const s = r.h.park(),
        me = r.outing.ticket(r.id)
      const { partner, row } = rideParty(s, me)
      assert.equal(rideParty(s, partner).partner, me)
      assert.equal(me.spent, ride.price)
      assert.equal(me.train, s.passes[0].train)
      pairs.add(row)
    }
    assert.equal(pairs.size, 4)
  },
)
