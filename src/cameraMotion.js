import { clamp } from './park.js'

// Keep the controls in real time even when the simulation is paused. A wheel
// notch or a quarter turn has an exact destination and a short, finite tail.
export class CameraMotion {
  constructor(view) {
    this.view = view
    this.cancel()
  }
  cancel() {
    this.turnTime = this.zoomTime = 0
  }
  turn(direction) {
    this.yaw = (this.turnTime ? this.yaw : this.view.yaw) + (direction * Math.PI) / 2
    this.turnTime = 0.18
  }
  zoomBy(factor, dx = 0, dy = 0) {
    const before = this.zoomTime ? this.zoom : this.view.zoom
    this.zoom = clamp(before * factor, 0.5, 3.8)
    if (this.zoom === before) return
    this.dx = dx
    this.dy = dy
    this.zoomTime = 0.09
  }
  wheel(event) {
    // Firefox and some mouse drivers send lines or pages instead of pixels.
    const unit = event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? this.view.h : 1
    this.zoomBy(
      Math.exp(-clamp(event.deltaY * unit, -240, 240) * 0.0014),
      event.clientX - this.view.w / 2,
      event.clientY - this.view.h / 2,
    )
  }
  advance(dt, reduced) {
    if (!this.turnTime && !this.zoomTime) return false
    const v = this.view
    if (reduced) dt = 1
    // Evaluate the remaining part of an ease-out quadratic. Subdividing a
    // frame into multiple animation ticks must produce the same camera pose.
    if (this.turnTime) {
      const left = Math.max(0, this.turnTime - dt)
      const weight = (left / this.turnTime) ** 2
      v.yaw = this.yaw + (v.yaw - this.yaw) * weight
      v.pitch = Math.PI / 6 + (v.pitch - Math.PI / 6) * weight
      this.turnTime = left
    }
    if (this.zoomTime) {
      const left = Math.max(0, this.zoomTime - dt)
      const old = v.zoom
      v.zoom = this.zoom + (old - this.zoom) * (left / this.zoomTime) ** 2
      this.zoomTime = left
      // pan uses the previous frame's scale and commits the new projection.
      // Keep the ground under the cursor fixed throughout the gesture.
      let offset = 1 - old / v.zoom
      if (v.perspective && this.dy) {
        // A point lower in the perspective view is closer to the camera.
        // Bound the correction near the horizon where a ray can miss the park.
        const height = v.orbitDistance * Math.sin(v.pitch)
        const depth = height + (this.dy * Math.cos(v.pitch)) / v.scale
        offset *= height / Math.max(height * 0.5, depth)
      }
      v.pan(this.dx * offset, this.dy * offset)
    } else v.cameraUpdate()
    return true
  }
}
