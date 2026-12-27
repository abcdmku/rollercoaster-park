import * as T from 'three'
import { restoreAttractionDetail } from './rideDetail.js'

// The sun points in one of three fixed directions. Keep the expensive forest,
// buildings and support structures in a reusable depth map. Only moving parts
// have to draw into Three's live shadow map on each simulation step.
const scenery = 1
const moving = 2
const staticDepth = { value: null }
export const lowPower = { value: false }

export class SceneryShadows {
  constructor(sun) {
    const depthTexture = new T.DepthTexture(1, 1)
    depthTexture.compareFunction = T.LessEqualCompare
    depthTexture.magFilter = depthTexture.minFilter = T.LinearFilter
    this.map = new T.WebGLRenderTarget(1, 1, { format: T.RedFormat, depthTexture })
    this.depth = new T.MeshDepthMaterial({ colorWrite: false, side: T.DoubleSide })
    sun.shadow.camera.layers.set(moving)
    sun.shadow.camera.updateProjectionMatrix()
    this.staticOnly = false
    this.invalid = true
  }
  prepare(world) {
    world.traverse((o) => {
      if (o.castShadow) o.layers.enable(o.userData.staticShadow ? scenery : moving)
    })
    this.invalid = true
  }
  update({ renderer, scene, sun, world, lowPower: economy, supersample }, cut) {
    const { shadow } = sun
    const { camera } = shadow
    const size = Math.min(renderer.capabilities.maxTextureSize, economy ? 1536 : 3072)
    const liveSize = economy ? size : supersample ? 2048 : 1536
    // In economy mode Three can sample the scenery map directly. Never let its
    // live pass clear that target or leave the last frame's car shadows in it.
    if (economy) renderer.shadowMap.needsUpdate = false
    if (
      !this.invalid &&
      this.cut === cut &&
      this.staticOnly === !!economy &&
      shadow.mapSize.x === liveSize &&
      this.map.width === size &&
      camera.position.equals(sun.position)
    )
      return
    if (this.staticOnly !== !!economy) {
      if (economy) shadow.map?.dispose()
      shadow.map = economy ? this.map : null
      shadow.autoUpdate = !economy
      shadow.needsUpdate = !economy
      this.staticOnly = !!economy
    }
    shadow.mapSize.set(liveSize, liveSize)
    this.map.setSize(size, size)
    const old = scene.overrideMaterial
    const target = renderer.getRenderTarget()
    try {
      // Use the exact same projection for both maps, including the normal bias.
      // Refresh the projection here even when the live pass is disabled.
      sun.updateMatrixWorld()
      sun.target.updateMatrixWorld()
      shadow.updateMatrices(sun)
      camera.layers.set(scenery)
      scene.overrideMaterial = this.depth
      renderer.shadowMap.needsUpdate = false
      renderer.setRenderTarget(this.map)
      if (world) restoreAttractionDetail(world)
      renderer.render(scene, camera)
      staticDepth.value = this.map.depthTexture
      this.invalid = false
      this.cut = cut
    } finally {
      renderer.setRenderTarget(target)
      renderer.shadowMap.needsUpdate = !economy
      scene.overrideMaterial = old
      camera.layers.set(moving)
    }
  }
}

// Compare the two depths at the same point. Taking the darker coverage avoids
// double-darkening a wall when a moving car passes through an existing shadow.
const filter = `
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(SHADOWMAP_TYPE_PCF)
    uniform sampler2DShadow staticDepth;
    uniform bool lowPower;
    float parkShadow(sampler2DShadow liveMap, vec2 size, float intensity, float bias, float radius, vec4 coord){
      vec3 uv=coord.xyz/coord.w;
      uv.z+=bias;
      if(any(lessThan(uv,vec3(0.)))||any(greaterThan(uv,vec3(1.)))) return 1.;
      if(lowPower) return mix(1.,texture(staticDepth,uv),intensity);
      vec2 r=vec2(radius*.44)/vec2(textureSize(staticDepth,0));
      float fixedShade=.25*(
        texture(staticDepth,uv+vec3( r.x, r.y,0.))+
        texture(staticDepth,uv+vec3(-r.x, r.y,0.))+
        texture(staticDepth,uv+vec3( r.x,-r.y,0.))+
        texture(staticDepth,uv+vec3(-r.x,-r.y,0.)));
      float movingShade=texture(liveMap,uv);
      return mix(1.,min(fixedShade,movingShade),intensity);
    }
  #else
    #define parkShadow getShadow
  #endif`

const lights = T.ShaderChunk.lights_fragment_begin.replace(
  'receiveShadow ) ? getShadow( directionalShadowMap',
  'receiveShadow && dot(geometryNormal,directLight.direction)>0. ) ? parkShadow( directionalShadowMap',
)
export function shadePark(shader) {
  shader.uniforms.staticDepth = staticDepth
  shader.uniforms.lowPower = lowPower
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + filter)
    .replace('#include <lights_fragment_begin>', lights)
}
