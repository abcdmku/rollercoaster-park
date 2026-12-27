// Keep sprite positions independent of the menu order. Regenerate with node scripts/catalogue.mjs.
export const columns = 7
export const catalogue = `
  custom rocket junior wheel carousel drop swing
  tea ship planes orbit lookout burger ice
  drink balloons toilet gift path brick plank
  queue pine oak pink flowers hedge lamp
  bench bin fountain flag rock umbrella picket
  bunting arch lighthouse sailboat hut raise lower
  grass sand water gate timber flume railway
`
  .trim()
  .split(/\s+/)

const rows = Math.ceil(catalogue.length / columns)
export function imageFor(type) {
  const i = catalogue.indexOf(type)
  if (i < 0) return ''
  const x = ((i % columns) * 100) / (columns - 1)
  const y = (Math.floor(i / columns) * 100) / (rows - 1)
  return `<i class="model" aria-hidden="true" style="--sheet:${columns * 100}% ${rows * 100}%;--tile:${x}% ${y}%"></i>`
}
