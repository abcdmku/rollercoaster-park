import { T, lit } from './kit.js'
import { rng } from './park.js'
import { surface } from './lighting.js'

// The two off-diagonal quadrants are the paths that collect rain. Gutters
// keep the adjacent materials out of the filtered samples on distant tiles.
const tile = 64,
  size = 4 * tile,
  pad = 4,
  span = tile - 2 * pad
const surfaceTiles = {
  grass: [0, 1, 4, 5],
  path: [2, 3, 6, 7],
  queue: [8],
  brick: [9],
  plank: [12, 13],
  sand: [10, 11, 14],
}
const earth = 15

// These are linear tints multiplied by the terrain's vertex colours. Paint
// in small groups of related pixels so the details survive minification.
export function pavingPixels() {
  const data = new Uint8Array(size * size * 4)
  const random = rng(2028)
  const int = (n) => Math.floor(random() * n)
  const pick = (choices) => choices[int(choices.length)]
  const pixels = new Uint32Array(span * span)
  function dot(x, y, ink) {
    pixels[((y + span) % span) * span + ((x + span) % span)] = ink
  }
  function line(x, y, width, ink) {
    for (let i = 0; i < width; i++) dot(x + i, y, ink)
  }
  function stamp(x, y, rows, palette) {
    for (let j = 0; j < rows.length; j++)
      for (let i = 0; i < rows[j].length; i++) {
        const ink = palette[rows[j][i]]
        if (ink) dot(x + i, y + j, ink)
      }
  }
  function paint(id, draw) {
    draw()
    const ox = (id % 4) * tile,
      oy = (id >> 2) * tile
    for (let y = 0; y < tile; y++)
      for (let x = 0; x < tile; x++) {
        const c = pixels[((y + span - pad) % span) * span + ((x + span - pad) % span)]
        const i = ((oy + y) * size + ox + x) * 4
        data[i] = c >> 16
        data[i + 1] = c >> 8
        data[i + 2] = c
        data[i + 3] = 255
      }
  }

  const blades = [
    ['..3...', '2.23.3', '.2122.', '..11..'],
    ['.3..3', '..23.', '.2122', '..11.'],
    ['3...3', '22.2.', '.112.'],
  ]
  function lawn() {
    pixels.fill(0xd5dfc7)
    for (let i = 0; i < 48; i++) {
      const x = int(span),
        y = int(span)
      const c = pick([0xc1d0bc, 0xbed3cc, 0xeeeabf, 0xe3e6c3])
      line(x + 1, y, 3 + int(6), c)
      line(x - 1, y + 1, 7 + int(6), c)
      line(x + 1, y + 2, 4 + int(6), c)
    }
    for (let i = 0; i < 66; i++) {
      const x = int(span),
        y = int(span)
      line(x, y, 2 + int(3), pick([0xacc6b9, 0xc0d0b8, 0xe7edc9]))
      line(x + 2, y - 1, 2, 0xf7f1bc)
    }
    for (let y = 0; y < span; y += 14)
      for (let x = 0; x < span; x += 14)
        stamp(x + int(10), y + int(10), pick(blades), [0, 0x718e8a, 0xabc293, 0xfff8a4])
  }

  // Warm dressed stone or smaller fired bricks in a running bond.
  function pavers(brick) {
    const w = brick ? 14 : 28,
      h = brick ? 7 : 14
    const faces = brick
      ? [0xe5b3a3, 0xd99285, 0xefa675, 0xc27d67, 0xe5b79a]
      : [0xe9e2d4, 0xe5e3e3, 0xe1d9d3, 0xebe9dd, 0xf1ede3]
    for (let y = 0, row = 0; y < span; y += h, row++)
      for (let x = (row % 2) * (w / 2); x < span; x += w) {
        // Split blocks continue across a tile boundary, even when the two
        // tiles select different variations of the stone.
        const base = x + w > span ? faces[row % faces.length] : pick(faces)
        for (let j = 0; j < h; j++)
          for (let i = 0; i < w; i++) {
            const seam = i === 0 || j === 0 || ((i === 1 || i === w - 1) && (j === 1 || j === h - 1))
            if (seam) dot(x + i, y + j, brick ? 0xf6ffff : 0x898486)
            else if (j === h - 1 || i === w - 1) dot(x + i, y + j, brick ? 0x996867 : 0xb5a69e)
            else if (j === 1 || i === 1) dot(x + i, y + j, brick ? 0xfff2d5 : 0xfffff0)
            else dot(x + i, y + j, base)
          }
        // Worn edges, small pits and short pale mineral veins.
        if (brick && int(3)) continue
        const chip = x + 3 + int(w - 7)
        line(chip, y + 1, 2, brick ? 0xbb8771 : 0xbab0a5)
        line(chip + 1, y + 2, 2, 0xfff8eb)
        const k = x + 3 + int(w - 8),
          l = y + 3 + int(h - 6)
        line(k, l, 2, brick ? 0xbd826b : 0xb9b0a0)
        dot(k + 1, l + 1, 0xfff4d9)
        if (!brick) {
          const a = x + 3 + int(12),
            b = y + 4 + int(5)
          line(a, b, 4, 0xeeeadd)
          line(a + 4, b - 1, 6, 0xf9eedb)
          line(a + 6, b, 3, 0xd9cbbd)
        }
      }
  }

  function ceramics() {
    for (let y = 0; y < span; y += 14)
      for (let x = 0; x < span; x += 14) {
        const face = pick([0xd3e3eb, 0xe1eeee, 0xbacfe3])
        for (let j = 0; j < 14; j++) {
          line(x, y + j, 14, 0x627582)
          if (j === 0) continue
          line(x + 1, y + j, 13, 0xfdffff)
          if (j === 1) continue
          line(x + 2, y + j, 12, 0x96b5c3)
          if (j < 13) line(x + 2, y + j, 11, face)
        }
        if ((x + y) % 28 === 0)
          stamp(
            x + 4,
            y + 4,
            ['...1...', '..121..', '.12231.', '1222331', '.12331.', '..131..', '...1...'],
            [0, 0x526579, 0xfff7ac, 0xf4c978],
          )
      }
  }

  function boardwalk() {
    for (let i = 0; i < 5; i++) {
      const y = Math.floor((i * span) / 5),
        h = Math.floor(((i + 1) * span) / 5) - y
      const face = pick([0xe9c5a5, 0xe7d7bc, 0xffe2bd, 0xeac8aa])
      line(0, y, span, 0x593737)
      line(0, y + 1, span, 0xfff3c9)
      for (let j = 2; j < h - 1; j++) line(0, y + j, span, face)
      line(0, y + h - 1, span, 0x91564b)
      for (let j = 0; j < 9; j++) {
        const x = int(span),
          v = y + 3 + int(h - 6)
        line(x, v, 3 + int(11), pick([0xc79c85, 0xd1a388, 0xffe4c0]))
        line(x + 3, v - 1, 6, 0xfce3c4)
      }
      if (int(2))
        stamp(10 + int(26), y + 4, ['..222..', '2111122', '..333..'], [0, 0x88533c, 0xd1a075, 0xf9daa6])
      for (let j = 1; j < h; j++) {
        dot(0, y + j, 0x704934)
        dot(1, y + j, 0xffe8bf)
      }
      for (const x of [5, 49])
        stamp(x, y + 4, ['12', '33', '44'], [0, 0xc6e7fc, 0x7d94ac, 0x483e41, 0xffedcc])
    }
  }

  function sand() {
    pixels.fill(0xece5db)
    for (let i = 0; i < 54; i++) {
      const x = int(span),
        y = int(span)
      line(x, y, 4 + int(7), 0xdbcdbe)
      line(x + 4, y - 1, 3 + int(7), 0xfff8d9)
      line(x - 1, y + 1, 3, 0xe5d4c0)
    }
    for (let i = 0; i < 12; i++)
      stamp(int(span), int(span), ['..2.', '.221', '.11.'], [0, 0xb1968c, 0xfffceb])
  }
  function strata() {
    const layers = [0x796f67, 0x9a8f85, 0xc2baa4, 0xdfd6c0, 0xe6e5d8, 0xc7b79a, 0xc7b79a, 0xaaa199]
    for (let y = 0; y < span; y++) {
      line(0, y, span, layers[y % layers.length])
      for (let i = 0; i < 5; i++) line(int(span), y, 2 + int(6), pick([0xa09999, 0xddd6cb, 0x857771]))
    }
  }

  for (const id of surfaceTiles.grass) paint(id, lawn)
  for (const id of surfaceTiles.path) paint(id, () => pavers(false))
  for (const id of surfaceTiles.queue) paint(id, ceramics)
  for (const id of surfaceTiles.brick) paint(id, () => pavers(true))
  for (const id of surfaceTiles.plank) paint(id, boardwalk)
  for (const id of surfaceTiles.sand) paint(id, sand)
  paint(earth, strata)
  return data
}

