import { T, lit } from './kit.js'
import { rng } from './park.js'
import { surface } from './lighting.js'

// One atlas, four materials. Each patch spans two path tiles. Keep the
// colour variations fixed in world space so they don't crawl during a walk.
const cell = 64,
  patch = cell * 2,
  size = 2 * patch
const slots = { grass: 0, path: 1, queue: 2, sand: 3 }
export function pavingPixels() {
  const data = new Uint8Array(size * size * 4)
  const random = rng(2028)
  function dot(id, u, v, value, r = 1, g = 1, b = 1) {
    const x = (id % 2) * patch + (u & 127),
      y = (id >> 1) * patch + (v & 127)
    const k = (x + size * y) * 4
    data[k] = Math.min(255, value * r)
    data[k + 1] = Math.min(255, value * g)
    data[k + 2] = Math.min(255, value * b)
    data[k + 3] = 255
  }
  for (let i = 0; i < patch; i++)
    for (let j = 0; j < patch; j++) {
      const lawn =
        Math.cos((i * Math.PI) / 16) * 0.42 +
        Math.sin((j * Math.PI) / 32) * 0.7 +
        Math.sin(((i + j) * Math.PI) / 16) * 0.4
      dot(0, i, j, 214 + lawn * 9 + random() * 21, 1 - 0.04 * random(), 1, 0.92)
      dot(3, i, j, 221 + random() * 34)
    }
  for (let i = 0; i < 1380; i++) {
    const x = (random() * patch) | 0,
      y = (random() * patch) | 0
    dot(0, x, y, 165, 1, 0.95, 0.85)
    dot(0, x + 1, y, 188)
    dot(0, x + 1, y - 1, 251, 1.4, 1, 0.78)
    if (i % 4 === 0) {
      dot(0, x + 2, y - 2, 250, 1.15, 1, 0.83)
      dot(0, x + 3, y - 1, 157)
    }
    if (i % 3 === 0) dot(3, x, y, 167)
  }
  // Travertine blocks with a thin shaded joint and small chipped corners.
  for (let row = 0; row < 8; row++)
    for (let block = 0; block < 4; block++) {
      const x0 = block * 32 + (row % 2) * 16,
        y0 = row * 16
      const light = 223 + random() * 17
      for (let v = 0; v < 16; v++)
        for (let u = 0; u < 32; u++) {
          const nick = (u === 1 || u === 31) && (v === 1 || v === 15) && random() < 0.6
          const height =
            !u || !v || nick
              ? 0.65 + random() * 0.15
              : v === 1 || u === 1
                ? 1.09
                : v === 15 || u === 31
                  ? 0.92
                  : 1
          dot(1, x0 + u, y0 + v, (light + random() * 8) * height, 1, 1, height < 1 ? 0.91 : 1)
        }
      for (let n = 0; n < 4; n++) {
        const x = x0 + 3 + Math.floor(random() * 24),
          y = y0 + 3 + Math.floor(random() * 10)
        dot(1, x, y, 196)
        dot(1, x + 1, y, 205)
        dot(1, x, y + 1, 255)
      }
    }
  // Cool blue ceramic queue tiles with little cream diamonds at the corners.
  for (let i = 0; i < patch; i++)
    for (let j = 0; j < patch; j++) {
      const u = i % 16,
        v = j % 16,
        d = Math.abs(((i + 16) % 32) - 16) + Math.abs(((j + 16) % 32) - 16)
      const light = u === 0 || v === 0 ? 161 : u === 1 || v === 1 ? 250 : ((i + j) >> 5) % 2 ? 221 : 230
      dot(2, i, j, d < 4 ? 253 : d === 4 ? 140 : light + random() * 5, 1, 1, d < 4 ? 0.7 : 1)
    }
  return data
}
function pavingMaterial() {
  const m = surface(lit.clone(), 'ground')
  const map = new T.DataTexture(pavingPixels(), size, size)
  map.generateMipmaps = true
  map.magFilter = T.NearestFilter
  // Keep nearby texels square, but blend receding seams at grazing angles.
  map.minFilter = T.LinearMipmapLinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  m.map = map
  return m
}
export const paving = pavingMaterial()

export function tileUV(land, uv, from, x, z, type) {
  const { p } = land,
    id = slots[type] ?? 3,
    ox = (x & 1) + (id % 2) * 2,
    oz = (z & 1) + (id >> 1) * 2
  for (let i = from; i < p.length; i += 3) {
    // The narrow inset keeps the edge of each swatch out of adjacent materials.
    uv[(i / 3) * 2] = (ox + 0.5 + (p[i] - x) * 0.984) / 4
    uv[(i / 3) * 2 + 1] = (oz + 0.5 + (p[i + 2] - z) * 0.984) / 4
  }
}
