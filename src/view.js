import { T, V, Kit } from './kit.js'
import { retainScenery, buildScenery, disc, restoreTrees, optimizeTrees } from './world.js'
import { attractions, retainAttractions, updateAttractionDetail } from './rides.js'
import { invalidateMap } from './guideMap.js'
import { palettePass } from './palette.js'
import { FrameBudget, pixelBudget, softwareRenderer } from './display.js'
import { SceneryCache } from './sceneryCache.js'
import { isPhone, mapScale, visitorScale } from './visitorPalette.js'
import { atmosphere, bakeLights, lightScene } from './lighting.js'
import { SceneryShadows } from './shadows.js'
import { skyDome, skyClouds, backdrop } from './sky.js'
import { Reflections } from './water.js'
import { Rain } from './rain.js'
import { drawDraft } from './site.js'
import { guestPosition, walkHeight, walkHeightAt } from './walk.js'
import { FriendModels } from './friendModels.js'
import { FollowMove } from './followCamera.js'
import { rideParty } from './visit.js'
import { RideSeats, seatCamera } from './rideSeats.js'
import { pathY, height, clamp, goods, PI } from './park.js'

import { guests } from './people.js'
export class View {
  constructor(canvas, s, { supersample = false, pixelScale, net } = {}) {
    this.pixelScale = pixelScale
    this.supersample = supersample
    // The largest phones are over 900 pixels wide on their side.
    const touch = window.matchMedia(
      '(pointer: coarse) and (max-width: 900px), (pointer: coarse) and (max-height: 500px)',
    ).matches
    this.finish = pixelScale || touch ? 'pixel' : supersample ? 'classic' : 'fine'
    this.canvas = canvas
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    })
    this.budget = new FrameBudget(!supersample && softwareRenderer(this.renderer))
    if (supersample) this.budget.select('full')
    this.palette = palettePass(this.renderer, supersample)
    this.cache = new SceneryCache()
    // Keep the entrance view available without evicting the larger park
    // image every time X is pressed. Targets allocate only in low power.
    this.walkCache = new SceneryCache()
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    this.scene = new T.Scene()
    this.players = new FriendModels(this.scene)
    // Keep the character geometry and GPU buffers across edits and park loads.
    this.animatePeople = guests(this.scene, () => this.s)
    this.scene.background = new T.Color(0x93d5f6)
    this.scene.fog = new T.Fog(0xa8e8ff, 42, 78)
    // Reserve depth precision for distant trim without clipping lap bars or guests.
    this.orbitCam = new T.PerspectiveCamera(50, 1, 0.25, 190)
    this.parkCam = new T.OrthographicCamera(-22, 22, 12, -12, 0.1, 240)
    this.walkCam = new T.PerspectiveCamera(70, 1, 0.075, 116)
    this.rideCam = new T.PerspectiveCamera(76, 1, 0.08, 110)
    this.camera = this.cam = this.parkCam
    this.sky = skyDome()
    this.peaks = backdrop()
    this.clouds = skyClouds()
    this.sky.visible = this.peaks.visible = this.clouds.visible = false
    this.scene.add(this.sky, this.peaks, this.clouds)
    this.water = new Reflections()
    this.rain = new Rain(this.scene)
    this.reflections = true
    this.lighting = Number(document.body.dataset.light) || 0
    let sun = (this.sun = new T.DirectionalLight(0xfff1d5, 2.32))
    sun.position.set(-17, 34, 13)
    sun.castShadow = true
    Object.assign(sun.shadow.camera, {
      top: 32,
      bottom: -32,
      left: -32,
      right: 32,
      near: 0.5,
      far: 96,
    })
    this.sceneryShadows = new SceneryShadows(sun)
    sun.shadow.bias = -0.00019
    sun.shadow.normalBias = 0.024
    sun.shadow.radius = 1.65
    this.fill = new T.HemisphereLight()
    this.scene.add(sun, this.fill)
    this.quickFrames = 0
    this.ray = new T.Raycaster()
    this.home()
    this.resize()
    this.rebuild(s, net)
  }
  home() {
    this.cx = 0
    this.cz = 0
    this.yaw = PI / 4
    this.pitch = PI / 6
    this.perspective = false
    this.zoom = 1
    this.riding = null
    this.walk = null
    this.following = this.approach = null
  }
  resize() {
    this.w = this.canvas.clientWidth
    this.h = this.canvas.clientHeight
    this.setPixelSize(!!(this.walk || this.riding))
    this.rideCam.aspect = this.w / this.h
    this.rideCam.updateProjectionMatrix()
    this.walkCam.aspect = this.rideCam.aspect
    this.walkCam.fov = this.walkCam.aspect < 1 ? 84 : 70
    this.walkCam.updateProjectionMatrix()
    this.cameraUpdate()
  }
  get lowPower() {
    return this.budget.tier >= 2
  }
  setPixelSize(firstPerson) {
    const pixelWalk = firstPerson && this.finish === 'pixel'
    const limit = pixelBudget(this.budget.tier)
    // Fine pixels use a whole number of display pixels, for both cameras.
    // A 1080p desktop gets 2px, a small window stays 1:1. At a lower
    // performance budget, avoid uneven columns on fractional upscales.
    const fine = this.finish === 'fine'
    let step = fine ? Math.max(1, Math.round(Math.min(this.w / 1080, this.h / 620))) : 1
    if (fine && this.lowPower) {
      const fit = Math.ceil(Math.sqrt((this.w * this.h) / limit))
      // Keep the software fallback on an integer grid at common desktop
      // sizes. Don't force tiny windows down to an unreadable resolution.
      if (Math.min(this.w, this.h) >= fit * 360) step = Math.max(step, fit)
    }
    const pixelMap = !firstPerson && this.finish === 'pixel' && isPhone(this.w, this.h)
    const chunk = pixelMap ? mapScale(this.w, this.h, globalThis.devicePixelRatio) : 1
    this.indexed = pixelWalk || pixelMap
    const factor = pixelWalk
      ? 1 / (this.pixelScale ?? visitorScale(this.w, this.h))
      : Math.min(1 / step, 1 / chunk, Math.sqrt(limit / (this.w * this.h)))
    const rendering = this.finish === 'pixel' || (fine && factor === 1 / step) ? 'pixelated' : 'auto'
    if (this.canvas.style.imageRendering !== rendering) this.canvas.style.imageRendering = rendering
    const w = Math.max(1, Math.round(this.w * factor)),
      h = Math.max(1, Math.round(this.h * factor))
    if (this.canvas.width !== w || this.canvas.height !== h) this.renderer.setSize(w, h, false)
  }
  // Warm the actual first-person pipeline behind the loading screen. Merely
  // compiling materials leaves the driver's first draw, depth resolve and
  // buffer uploads on the critical path of the player's first click.
  prepareWalk(position, now) {
    if (!position || this.supersample || this.walk || this.riding) return
    this.walk = position
    try {
      this.frame(0, now, true)
    } finally {
      this.walk = null
      this.cameraChanged = true
      this.budget.reset()
    }
  }
  cameraUpdate() {
    this.scale = clamp(Math.min(this.w / 40, this.h / 23.6), 19, 72) * this.zoom
    let w = (this.w / this.scale) * 0.5,
      h = (this.h / this.scale) * 0.5
    this.cam = this.perspective ? this.orbitCam : this.parkCam
    if (this.perspective) this.cam.aspect = this.w / this.h
    else Object.assign(this.cam, { left: -w, right: w, top: h, bottom: -h })
    this.cam.updateProjectionMatrix()
    // Match the two projections at the orbit target, keeping the selected ride centered.
    const distance = this.perspective ? h * this.cam.projectionMatrix.elements[5] : 85
    this.orbitDistance = distance
    this.cam.position.set(
      this.cx + distance * Math.sin(this.yaw) * Math.cos(this.pitch),
      1.6 + distance * Math.sin(this.pitch),
      this.cz + distance * Math.cos(this.yaw) * Math.cos(this.pitch),
    )
    this.cam.lookAt(this.cx, 1.6, this.cz)
    this.cam.updateMatrixWorld()
    this.cameraChanged = true
  }
  pan(dx, dy) {
    let a = this.yaw,
      cos = Math.cos(a),
      sin = Math.sin(a)
    dy /= Math.max(0.18, Math.sin(this.pitch))
    this.cx = clamp(this.cx + (dx * cos + sin * dy) / this.scale, -31, 31)
    this.cz = clamp(this.cz + (-dx * sin + cos * dy) / this.scale, -31, 31)
    this.cameraUpdate()
  }
  rayAt(x, z) {
    this.ray.setFromCamera(new T.Vector2((x / this.w) * 2 - 1, 1 - (z / this.h) * 2), this.cam)
    return this.ray
  }
  tile(x, z, findPath = false) {
    let ray = this.rayAt(x, z).ray
    // At a low pitch the orthographic near plane can intersect the landscape.
    // Project along the full line so picking still works below the horizon.
    if (this.perspective && ray.direction.y >= -0.01) {
      const far = ray.at(160, V())
      return [Math.round(far.x), Math.round(far.z)]
    }
    const atHeight = (h, target) => ray.at((h - ray.origin.y) / ray.direction.y, target)
    if (this.cut && findPath) {
      const mesh = this.world.children.find((c) => c.userData.subsurface)
      if (mesh) {
        const hit = this.ray.intersectObject(mesh, false)[0]
        if (hit) return [Math.round(hit.point.x), Math.round(hit.point.z)]
      }
    }
    let p = atHeight(0, V())
    for (let j = 0; j < 2; j++) atHeight(height(this.s, Math.round(p.x), Math.round(p.z)), p)
    return [Math.round(p.x), Math.round(p.z)]
  }
  select(x, y) {
    let ray = this.rayAt(x, y)
    let hit = ray.intersectObjects(
      this.world.children.filter((a) => a.visible && a.userData.b),
      true,
    )[0]
    if (hit) {
      let a = hit.object
      while (a && !a.userData.b) a = a.parent
      return a?.userData.b
    }
    if (this.cut) return null
    let d = 13,
      found = null
    for (let p of this.s.people) {
      if (p.wait > 0) continue
      const [px, pz] = guestPosition(p)
      const floor = p.line ? walkHeightAt(this.s, px, pz, p) : pathY(this.s, p.x, p.z)
      const v = V(px, floor + 0.5, pz).project(this.cam)
      if (v.z > 1 || v.z < -1) continue
      let dist = Math.hypot(((v.x + 1) * this.w) / 2 - x, ((1 - v.y) * this.h) / 2 - y)
      if (dist < d) {
        d = dist
        found = p
      }
    }
    return found
  }
  clear(group) {
    if (!group) return
    group.traverse((m) => {
      if (m.geometry && m.geometry !== disc) m.geometry.dispose()
      if (m.isInstancedMesh) m.dispose()
      if (m.material?.userData.temp) m.material.dispose()
    })
    this.scene.remove(group)
    this.dirty = true
  }
  rebuild(s, net) {
    const retained = retainAttractions(s, this.world)
    const scenery = retainScenery(s, this.world)
    this.clear(this.world)
    this.s = s
    this.world = new T.Group()
    this.anims = []
    this.trains = []
    invalidateMap(s)
    bakeLights(s)
    this.lake = buildScenery(s, this.world, this.anims, scenery, net)
    attractions(s, this.world, this.anims, this.trains, retained)
    this.rideSeats = new RideSeats(this.world, this.trains)
    this.sceneryShadows.prepare(this.world)
    this.cache.prepare(this)
    this.walkCache.prepare(this)
    this.scene.add(this.world)
    drawDraft(this, s.draft, null, false)
    this.renderer.shadowMap.needsUpdate = true
    this.cameraChanged = true
  }
  hideGhost() {
    if (this.ghost) this.ghost.visible = false
  }
  showGhost(type, x, z, rot, valid) {
    if (this.ghost?.name !== type) {
      this.clear(this.ghost)
      let ghost = (this.ghost = new T.Group()),
        anims = []
      let b = { type, x: 0, z: 0, id: -1, rot: 0, color: goods[type].color }
      attractions({ objects: [b], land: {} }, ghost, anims, [])
      for (let f of anims) f(0, 0)
      ghost.name = type
      let mat = new T.MeshLambertMaterial({
        flatShading: true,
        transparent: true,
        opacity: 0.69,
        vertexColors: true,
      })
      mat.userData.temp = true
      ghost.traverse((m) => {
        if (m.isMesh) {
          m.castShadow = false
          m.material = mat
        }
      })
      this.scene.add(ghost)
    }
    this.ghost.visible = valid
    this.ghost.position.set(x, height(this.s, x, z), z)
    this.ghost.rotation.y = (rot * PI) / 2
  }

  updateTrees() {
    // Off-camera trees still cast shadows and appear in water. Keep the same
    // instances in every pass and only rewrite the buffers on a design edit.
    const reserved = this.s.draft?.reserved
    const pos = V()
    for (let child of this.world.children) {
      let trees = child.userData.forest
      if (!trees) continue
      child.count = 0
      child.userData.reflectedCount = 0
      for (let m of trees) {
        pos.setFromMatrixPosition(m)
        if (reserved?.[Math.round(pos.x) + ',' + Math.round(pos.z)] !== undefined) continue
        child.setMatrixAt(child.count++, m)
        if (m.nearLake) child.userData.reflectedCount++
      }
      child.instanceMatrix.needsUpdate = true
    }
    this.treesDirty = false
  }
  frame(dt, now, reduced = false) {
    this.players.prepare(this, now)
    const following = this.walk?.watch || this.walk?.friend || null
    if (following !== this.following || (following && this.prevRide !== this.riding)) {
      this.following = following
      this.approach = following && !reduced ? new FollowMove(this) : null
      this.cameraChanged = true
    }
    // Dissolve after passing the turnstile. A straight camera flight would
    // clip through roofs, safety gates and underground station walls.
    if (reduced || !this.walk?.attached || !this.riding) this.boardedAt = undefined
    else if (this.prevRide !== this.riding && this.camera === this.walkCam) {
      this.palette.freeze()
      this.boardedAt = now
    }
    const boarding = this.boardedAt === undefined ? 1 : Math.min(1, (now - this.boardedAt) / 400)
    // The camera runs on real time, even while the park is paused.
    if (this.approach || this.boardedAt !== undefined) this.cameraChanged = true
    if (boarding === 1) this.boardedAt = undefined
    if (!dt && !this.dirty && !this.cameraChanged && this.prevRide === this.riding) {
      if (this.budget.last != null) this.budget.reset()
      return
    }
    this.dirty = false
    let s = this.s
    const ride =
      this.riding && this.world.children.find((o) => o.userData.b?.id === this.riding)?.userData
    const seat = ride?.seats?.[this.trainIndex || 0] || ride?.seat
    const party = seat && this.walk && !this.walk.watch ? rideParty(s, this.ownTicket) : null
    for (let f of this.anims) f(s.time, dt)
    this.rideSeats?.update(s)
    const rider = seat && this.walk && (this.walk.watch || this.ownTicket?.id)
    const place = rider && this.rideSeats.occupied.get(rider)
    const walker = !seat && this.walk
    const firstPerson = !!(walker || seat)
    const tier = this.budget.tier
    const moving = !!(this.cameraChanged || seat || this.prevRide !== this.riding)
    // A paused follow can redraw the exact same pose. Keep its shading stable
    // when the camera lands, while still adapting to manual pans and zooms.
    if (!this.supersample)
      this.budget.observe(
        now,
        (dt > 0 || (moving && !following)) && !globalThis.document?.hidden,
        moving,
      )
    if (this.budget.tier !== tier) this.cameraChanged = true
    this.setPixelSize(firstPerson)
    if (walker) walker.floor = walkHeight(s, walker)
    if (this.site) this.site.visible = !firstPerson
    const cut = !!this.cut && !firstPerson
    if (this.world.userData.cut !== cut) {
      this.world.userData.cut = cut
      for (const child of this.world.children) {
        if (child === this.grid) continue
        let d = child.userData
        child.visible = d.basement ? cut : !cut || !!(d.b?.blueprint || d.subsurface)
        if (d.b?.blueprint) for (const m of child.children) if (m.userData.cover) m.visible = !cut
      }
      this.renderer.shadowMap.needsUpdate = true
    }
    if (walker) {
      this.camera = this.walkCam
      this.camera.position.set(walker.x, walker.floor + 0.695 + walker.bob, walker.z)
      this.camera.rotation.set(walker.pitch, -walker.yaw, 0, 'YXZ')
      this.scene.fog.near = 8
      this.scene.fog.far = 74
    } else if (seat) {
      this.camera = this.rideCam
      if (place) seatCamera(this.camera, place)
      else {
        const { anchor, eye, look } = seat
        this.camera.position.copy(anchor.localToWorld(eye.clone()))
        this.camera.up.set(0, 1, 0).transformDirection(anchor.matrixWorld)
        this.camera.lookAt(anchor.localToWorld(look.clone()))
      }

      this.scene.fog.near = 10
      this.scene.fog.far = 78
    } else {
      this.camera = this.cam
      this.scene.fog.near = this.orbitDistance + (this.perspective ? -7 : 5)
      this.scene.fog.far = this.orbitDistance + (this.perspective ? 62 : 78)
    }
    if (party) this.players.draw(this, walker, party, cut)
    if (seat) {
      this.camera.rotateY(this.lookYaw || 0)
      this.camera.rotateX(this.lookPitch || 0)
    }
    let observer = walker
    if (this.approach) {
      const destination = this.camera
      this.camera = this.approach.sample(destination, this.scene.fog, now)
      if (this.camera === destination) this.approach = null
      else {
        // Keep the person in sight until the lens actually reaches them.
        const { x, y, z } = this.camera.position
        observer = { x, z, floor: y - 0.695, descending: true }
      }
    }
    const moved = this.cameraChanged || seat || this.prevRide !== this.riding
    if (moved) {
      this.camera.updateMatrixWorld()
      this.cameraChanged = false
    }
    this.animatePeople(
      s.time,
      observer,
      this.friends?.length,
      this.camera,
      this.canvas.height,
      cut || !this.world.visible,
      this.reflections && !this.lowPower ? this.lake?.userData.level : undefined,
      this.lowPower,
      this.world.visible ? this.rideSeats?.occupied : null,
      seat && !this.approach ? rider || -1 : null,
    )
    if (!party) this.players.draw(this, observer, party, cut)
    this.sky.visible =
      this.peaks.visible =
      this.clouds.visible =
        firstPerson || (this.perspective && !cut)
    this.sky.position.copy(this.camera.position)
    const center = this.approach?.center || this.camera.position
    this.peaks.position.set(center.x, 0, center.z)
    this.peaks.scale.setScalar(firstPerson ? 1 : 1.55)
    this.clouds.position.copy(this.camera.position)
    this.clouds.position.y = Math.max(0, this.camera.position.y - 9)
    this.clouds.rotation.y = s.time * 0.0014
    const shower = lightScene(this, cut)
    // Keep moving rides and their shadows on the same simulation frame.
    // Pausing and orbiting alone can reuse the last shadow map.
    if (dt && now - this.lastFrame < 36 && !cut) this.quickFrames++
    else this.quickFrames = 0
    this.lastFrame = now
    restoreTrees(this)
    if (this.treesDirty) {
      this.updateTrees()
      this.cache.valid = this.walkCache.valid = false
      if (this.sceneryShadows) this.sceneryShadows.invalid = true
      this.renderer.shadowMap.needsUpdate = true
    }
    this.sceneryShadows?.update(this, cut)
    updateAttractionDetail(this)
    atmosphere.roofs.value = this.rain.update(this, shower, reduced)
    this.water.update(this, this.renderer.shadowMap.needsUpdate)
    const cache = walker ? this.walkCache : this.cache
    const cached = cache.use(this, cut, now)
    // A paused park still needs the final sharp frame after a wheel gesture.
    if (cached && cache.ratio.value !== 1) this.dirty = true
    // The expanded map cache needs the trees just outside the view too.
    if (!cached || !cache.pan) optimizeTrees(this)
    if (dt && !cut && !this.lowPower) this.renderer.shadowMap.needsUpdate = true
    this.prevRide = this.riding
    this.palette(this.scene, this.camera, {
      finish: this.finish,
      indexed: this.indexed,
      lowPower: this.lowPower,
      multisample: this.budget.tier === 0,
      cache: cached ? cache : null,
      boarding,
    })
  }
}
