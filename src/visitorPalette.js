// Sixteen hand-picked colour ramps, each with sixteen steps. Keep neighbouring
// shades in one family, from the cool shadow up to the sunlit edge.
const ramps = [
  '100f20 302e40 565364 898492 c5c0c1 fffdf3', // neutral
  '11162c 2d3c58 556988 899ec1 b9cce6 f3faff', // slate
  '15112c 343580 5250bb 8974e9 c29efb f4dfff', // violet
  '0d183e 153b83 1565ce 3997fc 81c8fa d5f0ff', // enamel
  '18346e 376cb8 458bde 76a4e0 abc0e3 e1edf9', // sky
  '081e30 095478 078bad 12c6d9 80ebe3 e0fff5', // water
  '081d24 124039 126b50 1d9e69 5ac877 c3f7b2', // pine
  '121f19 20491c 357424 62a52a 99d646 e0f980', // lawn
  '392f68 5c5197 9471a1 c98899 f89b8f ffd598', // sunset
  '341725 793324 c76a17 ffa919 ffda4d fff8ba', // brass
  '2a1426 77252b c04222 f67429 ffb35a ffe6af', // orange
  '240f23 6a192e ab212d eb3939 ff7963 ffd3ac', // scarlet
  '2b1127 702146 b62f60 ef5187 ff91ae ffdfda', // candy
  '281622 60312b 934b32 c8784a f9a16e ffd7a4', // cedar
  '201623 513630 825337 b98756 e2b67c ffe5b9', // oak
  '211d29 514441 857362 bea783 ecd09c fff9dc', // canvas
]
export function visitorColors() {
  const colors = []
  for (const ramp of ramps) {
    const stops = ramp.split(' ').map((hex) => hex.match(/../g).map((c) => parseInt(c, 16)))
    for (let i = 0; i < 16; i++) {
      const j = Math.min(4, Math.floor(i / 3)),
        t = i / 3 - j
      colors.push(stops[j].map((a, k) => Math.round(a + (stops[j + 1][k] - a) * t)))
    }
  }
  return colors
}

// Vite precomputes the closest swatch for all 32,768 colours. Packing only
// the indices saves three quarters of the raw texture size in the bundle.
export function paletteIndices() {
  const colors = visitorColors()
  const indices = new Uint8Array(32 * 32 * 32)
  for (let i = 0; i < 32768; i++) {
    const r = ((i & 31) * 255) / 31,
      g = (((i >> 5) & 31) * 255) / 31,
      b = ((i >> 10) * 255) / 31
    let best = Infinity
    for (let j = 0; j < colors.length; j++) {
      const c = colors[j]
      const dr = r - c[0],
        dg = g - c[1],
        db = b - c[2]
      const d = dr * dr * 0.3 + dg * dg * 0.49 + db * db * 0.21
      if (d < best) {
        best = d
        indices[i] = j
      }
    }
  }
  return indices
}

export function colorCube() {
  const colors = visitorColors()
  const indices =
    typeof __PARK_SWATCHES__ === 'string'
      ? Uint8Array.from(atob(__PARK_SWATCHES__), (c) => c.charCodeAt(0))
      : paletteIndices()
  const data = new Uint8Array(indices.length * 4)
  for (let i = 0; i < indices.length; i++) {
    data.set(colors[indices[i]], i * 4)
    data[i * 4 + 3] = 255
  }
  return data
}

// Whole-number pixels on desktop and phones. Leave the HUD at display resolution.
export function visitorScale(w, h) {
  return Math.max(1, Math.min(Math.floor(Math.min(w, h) / 180), Math.round(Math.max(w, h) / 439)))
}

// Phones use the same palette overhead, with much finer pixels than a walk so
// guests and signs stay readable. Each one covers a whole number of the
// screen's own pixels, which keeps the grid even on 2x and 3x displays.
export const isPhone = (w, h) => Math.min(w, h) < 500
export function mapScale(w, h, ratio = 1) {
  return isPhone(w, h) ? Math.max(1, Math.floor((4 / 3) * ratio + 1e-6) / ratio) : 1
}
