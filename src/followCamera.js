import { T, V } from './kit.js'

const { lerp, smoothstep, degToRad } = T.MathUtils
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

// The live walk and ride cameras keep moving throughout the approach. Only
// the renderer uses this third camera, so the move can't affect simulation,
// the saved park view, or the position sent to other players.
export class FollowMove {
  constructor(view) {
    const source = view.camera
    this.camera = new T.PerspectiveCamera()
    this.start = source.position.clone()
    this.angles = new T.Euler().setFromQuaternion(source.quaternion, 'YXZ')
    this.fov = source.isOrthographicCamera ? 0 : source.fov
    this.fog = view.scene.fog.clone()
    if (source === view.cam || view.approach?.focus) {
      // Express zoom as the height of the focus plane. If a guest boards
      // mid-descent, carry the current framing into the approach to the seat.
      this.focus = view.approach?.center.clone() ?? V(view.cx, 1.6, view.cz)
      const distance = this.start.distanceTo(this.focus)
      this.halfHeight = source.isOrthographicCamera
        ? (source.top - source.bottom) / (2 * source.zoom)
        : distance * Math.tan(degToRad(this.fov / 2))
      this.fog.near -= distance
      this.fog.far -= distance
    }
    this.center = V()
    this.endAngles = this.angles.clone()
  }

  sample(target, fog, now) {
    if (this.started === undefined) {
      this.started = now
      const distance = this.start.distanceTo(target.position)
      this.duration = this.focus ? 1200 : 570 + Math.min(490, distance * 48)
      this.lift =
        this.start.y < 0 || target.position.y < 0 ? 0 : Math.min(6, Math.max(0, distance - 2) * 0.32)
    }
    const t = (now - this.started) / this.duration
    if (t >= 1) return target

    const cam = this.camera
    const ease = smoothstep(t, 0, 1)
    const turnTime = this.focus ? smoothstep(t, 0.18, 1) : ease
    const a = this.angles,
      b = this.endAngles
    // Keep the horizon level on foot and unwrap turns through north. A guest
    // changing direction halfway through must not reverse the entire pan.
    const yaw = b.y,
      roll = b.z
    b.setFromQuaternion(target.quaternion, 'YXZ')
    b.y = yaw + turn(yaw, b.y)
    b.z = roll + turn(roll, b.z)
    const pitchTime = this.focus ? smoothstep(t, 0.54, 1) : ease
    cam.rotation.set(
      lerp(a.x, b.x, pitchTime),
      lerp(a.y, b.y, turnTime),
      lerp(a.z, b.z, turnTime),
      'YXZ',
    )
    cam.aspect = target.aspect
    cam.fov = Math.max(0.5, lerp(this.fov, target.fov, this.focus ? smoothstep(t, 0, 0.82) : ease))

    let distance = 0
    if (this.focus) {
      // Open the lens as we descend. A narrow lens a long way back preserves
      // the starting map framing instead of cutting to a wide perspective.
      this.center.lerpVectors(this.focus, target.position, smoothstep(t, 0, 0.68))
      distance = (this.halfHeight * (1 - ease)) / Math.tan(degToRad(cam.fov / 2))
      cam.position.set(0, 0, distance).applyQuaternion(cam.quaternion).add(this.center)
      // Approach from above head height before settling into the guest's
      // eyes. Both endpoints retain the original position and velocity.
      if (target.position.y > 0)
        cam.position.y += 0.88 * smoothstep(t, 0.36, 0.7) * (1 - smoothstep(t, 0.72, 1))
    } else {
      cam.position.lerpVectors(this.start, target.position, ease)
      cam.position.y += 4 * ease * (1 - ease) * this.lift
      this.center.copy(cam.position)
    }
    // Only the last few metres of a descent need the walk camera's close clip.
    cam.near = Math.max(target.near, Math.min(0.65, distance * 0.03), distance - 80)
    cam.far = distance + target.far
    cam.updateProjectionMatrix()
    fog.near = distance + lerp(this.fog.near, fog.near, ease)
    fog.far = distance + lerp(this.fog.far, fog.far, ease)
    return cam
  }
}
