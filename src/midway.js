import { V, white, dark, shade, red, wood, gold, teal, polar, ring } from './kit.js'
import { TAU, PI } from './park.js'

// Cast-metal edging, inlaid wedges and turned posts are modelled in the
// attraction's frame. The same details appear in the catalogue thumbnails.
export function deck(k, r, c, style) {
  const classic = style === 'carousel',
    ship = style === 'ship'
  const height = classic ? 0.425 : style === 'swing' ? 0.262 : 0.233
  const n = classic ? 32 : 24
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n,
      b = ((i + 1) * TAU) / n
    const tone = ship ? 0xa76c41 : classic ? 0xe0934d : style === 'swing' ? 0xbd653f : 0xffda9d
    // The inlays form the top of the platform. A second cap at this height
    // would fight the wedges in the depth buffer as the camera moved.
    const band = (color, lo, hi) =>
      k.face(
        color,
        polar(lo, a, height),
        polar(lo, b, height),
        polar(hi, b, height),
        polar(hi, a, height),
      )
    const inner = r - 0.35
    k.face(
      shade(tone, i % 2 ? 0.86 : 1.08),
      V(0, height, 0),
      polar(inner, b, height),
      polar(inner, a, height),
    )
    band(shade(c, 0.62), inner, r - 0.1)
    band(gold, r - 0.1, r)
    const base = classic ? 0.33 : 0.18
    k.face(
      classic ? 0xe69351 : white,
      polar(r, a, base),
      polar(r, a, height),
      polar(r, b, height),
      polar(r, b, base),
    )
    const v = polar(r - 0.224, (a + b) / 2, height + 0.014)
    k.box(i % 2 ? white : gold, v.x, v.y, v.z, 0.17, 0.026, 0.17, PI / 4 - (a + b) / 2)
  }
  ring(k, shade(c, 0.58), r, 0.113, 0.12, n)
  ring(k, gold, r, 0.18, 0.042, n)
  if (style === 'tea') return
  const radius = r + 0.05
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n,
      b = ((i + 1) * TAU) / n
    // Recesses between sections leave the entrances open.
    if (i % (n / 4) < 2) continue
    const v = polar(radius, a)
    k.cyl(shade(c, 0.54), v.x, 0.26, v.z, 0.065, 0.475, 0.05, 6)
    k.cyl(white, v.x, 0.421, v.z, 0.056, 0.23, 0.056, 6)
    k.blob(gold, v.x, 0.574, v.z, 0.114)
    for (const h of [0.295, 0.518])
      k.beam(h > 0.4 ? white : c, polar(radius, a, h), polar(radius, b, h), 0.046)
    if ((i + 1) % (n / 4) === 0) {
      const end = polar(radius, b)
      k.cyl(white, end.x, 0.29, end.z, 0.061, 0.52, 0.05, 6)
      k.blob(gold, end.x, 0.57, end.z, 0.114)
    }
  }
}

export function sunWheel(k, c, h, sign) {
  const z = 1.075 * sign
  // Enamel sunburst on the fixed axle with sixteen fluted points.
  k.cyl(0x96351d, 0, h, z, 0.66, 0.073, 0.66, 32, PI / 2)
  k.cyl(c, 0, h, z + 0.044 * sign, 0.594, 0.035, 0.594, 32, PI / 2)
  const face = (i, r, d) =>
    V(r * Math.sin((i * TAU) / 16), h + r * Math.cos((i * TAU) / 16), z + sign * d)
  for (let i = 0; i < 16; i++) {
    const a = face(i, 0.85, 0.092),
      mid = face(i, 0.49, 0.214)
    k.face(0xffdb61, a, face(i - 0.55, 0.36, 0.086), mid)
    k.face(0xea7d20, a, mid, face(i + 0.55, 0.36, 0.086))
  }
  k.cyl(white, 0, h, z + sign * 0.149, 0.371, 0.115, 0.359, 16, PI / 2)
  k.cyl(red, 0, h, z + sign * 0.216, 0.306, 0.067, 0.267, 16, PI / 2)
  k.glow(0.83).blob(gold, 0, h, z + sign * 0.246, 0.389, 0.389, 0.212)
}

