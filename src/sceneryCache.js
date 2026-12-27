import * as T from 'three'
import { atmosphere } from './lighting.js'
import { optimizeTrees } from './world.js'

// In Fast the sun casts fixed shadows. Cache only opaque scenery, keeping
// depth so that a moving train can still pass behind individual rails.
const layer = 8
const sameOrientation = (a, b) => {
  for (let i = 0; i < 12; i++) if (Math.abs(a.elements[i] - b.elements[i]) > 1e-10) return false
  return true
}

export class SceneryCache {
  constructor() {
    this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.expanded = new T.OrthographicCamera()
    this.scene = new T.Scene()
    this.surface = new T.WebGLRenderTarget(1, 1, {
      depthTexture: new T.DepthTexture(1, 1),
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
    })
    this.offset = new T.Vector3()
    this.ratio = { value: 1 }
    this.fog = new T.Vector2()
    this.haze = new T.Color()
    const copy = new T.ShaderMaterial({
      uniforms: {
        colorMap: { value: this.surface.texture },
        depthMap: { value: this.surface.depthTexture },
        offset: { value: this.offset },
        ratio: this.ratio,
        fogRange: { value: this.fog },
        haze: { value: this.haze },
      },
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform highp sampler2D colorMap,depthMap;
        uniform vec3 offset,haze;
        uniform float ratio;
        uniform vec2 fogRange;
        void main(){
          vec2 at=gl_FragCoord.xy*ratio+offset.xy;
          ivec2 p=ivec2(at);
          vec4 color;
          float z=texelFetch(depthMap,p,0).x;
          if(ratio==1.) color=texelFetch(colorMap,p,0);
          else {
            // During a pinch keep flat paths continuous under feet and
            // shadows. Never interpolate across a rail or roof edge.
            color=texture(colorMap,at/vec2(textureSize(colorMap,0)));
            vec2 delta=fract(at)-.5;
            ivec2 stepTo=ivec2(sign(delta));
            float x=texelFetch(depthMap,p+ivec2(stepTo.x,0),0).x-z;
            float y=texelFetch(depthMap,p+ivec2(0,stepTo.y),0).x-z;
            if(max(abs(x),abs(y))<.0012) z+=dot(abs(delta),vec2(x,y));
          }
          if(z<1.){
            z+=offset.z;
            color.rgb=mix(color.rgb,haze,smoothstep(fogRange.x,fogRange.y,z));
          }
          gl_FragColor=color;
          gl_FragDepth=z;
        }`,
      depthFunc: T.AlwaysDepth,
    })
    this.scene.add(new T.Mesh(new T.PlaneGeometry(2, 2), copy))
    this.transform = new T.Matrix4()
    this.projection = new T.Matrix4()
    this.anchor = new T.Vector3()
    this.fixed = []
  }
  prepare(view) {
    this.valid = this.still = false
    this.fixed.length = 0
    this.forestView = { world: view.world, camera: this.expanded, lowPower: true }
    view.sun.layers.enable(layer)
    view.fill.layers.enable(layer)
    view.world.traverse((object) => {
      if (!object.isMesh || object.material.transparent) return
      if (!object.userData.staticShadow && !object.userData.ground) return
      // A fixed platform can still have chasing lights at night.
      if (object.geometry.attributes.bulb?.array.some((power) => power > 3)) return
      object.layers.enable(layer)
      this.fixed.push(object)
    })
  }
  use(view, cut, now = 0) {
    if (
      !view.lowPower ||
      cut ||
      view.s.draft ||
      atmosphere.shower.value ||
      view.approach ||
      view.riding ||
      !view.world.visible
    ) {
      this.valid = this.still = false
      return false
    }
    const { camera, canvas } = view
    const sky = atmosphere.cloudCover.value
    const pan = camera === view.parkCam && camera.isOrthographicCamera
    const entering = !this.still && camera === view.walkCam
    if (
      !this.still ||
      this.width !== canvas.width ||
      this.height !== canvas.height ||
      this.sky !== sky ||
      this.lighting !== view.lighting ||
      pan !== this.pan ||
      !(pan
        ? sameOrientation(this.transform, camera.matrixWorld)
        : this.transform.equals(camera.matrixWorld)) ||
      (!pan && !this.projection.equals(camera.projectionMatrix))
    ) {
      // Wait for a settled viewing angle. Don't build a new oversized
      // surface for every step of a rotation.
      this.width = canvas.width
      this.height = canvas.height
      this.pan = pan
      this.sky = sky
      this.lighting = view.lighting
      this.transform.copy(camera.matrixWorld)
      this.projection.copy(camera.projectionMatrix)
      this.lastScale = camera.projectionMatrix.elements[0]
      this.padX = pan ? Math.ceil(this.width * 0.25) : 0
      this.padY = pan ? Math.ceil(this.height * 0.25) : 0
      this.still = true
      this.valid = false
      // The first walk starts at a known viewpoint. Capture its scenery
      // immediately so the next frame only needs to draw live objects.
      if (!entering) return false
    }
    this.snapX = this.snapY = 0
    this.ratio.value = 1
    this.offset.set(this.padX, this.padY, 0)
    if (!pan) return true

    // Translating an orthographic camera moves every point by exactly
    // the same number of pixels, regardless of height. Round the *total*
    // displacement, never the input deltas, so a slow drag stays responsive.
    const v = camera.matrixWorldInverse.elements
    const p = this.projection.elements
    const live = camera.projectionMatrix.elements
    const zoom = p[0] / live[0]
    const dx = (v[12] - this.anchor.x) * p[0] * this.width * 0.5
    const dy = (v[13] - this.anchor.y) * p[5] * this.height * 0.5
    const x = Math.round(dx),
      y = Math.round(dy)
    const depth = (v[14] - this.anchor.z) * p[10] * 0.5
    const scaling = zoom !== 1
    const slackX = this.padX + (1 - zoom) * this.width * 0.5
    const slackY = this.padY + (1 - zoom) * this.height * 0.5
    // Re-render at the final scale once the wheel or pinch stops. A
    // rotation, a change of lens shape or leaving the margin also needs
    // a full capture. Perspective cameras never use this approximation.
    if (this.lastScale !== live[0]) this.settle = now + 110
    const invalidScale =
      scaling &&
      (zoom < 0.66 || now >= this.settle || Math.abs(dx) + 1 > slackX || Math.abs(dy) + 1 > slackY)
    this.lastScale = live[0]
    if (
      !this.valid ||
      invalidScale ||
      Math.abs(zoom - p[5] / live[5]) > 1e-8 ||
      (!scaling && (Math.abs(x) > this.padX || Math.abs(y) > this.padY))
    ) {
      this.anchor.set(v[12], v[13], v[14])
      this.projection.copy(camera.projectionMatrix)
      this.valid = false
    } else if (scaling) {
      this.offset.set(slackX - dx, slackY - dy, depth)
      this.ratio.value = zoom
    } else {
      this.offset.set(this.padX - x, this.padY - y, depth)
      // Align live trains, guests and water to the exact same pixel centres.
      this.snapX = ((x - dx) * 2) / this.width
      this.snapY = ((y - dy) * 2) / this.height
    }
    return true
  }
  capture(renderer, scene, camera, target) {
    const { fog } = scene
    const near = fog?.near,
      far = fog?.far
    this.surface.setSize(target.width + 2 * this.padX, target.height + 2 * this.padY)
    renderer.setRenderTarget(this.surface)
    let eye = camera
    if (this.pan) {
      eye = this.expanded.copy(camera)
      const p = eye.projectionMatrix
      p.elements[0] *= target.width / this.surface.width
      p.elements[5] *= target.height / this.surface.height
      eye.projectionMatrixInverse.copy(p).invert()
      optimizeTrees(this.forestView)
      // Move the fog calculation to the copy pass. Vertical scrolling
      // changes eye-space depth, even though the projection stays fixed.
      if (fog) {
        fog.near = camera.far + 1
        fog.far = camera.far + 2
      }
    }
    const mask = eye.layers.mask
    try {
      eye.layers.set(layer)
      renderer.render(scene, eye)
      this.valid = true
    } finally {
      eye.layers.mask = mask
      if (fog) {
        fog.near = near
        fog.far = far
      }
    }
  }
  draw(renderer, scene, camera, target) {
    const clear = renderer.autoClear
    const background = scene.background
    const p = camera.projectionMatrix.elements
    const px = p[12],
      py = p[13]
    try {
      if (!this.valid) this.capture(renderer, scene, camera, target)
      this.fog.set(2, 3)
      if (this.pan && scene.fog) {
        const range = camera.far - camera.near
        this.fog.set((scene.fog.near - camera.near) / range, (scene.fog.far - camera.near) / range)
        this.haze.copy(scene.fog.color)
      }
      renderer.setRenderTarget(target)
      renderer.render(this.scene, this.camera)
      renderer.autoClear = false
      scene.background = null
      for (const object of this.fixed) object.layers.disable(0)
      p[12] += this.snapX
      p[13] += this.snapY
      renderer.render(scene, camera)
    } finally {
      p[12] = px
      p[13] = py
      for (const object of this.fixed) object.layers.enable(0)
      renderer.autoClear = clear
      scene.background = background
    }
  }
}
