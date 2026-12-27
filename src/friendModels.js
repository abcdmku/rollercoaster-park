import { T, V } from './kit.js'
import { walkHeightAt } from './walk.js'

// A depth-tested, nearest-filtered sign keeps names with their owners behind
// scenery and in tunnels. Create the texture only once per player.
function namePlate(friend) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const font = 'bold 10px Tahoma, Arial'
  ctx.font = font
  canvas.width = Math.ceil(ctx.measureText(friend.name).width) + 16
  canvas.height = 17
  ctx.font = font
  const w = canvas.width
  ctx.fillStyle = '#122d2c'
  ctx.fillRect(0, 0, w, 14)
  ctx.fillRect(Math.floor(w / 2) - 3, 14, 6, 2)
  ctx.fillRect(Math.floor(w / 2) - 1, 16, 2, 1)
  ctx.fillStyle = friend.color
  ctx.fillRect(1, 1, w - 2, 1)
  ctx.fillRect(3, 5, 5, 6)
  ctx.fillStyle = '#ffffdc'
  ctx.fillText(friend.name, 10, 11)
  const map = new T.CanvasTexture(canvas)
  map.minFilter = map.magFilter = T.NearestFilter
  map.colorSpace = T.SRGBColorSpace
  const label = new T.Sprite(
    new T.SpriteMaterial({ map, alphaTest: 0.4, transparent: false, toneMapped: false, fog: false }),
  )
  label.center.set(0.5, 0)
  label.position.y = 0.84
  label.userData.ratio = w / canvas.height
  label.userData.noMirror = true
  return label
}
import { avatar, guestOpacity } from './people.js'

// All parts share the same dither as the local crowd. Most frames reuse
// the previous buffer, including the fully visible state.
function setVisibility(a, fade) {
  if (a.fade === fade || (a.fade === undefined && fade === 1)) return
  a.fade = fade
  for (const m of a.root.children) {
    if (!m.isMesh) continue
    const g = m.geometry
    if (!g.attributes.guestOpacity)
      g.setAttribute(
        'guestOpacity',
        new T.BufferAttribute(new Uint8Array(g.attributes.position.count), 1, true),
      )
    const alpha = g.attributes.guestOpacity
    alpha.array.fill(Math.round(fade * 255))
    alpha.needsUpdate = true
  }
}
export class FriendModels {
  constructor(scene) {
    this.scene = scene
    this.models = new Map()
  }
  prepare(view, now) {
    const friends = view.friends || []
    for (const [id, a] of this.models)
      if (!friends.some((f) => f.id === id)) {
        this.models.delete(id)
        this.scene.remove(a.root)
        a.root.traverse((o) => {
          if (o.isMesh) o.geometry.dispose()
        })
        a.label.material.map.dispose()
        a.label.material.dispose()
        view.dirty = true
      }
    for (const f of friends) {
      let a = this.models.get(f.id)
      if (!a) {
        a = avatar(f)
        a.label = namePlate(f)
        a.root.add(a.label)
        this.models.set(f.id, a)
        this.scene.add(a.root)
        view.dirty = true
      }
      if (!f.pose) {
        if (a.pose) view.dirty = true
        a.pose = null
        continue
      }
      const target = f.pose
      if (!a.pose || (!f.pass?.queuing && Math.hypot(a.pose.x - target.x, a.pose.z - target.z) > 2.2)) {
        a.pose = { ...target }
        view.dirty = true
      }
      const p = a.pose,
        dx = target.x - p.x,
        dz = target.z - p.z,
        d = Math.hypot(dx, dz)
      const dt = Math.max(0, now - (a.last || now))
      a.last = now
      const delta = target.yaw - p.yaw,
        turn = Math.atan2(Math.sin(delta), Math.cos(delta))
      const turnBlend = 1 - Math.exp(-dt / 57)
      const blend = f.pass?.queuing && d > 0 ? Math.min(turnBlend, (dt * 0.0055) / d) : turnBlend
      if (d > 0.001 || Math.abs(turn) > 0.001 || a.moving) view.dirty = true
      p.x += dx * blend
      p.z += dz * blend
      p.yaw += turn * turnBlend
      a.stride += d * blend * 7.1
      a.moving = d > 0.008
    }
  }
  draw(view, walker, party, cut) {
    const cam = view.camera
    let side, front, origin
    if (party?.paired) {
      origin = cam.position.clone()
      front = cam.getWorldDirection(V()).projectOnPlane(cam.up).normalize()
      side = V().crossVectors(front, cam.up).normalize()
      // Each row shares a moving anchor. Offset the two eye points left/right.
      cam.position.addScaledVector(side, party.side * 0.179)
    }
    for (const f of view.friends || []) {
      const a = this.models.get(f.id),
        { root, legs, arms, label } = a
      const paired = party?.partner && f.pass === party.partner
      root.visible = !!(paired || a.pose)
      if (!root.visible) continue
      let swing = 0
      if (paired) {
        setVisibility(a, 1)
        root.position
          .copy(origin)
          .addScaledVector(side, -party.side * 0.179)
          .addScaledVector(cam.up, -0.431)
          .addScaledVector(front, 0.018)
        root.quaternion.setFromRotationMatrix(
          new T.Matrix4().makeBasis(side.clone().negate(), V().crossVectors(side, front), front),
        )
        root.rotateY(-party.side * 0.32)
        a.head.rotation.y = -party.side * (view.glance ? 0.9 : 0.18)
        if (view.glance) cam.lookAt(root.position.clone().addScaledVector(cam.up, 0.388))
        root.scale.setScalar(0.76)
        label.visible = false
      } else {
        const p = a.pose,
          y = walkHeightAt(view.s, p.x, p.z, f.pass)
        const fade = guestOpacity(walker, p.x, y, p.z)
        if ((cut && y >= 0) || !fade) {
          root.visible = false
          continue
        }
        setVisibility(a, fade)
        swing = a.moving ? Math.sin(a.stride) * 0.63 : 0
        a.head.rotation.y = 0
        root.scale.setScalar(1)
        root.position.set(p.x, y + 0.08 + 0.02 * Math.abs(swing), p.z)
        root.rotation.set(0, Math.PI - p.yaw, 0)
        const dist = cam.position.distanceTo(root.position)
        label.visible = fade === 1 && (cam.isOrthographicCamera || dist < 20)
        const scale = cam.isOrthographicCamera
          ? (cam.top - cam.bottom) / cam.zoom
          : Math.min(14, dist) * 2 * Math.tan((cam.fov * Math.PI) / 360)
        const h =
          scale * ((walker || view.riding) && view.finish === 'pixel' ? 17 / view.canvas.height : 25 / view.h)
        label.scale.set(h * label.userData.ratio, h, 1)
      }
      for (let i = 0; i < 2; i++) {
        legs[i].rotation.x = paired ? -1.48 : i ? -swing : swing
        arms[i].rotation.x = paired ? -1.04 : -legs[i].rotation.x * 0.74
      }
    }
  }
}
