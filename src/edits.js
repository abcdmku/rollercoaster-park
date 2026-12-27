// Only fields changed by a builder travel upstream. Preserve concurrent movement,
// visitor arrivals, operating income and dispatches on the host's simulation.
import { decodePark } from './save.js'
import { gateError, stations } from './build.js'
import { goods, key } from './park.js'

const fields = [
  'name',
  'open',
  'fee',
  'debt',
  'ads',
  'paths',
  'land',
  'decks',
  'draft',
  'lab',
  'campaign',
  'litter',
]
const money = ['cash', 'today', 'expenses']
const equal = (x, y) => JSON.stringify(x) === JSON.stringify(y)
const record = (values) => new Map(values.map((value) => [value.id, value]))
const conflict = () => {
  throw Error('Park changed. Try that action again.')
}
function differences(a, b, keys) {
  const changed = {}
  for (const k of keys) if (!equal(a[k], b[k])) changed[k] = b[k] ?? null
  return changed
}
function entities(before, after, staff) {
  const previous = record(before),
    updates = []
  for (const entity of after) {
    const old = previous.get(entity.id)
    previous.delete(entity.id)
    if (staff && !entity.job) continue
    if (!old) updates.push({ add: entity })
    else if (!equal(old, entity)) {
      const changes = differences(
        old,
        entity,
        staff
          ? ['patrol', 'name', 'service', 'route', 'u']
          : new Set([...Object.keys(old), ...Object.keys(entity)]),
      )
      if (Object.keys(changes).length) updates.push({ id: old.id, changes })
    }
  }
  for (const value of previous.values())
    if (!staff || value.job) updates.push({ id: value.id, remove: true })
  return updates
}
export function makeEdit(before, after) {
  return {
    fields: differences(before, after, fields),
    amounts: money.map((k) => after[k] - before[k]),
    objects: entities(before.objects, after.objects, false),
    staff: entities(before.people, after.people, true),
    entry: equal(before.log, after.log) ? null : after.log[0],
  }
}

// Loading an old park can leave obsolete gates awaiting repair. Live builders
// must use today's placement rules, even if their local simulation is stale.
function checkRideEdits(park, before, next, saved) {
  const layoutChanged = next.paths !== park.paths || next.land !== park.land || next.decks !== park.decks
  for (const proposed of next.objects) {
    if (!goods[proposed.type].thrill) continue
    const old = before ? before.byId[proposed.id] : park.objects.find((b) => b.id === proposed.id)
    if (old === proposed && !layoutChanged) continue
    const b = saved.net.byId[proposed.id]
    // Losing a path closes the ride normally. Only reject an explicit attempt
    // to open a ride that the host's reconstructed network cannot serve.
    if (proposed.open && !old?.open && !b.access) conflict()
    for (const [i, stop] of stations(b).entries()) {
      const was = i ? old?.stops?.[i - 1] : old
      for (const side of ['in', 'out']) {
        const gate = stop.ports[side]
        if (!gate) continue
        const k = key(...gate)
        if (
          equal(gate, was?.ports?.[side]) &&
          next.paths[k] === park.paths[k] &&
          equal(next.land[k], park.land[k]) &&
          equal(next.decks?.[k], park.decks?.[k])
        )
          continue
        if (before?.queueOwner[k] && !before.trails.get(was)?.some((at) => key(...at) === k)) conflict()
        if ((next.paths[k] === 'queue') !== (side === 'in')) conflict()
        if (gateError(saved.s, saved.net, b, side, gate[0], gate[1], i)) conflict()
      }
    }
  }
}
export function applyEdit(park, edit, net) {
  // Only replace changed entries here. The final validation round-trip
  // already materializes a completely independent park, including guests.
  const next = { ...park }
  for (const k of fields) if (Object.hasOwn(edit.fields, k)) next[k] = edit.fields[k]
  money.forEach((k, i) => {
    if (!Number.isFinite(edit.amounts[i])) conflict()
    next[k] += edit.amounts[i]
  })
  if (next.mode !== 'free' && next.cash < 0 && edit.amounts[0] < 0) conflict()
  const remap = []
  for (const [target, edits] of [
    ['objects', edit.objects],
    ['people', edit.staff],
  ]) {
    if (Array.isArray(edits) && !edits.length) continue
    const data = record(next[target])
    for (const { id, add, remove, changes } of edits) {
      if (add) {
        if (target === 'people' && !add.job) conflict()
        let key = add.id
        if (data.has(key) && target === 'objects') conflict()
        if (
          data.has(key) ||
          next.people.some((p) => p.id === key) ||
          next.objects.some((o) => o.id === key) ||
          next.passes?.some((p) => p.id === key)
        ) {
          key = next.next++
          remap.push([add.id, key])
        }
        next.next = Math.max(next.next, key + 1)
        data.set(key, { ...add, id: key })
      } else {
        const obj = data.get(id)
        if (!obj || (target === 'people' && !obj.job)) conflict()
        if (remove) data.delete(id)
        else data.set(id, { ...obj, ...changes, id })
      }
    }
    next[target] = Array.from(data.values())
  }
  if (edit.entry) next.log = [edit.entry, ...next.log].slice(0, 40)
  const saved = decodePark(JSON.stringify(next), { s: park, net })
  checkRideEdits(park, net, next, saved)
  return { ...saved, remap }
}
