import * as T from 'three'
import { atmosphere } from './lighting.js'

// Fast mode uses fixed sun shadows. Cache the opaque, immobile part of the
// park, including its depth, so trains can still pass behind individual rails.
const layer = 8

export class SceneryCache {
  constructor() {
    this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.scene = new T.Scene()
    this.surface = new T.WebGLRenderTarget(1, 1, {
      depthTexture: new T.DepthTexture(1, 1),
      minFilter: T.NearestFilter,
      magFilter: T.NearestFilter,
    })
    const copy = new T.ShaderMaterial({
      uniforms: {
        colorMap: { value: this.surface.texture },
        depthMap: { value: this.surface.depthTexture },
      },
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform sampler2D colorMap,depthMap;
        void main(){
          ivec2 p=ivec2(gl_FragCoord.xy);
          gl_FragColor=texelFetch(colorMap,p,0);
          gl_FragDepth=texelFetch(depthMap,p,0).x;
        }`,
      depthFunc: T.AlwaysDepth,
    })
    this.scene.add(new T.Mesh(new T.PlaneGeometry(2, 2), copy))
    this.transform = new T.Matrix4()
    this.projection = new T.Matrix4()
    this.fixed = []
  }
  prepare(view) {
    this.valid = this.still = false
    this.fixed.length = 0
    view.sun.layers.enable(layer)
    view.fill.layers.enable(layer)
    view.world.traverse((object) => {
      if (!object.isMesh || object.material.transparent) return
      if (!object.userData.staticShadow && !object.userData.ground) return
      object.layers.enable(layer)
      this.fixed.push(object)
    })
  }
  // A moving camera draws directly without populating a throwaway texture.
  // Rain impacts, animated night lights, cutaways and construction drafts
  // also require a live surface.
  use(view, cut) {
    if (
      !view.lowPower ||
      cut ||
      view.s.draft ||
      atmosphere.shower.value ||
      view.lighting !== 0 ||
      view.approach ||
      view.riding ||
      !view.world.visible
    ) {
      this.valid = this.still = false
      return false
    }
    const { camera, canvas } = view
    const sky = atmosphere.cloudCover.value
    if (
      !this.still ||
      this.width !== canvas.width ||
      this.height !== canvas.height ||
      this.sky !== sky ||
      !this.transform.equals(camera.matrixWorld) ||
      !this.projection.equals(camera.projectionMatrix)
    ) {
      this.width = canvas.width
      this.height = canvas.height
      this.sky = sky
      this.transform.copy(camera.matrixWorld)
      this.projection.copy(camera.projectionMatrix)
      this.still = true
      this.valid = false
      return false
    }
    return true
  }
  draw(renderer, scene, camera, target) {
    const mask = camera.layers.mask
    const clear = renderer.autoClear
    const background = scene.background
    try {
      if (!this.valid) {
        this.surface.setSize(target.width, target.height)
        renderer.setRenderTarget(this.surface)
        camera.layers.set(layer)
        renderer.render(scene, camera)
        camera.layers.mask = mask
        this.valid = true
      }
      renderer.setRenderTarget(target)
      renderer.render(this.scene, this.camera)
      renderer.autoClear = false
      scene.background = null
      for (const object of this.fixed) object.layers.disable(0)
      renderer.render(scene, camera)
    } finally {
      for (const object of this.fixed) object.layers.enable(0)
      camera.layers.mask = mask
      renderer.autoClear = clear
      scene.background = background
    }
  }
}
