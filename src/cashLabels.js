import { V } from './kit.js'
import { money } from './park.js'

export function cashText(amount) {
  const cents = Math.round(Math.abs(amount) * 100)
  return (
    (amount < 0 ? '-' : '+') +
    money(Math.floor(cents / 100)) +
    (cents % 100 ? '.' + String(cents % 100).padStart(2, '0') : '')
  )
}

// A short-lived screen overlay. Only the anchor lives in park coordinates,
// so rotating and zooming never change the size of the type.
export class CashLabels {
  constructor(layer, enabled) {
    this.layer = layer
    this.enabled = enabled
    this.items = []
    this.point = V()
  }
  clear() {
    this.layer.replaceChildren()
    this.items.length = 0
  }
  add(receipt, now = performance.now()) {
    if (!this.enabled || !receipt) return
    const { x, z, level, kind, amount, id } = receipt
    if (![x, z, level, amount].every(Number.isFinite) || !amount) return
    // Coalesce passengers boarding together, never cancel a cost against a sale.
    const recent = this.items.findLast(
      (item) =>
        item.id === id &&
        item.kind === kind &&
        item.x === x &&
        item.z === z &&
        item.amount * amount > 0 &&
        now - item.start < 720,
    )
    if (recent) {
      recent.amount += amount
      recent.label.textContent = cashText(recent.amount)
      return
    }
    if (this.items.length === 48) this.items.shift().label.remove()
    const label = document.createElement('span')
    label.className = amount > 0 ? 'income' : 'expense'
    label.textContent = cashText(amount)
    label.hidden = true
    this.layer.append(label)
    // A single day-end bill can cover the entire park. Spread its labels
    // across a short interval so the view doesn't flash red all at once.
    const delay = kind === 'upkeep' ? (id % 10) * 160 : 0
    this.items.push({ ...receipt, start: now + delay, label })
  }
  draw(view, now, reduced) {
    if (!this.items.length) return
    if (!this.enabled || view.walk || view.riding) return this.clear()
    const placed = []
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i],
        { label, x, z, level, track } = item
      const age = now - item.start
      if (age < 0) continue
      const duration = item.kind === 'upkeep' ? 1350 : 1750
      if (age >= duration) {
        label.remove()
        this.items.splice(i, 1)
        continue
      }
      const floor = view.cut ? level : Math.max(level, item.surface)
      const p = this.point.set(x, floor + 1.55, z).project(view.cam)
      label.hidden =
        (view.cut && !track) || Math.abs(p.z) > 1 || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.15
      if (label.hidden) continue
      const left = Math.round(((1 + p.x) * view.w) / 2)
      const lift = reduced ? 0 : 39 * (1 - (1 - age / duration) ** 2)
      let top = Math.round(((1 - p.y) * view.h) / 2 - 23 - lift)
      // Stack nearby amounts without pushing them sideways onto a different ride.
      const width = label.textContent.length * 5 + 3
      for (const other of placed) {
        if (Math.abs(other.left - left) < other.width + width && Math.abs(other.top - top) < 22)
          top = other.top - 22
      }
      placed.push({ left, top, width })
      label.style.transform = 'translate(' + left + 'px,' + top + 'px)'
      label.style.opacity = Math.min(1, (duration - age) / 350)
    }
  }
}
