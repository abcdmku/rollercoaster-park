// Render budgets affect the 3D canvas only. The interface always stays at CSS resolution.
const budgets = [2560 * 1440, 1600 * 900, 1280 * 720, 960 * 540, 768 * 432]
export const pixelBudget = (tier) => budgets[tier]

export function softwareRenderer(renderer) {
  const gl = renderer.getContext()
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  return (
    !!info &&
    /swiftshader|llvmpipe|software rasterizer|microsoft basic render/i.test(
      gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
    )
  )
}

export class FrameBudget {
  constructor(software = false) {
    this.software = software
    this.select('auto')
  }
  select(mode) {
    this.mode = mode
    this.tier = mode === 'full' ? 0 : this.software ? 4 : mode === 'fast' ? 2 : 0
    this.restoredAt = -Infinity
    this.recovery = 9000
    this.reset()
  }
  reset() {
    this.last = null
    this.slow = this.fast = this.total = this.stalled = this.dragging = 0
    this.warmup = 4
  }
  // Count misses over a window. A single new shader, park edit or tab switch
  // should never drop the detail level. Restore quality much more cautiously.
  observe(now, active, moving = false) {
    if (this.mode !== 'auto' || this.software) return
    if (!active) {
      this.reset()
      return
    }
    const elapsed = this.last == null ? 0 : now - this.last
    this.last = now
    if (elapsed <= 0 || elapsed > 2000) return
    if (this.warmup > 0) {
      this.warmup--
      return
    }
    this.total++
    if (elapsed > 25) this.slow++
    this.stalled = elapsed > 80 ? this.stalled + 1 : 0
    // A short drag can finish before the usual 30-frame sample window.
    // Respond sooner to consecutive missed frames while steering the camera.
    this.dragging = moving && elapsed > 30 ? this.dragging + 1 : 0
    this.fast = elapsed < 18.5 ? this.fast + elapsed : 0
    const struggling = this.stalled >= 6
    if (this.fast >= this.recovery && this.tier > 0) {
      this.tier--
      this.restoredAt = now
      this.reset()
    } else if (this.total >= 30 || struggling || this.dragging >= 8) {
      if ((this.slow >= 20 || struggling || this.dragging >= 8) && this.tier < budgets.length - 1) {
        // Avoid repeated quality jumps if the higher detail level still
        // overruns the frame budget immediately after restoring it.
        this.recovery = now - this.restoredAt < 4000 ? Math.min(90000, this.recovery * 3) : 9000
        this.tier = Math.min(budgets.length - 1, this.tier + (struggling ? 2 : 1))
        this.reset()
      }
      this.total = this.slow = 0
    }
  }
}
