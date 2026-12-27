import { goods, rng, TAU, key } from './park.js'
import { curveFor } from './coaster.js'

export const extent = 33
const unit = 8,
  cache = new WeakMap()
let warmup
export function invalidateMap(s) {
  cache.delete(s)
  // This runs when the park loads or its layout changes. Print the latest
  // map in spare time so opening the guide or entering a walk is a cache hit.
  // A busy frame or a browser without idle callbacks can still draw on demand.
  if (warmup !== undefined) cancelIdleCallback(warmup)
  warmup = undefined
  if (s.draft || !globalThis.requestIdleCallback) return
  warmup = requestIdleCallback((deadline) => {
    warmup = undefined
    if (deadline.timeRemaining() >= 8) mapBackground(s)
  })
}
// Print a separate illustrated map from the park layout. Paths and platforms
// use exact tile coordinates so the whole illustration doubles as a route picker.
export function mapBackground(s) {
  if (cache.has(s)) return cache.get(s)
  const paper = document.createElement('canvas')
  const size = 2 * extent * unit
  paper.width = paper.height = size
  const ctx = paper.getContext('2d')
  // The paper uses only opaque, integer-aligned rectangles. Stamp directly
  // into one bitmap instead of submitting thousands of tiny canvas draws.
  const image = ctx.createImageData(size, size)
  const pixels = new Uint32Array(image.data.buffer)
  const colors = new Map()
  // Pack the palette in the native byte order used by this Uint32Array.
  const rgba = new Uint8Array([0, 0, 0, 255])
  const word = new Uint32Array(rgba.buffer)
  const random = rng(735),
    ink = '#283533',
    cream = '#fff2ba',
    red = '#db3d29',
    blue = '#2473ac',
    gold = '#ffc626'
  function rect(c, x, y, w = 1, h = 1) {
    let color = colors.get(c)
    if (color === undefined) {
      const rgb = Number.parseInt(c.slice(1), 16)
      rgba[0] = rgb >> 16
      rgba[1] = rgb >> 8
      rgba[2] = rgb
      color = word[0]
      colors.set(c, color)
    }
    x = Math.round(x) + size / 2
    y = Math.round(y) + size / 2
    const left = Math.max(0, x)
    const right = Math.min(size, x + w)
    if (left >= right) return
    const stop = Math.min(size, y + h)
    for (let j = Math.max(0, y); j < stop; j++) {
      const row = j * size
      for (let i = row + left; i < row + right; i++) pixels[i] = color
    }
  }
  function oval(c, x, y, r, h = r) {
    for (let j = -h; j <= h; j++) {
      const d = Math.round(r * Math.sqrt(1 - (j * j) / (h + 0.2) ** 2))
      rect(c, x - d, y + j, 2 * d + 1, 1)
    }
  }
  function line(c, x, y, u, v, d = 1) {
    const n = Math.ceil(Math.max(Math.abs(u - x), Math.abs(v - y))) || 1
    const half = Math.floor(d / 2)
    for (let j = 0; j <= n; j++)
      rect(c, x + ((u - x) * j) / n - half, y + ((v - y) * j) / n - half, d, d)
  }
  rect('#447340', -264, -264, 528, 528)
  for (let x = -32; x <= 32; x++)
    for (let z = -32; z <= 32; z++) {
      const px = x * unit - 4,
        py = z * unit - 4
      const kind = s.land[key(x, z)]?.kind
      if (kind === 'water') {
        rect('#39abc4', px, py, unit, unit)
        rect(random() < 0.4 ? '#99e7de' : '#1a8fb0', px + random() * 4, py + random() * 7, 4)
      } else {
        const sand = kind === 'sand'
        rect(sand ? '#f4cf83' : random() < 0.45 ? '#90c957' : '#93c959', px, py, unit, unit)
        rect(
          sand ? '#d2a565' : random() < 0.5 ? '#74b44d' : '#b3dd65',
          px + random() * 6,
          py + random() * 7,
          2,
        )
      }
    }
  const paths = Object.keys(s.paths).map((k) => k.split(',').map((n) => Number(n) * unit))
  for (const [x, y] of paths) rect('#917046', x - 5, y - 5, 10, 10)
  for (const [x, y] of paths) {
    const id = key(x / unit, y / unit),
      type = s.paths[id]
    const c = { brick: '#db9769', path: '#ffecb0', plank: '#bd783b', queue: '#a6ddee' }[type]
    rect(s.decks?.[id] ? '#bcdece' : c, x - 4, y - 4, 8, 8)
    if (type === 'plank') for (let i = -3; i <= 3; i += 3) rect('#fad17a', x - 4, y + i, 8)
    else if (type === 'queue') rect('#4084b5', x - 1, y - 1, 2, 2)
    else rect('#e3bd7a', x + 1, y + 1, 2)
  }
  for (const b of s.objects) {
    const x = b.x * unit,
      y = b.z * unit
    if (goods[b.type].group !== 'scenery') continue
    const pine = b.type === 'pine',
      pink = b.type === 'pink'
    if (pink || pine || b.type === 'oak') {
      oval('#628b3a', x + 2, y + 1, 5, 3)
      const col = pink ? '#c55470' : pine ? '#14654a' : '#267533'
      const hi = pink ? '#ffa7bb' : pine ? '#369052' : '#57a334'
      if (pine) {
        for (let j = 0; j < 4; j++) rect(j === 3 ? col : hi, x - j - 1, y - 6 + j * 2, j * 2 + 3, 3)
        rect(col, x + 1, y - 4, 2, 6)
      } else {
        oval(col, x, y - 2, 5)
        oval(hi, x - 1, y - 3, 4)
        rect(pink ? '#ffd9c8' : '#a7cf46', x - 3, y - 5, 3, 2)
      }
    } else if (b.type === 'fountain') {
      oval('#586344', x + 1, y + 2, 12)
      oval(cream, x, y, 12)
      oval(blue, x, y, 10)
      oval('#5cd7e6', x, y + 1, 8)
      oval(cream, x, y - 3, 5, 3)
      oval('#208fc7', x, y - 4, 3, 2)
      rect('#ffffff', x - 1, y - 8, 2, 5)
    } else {
      rect('#64933b', x - 3, y - 3, 7, 7)
      rect(b.type === 'flowers' ? red : '#38763c', x - 2, y - 2, 5, 5)
      rect(b.type === 'flowers' ? gold : cream, x - 1, y - 2, 2, 2)
    }
  }
  const rides = s.objects.filter((b) => goods[b.type].group !== 'scenery')
  for (const b of rides) {
    if (!['rocket', 'junior', 'custom'].includes(b.type)) continue
    const curve = curveFor(b),
      points = curve.getPoints(Math.max(120, curve.points.length * 5))
    const a = (b.rot * Math.PI) / 2
    const path = points.map((p) => [
      (b.x + p.x * Math.cos(a) + p.z * Math.sin(a)) * unit,
      (b.z + p.z * Math.cos(a) - p.x * Math.sin(a)) * unit,
    ])
    for (const [d, c] of [
      [6, ink],
      [4, cream],
      [2, b.color || red],
    ]) {
      for (let i = 1; i < path.length; i++) line(c, ...path[i - 1], ...path[i], d)
    }
  }
  for (const b of rides) {
    const type = b.type,
      x = b.x * unit,
      y = b.z * unit,
      c = b.color || red
    if (['rocket', 'junior', 'custom'].includes(type)) continue
    if (type === 'gate') {
      for (const j of [-12, 12]) {
        rect(ink, x + j - 4, y - 9, 9, 15)
        rect(red, x + j - 2, y - 7, 5, 12)
        rect(gold, x + j - 2, y - 5, 3, 3)
      }
      rect(ink, x - 13, y - 9, 27, 7)
      rect('#127c73', x - 12, y - 8, 25, 5)
      rect(gold, x - 8, y - 6, 17)
    } else if (type === 'balloons') {
      for (const [i, k] of [blue, red, gold].entries()) oval(k, x - 3 + 3 * i, y - (i % 2) * 4, 3, 4)
    } else if (goods[type].group === 'shops') {
      const roof =
        { gift: '#9849a4', burger: red, ice: '#e83e89', drink: '#10916f', toilet: blue }[type] || red
      rect('#59863e', x - 9, y - 8, 22, 20)
      rect(ink, x - 11, y - 11, 22, 21)
      rect(cream, x - 9, y - 9, 18, 17)
      rect(roof, x - 10, y - 9, 20, 9)
      rect(cream, x - 8, y - 8, 16, 2)
      rect(ink, x - 6, y + 1, 12, 5)
      for (let i = 0; i < 5; i++) rect(i % 2 ? cream : roof, x - 10 + i * 4, y - 2, 4, 5)
    } else if (type === 'wheel') {
      oval('#658343', x, y + 10, 18, 5)
      oval(ink, x, y - 6, 18)
      oval(cream, x, y - 6, 16)
      oval('#8ac796', x, y - 6, 14)
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12,
          u = x + 17 * Math.cos(a),
          v = y - 6 + 17 * Math.sin(a)
        line(blue, x, y - 6, u, v, 2)
        oval(ink, u, v, 3)
        oval([red, gold, blue][i % 3], u, v, 2)
      }
      for (const j of [-1, 1]) line(ink, x, y - 6, x + 9 * j, y + 13, 3)
      oval(red, x, y - 6, 5)
      oval(gold, x, y - 6, 3)
    } else if (type === 'drop' || type === 'lookout') {
      oval(ink, x, y + 7, 10, 5)
      rect(ink, x - 5, y - 20, 11, 28)
      rect(c, x - 3, y - 20, 7, 28)
      for (let i = 0; i < 5; i++) rect(gold, x - 4, y - 16 + i * 5, 9, 2)
      oval(ink, x, y - 18, 10, 5)
      oval(c, x, y - 19, 8, 3)
    } else if (type === 'ship' || type === 'orbit') {
      for (let j of [-1, 1]) line(ink, x, y - 15, x + j * 15, y + 12, 3)
      oval(ink, x, y + 3, 21, 7)
      oval(c, x, y + 2, 18, 6)
      rect(gold, x - 18, y, 37, 2)
      oval(gold, x, y - 15, 5)
    } else {
      oval('#578037', x + 2, y + 2, 20, 15)
      oval(ink, x, y - 1, 20, 16)
      oval(c, x, y - 2, 18, 14)
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8
        line(cream, x, y - 6, x + 16 * Math.cos(a), y - 2 + 12 * Math.sin(a), 4)
      }
      oval(ink, x, y - 6, 6)
      oval(gold, x, y - 7, 4)
      rect(ink, x, y - 22, 2, 13)
      rect(red, x + 2, y - 23, 9, 5)
    }
  }
  ctx.putImageData(image, 0, 0)
  cache.set(s, paper)
  return paper
}