export function boardwalk(k, c) {
  for (let i = 0; i < 31; i++) {
    k.box(i % 2 ? 0xd89959 : 0xe6aa68, (i - 15) * 0.227, 0.221, 0, 0.217, 0.016, 3.36)
  }
  for (let side of [-1, 1]) {
    k.box(c, 0, 0.137, side * 1.816, 7.38, 0.116, 0.065)
    k.box(white, 0, 0.199, side * 1.846, 7.41, 0.053, 0.08)
    for (const opening of [-1, 1]) {
      k.box(wood, opening * 1.88, 0.085, side * 1.862, 1.075, 0.152, 0.34)
      k.box(0xffc274, opening * 1.88, 0.17, side * 1.862, 1.079, 0.04, 0.342)
      k.box(gold, opening * 1.88, 0.217, side * 1.816, 1.084, 0.03, 0.125)
    }
    for (let j = -6; j <= 6; j++) {
      const x = j * 0.538
      k.box(c, x, 0.432, 1.676 * side, 0.064, 0.46, 0.086)
      k.blob(gold, x, 0.692, 1.676 * side, 0.115)
      if (j < 6 && j !== 3 && j !== -4) {
        k.box(shade(c, 0.6), x + 0.269, 0.386, 1.674 * side, 0.486, 0.215, 0.058)
        k.box(white, x + 0.269, 0.385, 1.679 * side, 0.133, 0.133, 0.074, 0, 0, 0.785)
      }
    }
  }
}

// A curved sail, two lines of rigging and a compass star. Leave room
// below the boom for the row of passengers and their on-board camera.
export function rigging(k, c) {
  k.cyl(wood, 0, -1.68, 0, 0.093, 3.27, 0.066, 8)
  k.box(wood, 0, -0.54, 0, 2.14, 0.084, 0.091)
  k.box(wood, 0, -1.92, 0, 2.72, 0.079, 0.082)
  for (let side of [-1, 1]) {
    k.beam(0x49312b, V(side * 1.31, -1.91, 0), V(0, -0.26, 0), 0.031)
    k.beam(0x49312b, V(side * 1.31, -1.91, 0), V(side * 2.46, -2.856, 0), 0.026)
    k.box(0x462832, 0, -3.961, side * 0.731, 3.94, 0.079, 0.085)
    k.box(0xffecad, 0, -3.865, side * 0.757, 3.87, 0.055, 0.049)
    k.box(0x602c23, 0, -3.38, side * 0.761, 3.66, 0.101, 0.07)
    for (const x of [-1, 1]) {
      k.box(0x633820, 2.138 * x, -3.57, side * 0.76, 1.09, 0.071, 0.073, 0, 0, 0.55 * x)
      k.box(0xffe29b, 2.25 * x, -3.39, side * 0.76, 0.79, 0.054, 0.055, 0, 0, 0.55 * x)
      k.blob(gold, x * 2.59, -2.771, side * 0.731, 0.208)
    }
    const sail = (i, j) => {
      const t = j / 6
      return V(
        (i / 8 - 0.5) * (1.91 + t * 0.68),
        -0.57 - t * 1.305,
        side * (0.035 + 0.22 * Math.sin(PI * t)),
      )
    }
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 6; j++) {
        const color = i === 0 || i === 7 ? c : i === 1 || i === 6 ? 0xeba530 : 0xffebbc
        k.face(
          shade(color, (0.75 + 0.32 * Math.sin((PI * (j + 1)) / 6)) * (i % 2 ? 0.95 : 1.05)),
          sail(i, j),
          sail(i + 1, j),
          sail(i + 1, j + 1),
          sail(i, j + 1),
        )
      }
    const emblem = (a, r) => V(r * Math.cos(a), -1.22 + r * Math.sin(a), side * 0.281)
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4
      k.face(
        i % 2 ? red : 0x194664,
        emblem(a, i % 2 ? 0.34 : 0.51),
        emblem(a - 0.39, 0.172),
        emblem(0, 0),
        emblem(a + 0.39, 0.172),
      )
    }
    k.cyl(gold, 0, -1.22, side * 0.287, 0.11, 0.036, 0.11, 8, PI / 2)
  }
}
