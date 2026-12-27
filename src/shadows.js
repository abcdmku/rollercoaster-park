import * as T from 'three'

// The sun points in one of three fixed directions. Keep the expensive forest,
// buildings and support structures in a reusable depth map. Only moving parts
// have to draw into Three's live shadow map on each simulation step.
const scenery = 1
const moving = 2
const staticDepth = { value: null }

export class SceneryShadows {
  constructor(sun) {
    const depthTexture = new T.DepthTexture(1, 1)
    depthTexture.compareFunction = T.LessEqualCompare
    depthTexture.magFilter = depthTexture.minFilter = T.LinearFilter
    this.map = new T.WebGLRenderTarget(1, 1, { format: T.RedFormat, depthTexture })
    this.depth = new T.MeshDepthMaterial({ colorWrite: false, side: T.DoubleSide })
    sun.shadow.camera.layers.set(moving)
    sun.shadow.camera.updateProjectionMatrix()
    this.invalid = true
  }
  prepare(world) {
    world.traverse((o) => {
      if (o.castShadow) o.layers.enable(o.userData.staticShadow ? scenery : moving)
    })
    this.invalid = true
  }
  update({ renderer, scene, sun, lowPower, supersample }, cut) {
    const size = Math.min(renderer.capabilities.maxTextureSize, lowPower ? 1536 : 3072)
    const camera = sun.shadow.camera
    if (
      !this.invalid &&
      this.cut === cut &&
      this.map.width === size &&
      camera.position.equals(sun.position)
    )
      return
    const liveSize = lowPower ? 1024 : supersample ? 2048 : 1536
    sun.shadow.mapSize.set(liveSize, liveSize)
    this.map.setSize(size, size)
    const old = scene.overrideMaterial
    const target = renderer.getRenderTarget()
    try {
      // Use the exact same projection for both maps, including the normal bias.
      camera.position.copy(sun.position)
      camera.lookAt(sun.target.position)
      camera.layers.set(scenery)
      scene.overrideMaterial = this.depth
      renderer.shadowMap.needsUpdate = false
      renderer.setRenderTarget(this.map)
      renderer.render(scene, camera)
      staticDepth.value = this.map.depthTexture
      this.invalid = false
      this.cut = cut
    } finally {
      renderer.setRenderTarget(target)
      renderer.shadowMap.needsUpdate = true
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
    float parkShadow(sampler2DShadow liveMap, vec2 size, float intensity, float bias, float radius, vec4 coord){
      vec3 uv=coord.xyz/coord.w;
      uv.z+=bias;
      if(any(lessThan(uv,vec3(0.)))||any(greaterThan(uv,vec3(1.)))) return 1.;
      vec2 r=vec2(radius*.44)/vec2(textureSize(staticDepth,0));
      float fixedShade=size.x<=1024. ? texture(staticDepth,uv) : .25*(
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
  'getShadow( directionalShadowMap',
  'parkShadow( directionalShadowMap',
)
export function shadePark(shader) {
  shader.uniforms.staticDepth = staticDepth
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + filter)
    .replace('#include <lights_fragment_begin>', lights)
}
