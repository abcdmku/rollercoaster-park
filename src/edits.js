// Only fields changed by a builder travel upstream. Preserve concurrent movement,
// visitor arrivals, operating income and dispatches on the host's simulation.
import { decodePark } from './save.js'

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
  return { ...decodePark(JSON.stringify(next), { s: park, net }), remap }
}
