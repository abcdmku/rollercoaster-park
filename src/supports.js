import { V, white, dark, steel } from './kit.js'

// Clip the entire member against a box in each rail frame. The boxes overlap
// along the tangent and turn upside down with the train in an inversion.
// Only the attachment area may enter the underside of the rail bed.
export function supportClearance(frames, family) {
  const last = frames.length - 1
  const width = family === 'flume' ? 0.51 : 0.41
  const height = family === 'railway' ? 1.12 : 0.94
  const delta = V(),
    offset = V()
  let lo, hi
  function clip(axis, min, max) {
    const v = delta.dot(axis),
      a = offset.dot(axis)
    if (Math.abs(v) < 1e-8) return a >= min && a <= max
    const t0 = (min - a) / v,
      t1 = (max - a) / v
    lo = Math.max(lo, Math.min(t0, t1))
    hi = Math.min(hi, Math.max(t0, t1))
    return lo <= hi
  }
  return (a, b, radius, mount = -1) => {
    delta.subVectors(b, a)
    const minX = Math.min(a.x, b.x) - 2,
      maxX = Math.max(a.x, b.x) + 2
    const minZ = Math.min(a.z, b.z) - 2,
      maxZ = Math.max(a.z, b.z) + 2
    for (let i = 0; i < last; i++) {
      const { p, t, right, up, id } = frames[i]
      if (p.x < minX || p.x > maxX || p.z < minZ || p.z > maxZ) continue
      const d = Math.abs(i - mount)
      const local = mount >= 0 && Math.min(d, last - d) <= 3
      const side = (id === 'station' ? 0.83 : width) + radius
      offset.subVectors(a, p)
      lo = 0
      hi = 1
      if (
        clip(t, -0.16 - radius, 0.16 + radius) &&
        clip(right, -side, side) &&
        clip(up, (local ? -0.055 : -0.24) - radius, (id === 'station' ? 1.55 : height) + radius)
      )
        return false
    }
    return true
  }
}

export function steelSupports(k, frames) {
  const clear = supportClearance(frames, 'custom')
  let previous
  for (let i = 0; i < frames.length - 1; i++) {
    const { p, up, right, t, id } = frames[i]
    // Anchor the two legs of each loop at its steepest points. The outside
    // of the spine faces sideways here, so vertical posts would hit the train.
    const loop = id === 'loop'
    if (loop) {
      if (
        Math.abs(t.y) < 0.95 ||
        Math.abs(t.y) < Math.abs(frames[i ? i - 1 : frames.length - 2].t.y) ||
        Math.abs(t.y) <= Math.abs(frames[i + 1].t.y)
      )
        continue
    } else if (i % 6 || up.y < 0.35 || id === 'station') continue
    const top = p.clone().addScaledVector(up, -0.19)
    if (top.y < 0.29) continue
    const wide = loop || p.y > 2.6
    const feet = []
    for (const j of wide ? [-1, 1] : [0]) {
      // Try a wider stance when an overpass would pierce a lower track.
      const spread = wide ? j * (0.28 + p.y * 0.056) : 0
      const choices = wide ? [spread, j * 1.1, j * 1.65] : [0, -0.83, 0.83, -1.45, 1.45]
      const foot = top.clone()
      const fits = choices.some((x) => {
        foot.copy(top).addScaledVector(right, x)
        if (loop) foot.addScaledVector(up, -0.74)
        foot.y = 0.065
        return clear(foot, top, 0.075, i) && clear(foot, foot, 0.24, i)
      })
      if (!fits) continue
      k.box(0x918e82, foot.x, 0.1, foot.z, 0.328, 0.17, 0.328)
      k.beam(white, foot, top, 0.147, 0.147, true)
      k.cyl(dark, foot.x, 0.182, foot.z, 0.14, 0.035, 0.14, 8)
      k.cyl(steel, foot.x, 0.21, foot.z, 0.106, 0.14)
      const side = j === 1 ? 1 : 0
      feet[side] = foot
      if (!wide || loop || !previous?.feet[side] || i - previous.index !== 6) continue
      const prev = previous.feet[side]
      const a = prev.clone().lerp(previous.top, 0.22),
        b = top.clone().lerp(foot, 0.14)
      const c = foot.clone().lerp(top, 0.23),
        d = previous.top.clone().lerp(prev, 0.15)
      if (clear(a, b, 0.056)) k.beam(0xdfe7e4, a, b, 0.078)
      if (clear(c, d, 0.047)) k.beam(white, c, d, 0.065)
    }
    previous = wide && !loop ? { index: i, top, feet } : null
  }
}
