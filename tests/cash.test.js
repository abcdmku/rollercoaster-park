import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DAY,
  admit,
  build,
  connect,
  goods,
  monthlyUpkeep,
  newPark,
  step,
  upkeep,
  watchCash,
  wages,
} from '../src/park.js'
import { cashText } from '../src/cashLabels.js'
import { changeDraft } from '../src/build.js'
import { defaultPiece } from '../src/track.js'
import { transactVisit } from '../src/visit.js'

function fixture(mode = 'pine') {
  const s = newPark(mode)
  const receipts = []
  s.people = []
  s.rating = 0
  const net = connect(s)
  watchCash(s, (receipt) => receipts.push(receipt))
  return { s, net, receipts }
}

test('ticket receipts use the boarding platform and the actual charge', () => {
  const { s, net, receipts } = fixture('valley')
  const b = net.rides.find((ride) => ride.stops?.length)
  const p = { wallet: 0, visits: 0, spent: 0, board: 1, thrill: 10, happy: 70 }
  assert.equal(admit(s, p, b, goods[b.type]), false)
  assert.equal(receipts.length, 0)
  p.wallet = 40
  p.voucher = b.id
  assert.ok(admit(s, p, b, goods[b.type]))
  assert.equal(receipts.length, 0)
  const cash = s.cash
  assert.ok(admit(s, p, b, goods[b.type]))
  assert.equal(receipts.length, 1)
  const { x, z, amount, kind } = receipts[0]
  assert.deepEqual([x, z], b.stops[0].ports.in.slice(0, 2))
  assert.equal(kind, 'ticket')
  assert.equal(amount, s.cash - cash)
  assert.equal(amount, b.price)
})

test('a player pays on boarding, and taking a snapshot never replays receipts', () => {
  const { s, net, receipts } = fixture()
  const b = net.rides.find((r) => r.type === 'wheel')
  // Wait at the platform. Partway through a run it would finish that first.
  Object.assign(b, { running: false, progress: 0 })
  transactVisit(s, net, 'solo', { kind: 'queue', id: b.id, index: 0, price: b.price })
  assert.equal(receipts.length, 0)
  step(s, net, 0.1)
  assert.equal(receipts.length, 0, 'walking to the gate is free')
  for (let i = 0; i < 30 && !s.passes[0].seated; i++) step(s, net, 0.1)
  assert(s.passes[0].seated)
  assert.equal(receipts.length, 1)
  assert.equal(receipts[0].amount, b.price)
  const saved = JSON.stringify(s)
  assert.doesNotMatch(saved, /"receipts"/)
  assert.doesNotThrow(() => structuredClone(s))
  assert.equal(receipts.length, 1)
})

test('shop amounts show net proceeds, including a loss on a free meal', () => {
  const { s, receipts } = fixture()
  const b = s.objects.find((o) => o.type === 'burger')
  const p = { wallet: 30, happy: 60, visits: 0, spent: 0 }
  for (const voucher of [0, b.id]) {
    const before = s.cash
    p.voucher = voucher
    admit(s, p, b, goods[b.type])
    assert.equal(receipts.at(-1).amount, s.cash - before)
  }
  assert.deepEqual(
    receipts.map((r) => r.amount),
    [3, -2],
  )
})

test('only open park facilities show their own share of the daily bill', () => {
  const { s, net, receipts } = fixture()
  s.open = false
  s.time = DAY - 0.05
  const [closed, open] = net.rides
  closed.open = false
  const bill = Math.ceil((upkeep(s) + wages(s) + s.debt * 0.015) / 30)
  assert.equal(receipts.length, 0, 'opening finances must be read only')
  const before = s.cash
  step(s, net, 0.1)
  assert.equal(before - s.cash, bill)
  assert.equal(
    receipts.some((r) => r.id === closed.id),
    false,
  )
  assert.equal(receipts.find((r) => r.id === open.id).amount, -monthlyUpkeep(open) / 30)
  const count = receipts.length
  step(s, net, 0.1)
  assert.equal(receipts.length, count)
})

test('build costs and demolition refunds match posted cash and ignore failed placements', () => {
  const { s, receipts } = fixture('free')
  s.mode = 'pine'
  const cost = build(s, connect(s), 'wheel', 0, 0)
  assert.throws(() => build(s, connect(s), 'wheel', 0, 0))
  const refund = -build(s, connect(s), 'remove', 0, 0)
  assert.deepEqual(
    receipts.map((r) => r.amount),
    [-cost, refund],
  )
  const station = { family: 'custom', x: 0, z: 0, base: 0, dir: 0, size: 4, pieces: [] }
  const net = connect(s)
  const setup = changeDraft(s, net, station)
  const extension = changeDraft(s, net, { ...station, pieces: [defaultPiece()] })
  changeDraft(s, net, null)
  assert.deepEqual(
    receipts.slice(2).map((r) => r.amount),
    [setup, extension, -setup - extension],
  )
  s.mode = 'free'
  build(s, connect(s), 'wheel', 0, 0)
  assert.equal(receipts.length, 5)
})

test('labels keep signs, thousands separators, and cents for prorated costs', () => {
  assert.equal(cashText(-5400), '-$5,400')
  assert.equal(cashText(16), '+$16')
  assert.equal(cashText(-71 / 30), '-$2.37')
  assert.equal(cashText(-3 / 30), '-$0.10')
})