function pavingMaterial() {
  const m = surface(lit.clone(), 'ground')
  const map = new T.DataTexture(pavingPixels(), size, size)
  map.generateMipmaps = true
  // Keep close-up pixels crisp, but blend receding seams at grazing angles.
  map.magFilter = T.NearestFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  m.map = map
  return m
}
export const paving = pavingMaterial()

export function tileUV(land, uv, from, x, z, type) {
  const { p, n } = land
  if (from === p.length) return
  const variants = surfaceTiles[type] ?? surfaceTiles.sand
  const hash = Math.imul(x, 73856093) ^ Math.imul(z, 19349663)
  const id = variants[((hash ^ (hash >>> 9)) >>> 0) % variants.length]
  const terrain = type === 'grass' || type === 'sand' || type === 'water'
  // A water tile can begin directly with the upright bank, bottom vertex first.
  const top = Math.max(p[from + 1], p[from + 4])
  for (let i = from; i < p.length; i += 3) {
    // Facing a bridge or terrace edge-on, a top-down UV collapses onto a
    // single texel boundary and flickers. Wrap the paving down its sides.
    const side = n?.[i + 1] === 0
    const swatch = side && terrain ? earth : id
    const u = side && n[i] ? p[i + 2] - z : p[i] - x
    const v = side ? Math.min(1, Math.max(0, top - p[i + 1])) - 0.5 : p[i + 2] - z
    uv[(i / 3) * 2] = ((swatch % 4) * tile + tile / 2 + u * span) / size
    uv[(i / 3) * 2 + 1] = ((swatch >> 2) * tile + tile / 2 + v * span) / size
  }
}
