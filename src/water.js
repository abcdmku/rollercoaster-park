import { T, V, Kit, lit } from './kit.js'
import { atmosphere } from './lighting.js'
import { rippleShader } from './rain.js'
import { shadePark } from './shadows.js'
import { ground, height } from './park.js'

// Water tiles stay level so the boardwalk and land tools share their exact edges.
export class Lake {
  constructor() {
    this.kit = new Kit()
    this.shore = []
    this.levels = new Map()
    this.patches = new Map()
  }
  tile(s, x, y, z) {
    const land = (i, j) =>
      ground(s, x + i, z + j).kind !== 'water' || Math.abs(height(s, x + i, z + j) - 0.18 - y) > 0.01
    const edge = [land(-1, 0), land(1, 0), land(0, -1), land(0, 1)]
    this.levels.set(y, (this.levels.get(y) || 0) + 1)
    const corner = (i, j) => V(x + i * 0.5, y, z + j * 0.5)
    const id = Math.floor(x / 5) + ',' + Math.floor(z / 5) + ',' + y
    if (!this.patches.has(id)) this.patches.set(id, new T.Box3())
    this.patches.get(id).expandByPoint(corner(-1, -1)).expandByPoint(corner(1, 1))
    this.kit.face(0x148eae, corner(-1, -1), corner(-1, 1), corner(1, 1), corner(1, -1))
    for (let i = 0; i < 4; i++) this.shore.push(...edge)
  }
  build(scene) {
    if (!this.shore.length) return null
    const m = this.kit.mesh(waves)
    m.geometry.setAttribute('bank', new T.Float32BufferAttribute(this.shore, 4))
    m.castShadow = false
    // The most common water level gets the reflection pass. Raised ponds use the sky.
    m.userData.level = [...this.levels].sort((a, b) => b[1] - a[1])[0][0]
    m.userData.patches = [...this.patches.values()].filter((box) => box.min.y === m.userData.level)
    scene.add(m)
    return m
  }
}

const waves = lit.clone()
const lakeUniforms = {
  lakeImage: { value: null },
  level: { value: 0 },
  reflected: { value: false },
}
waves.onBeforeCompile = (shader) => {
  shadePark(shader)
  Object.assign(shader.uniforms, atmosphere, lakeUniforms)
  const varyings = 'varying vec4 waterClip, banks; varying vec3 lakePos;\n'
  shader.vertexShader =
    varyings +
    'attribute vec4 bank;\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `
    #include <project_vertex>
    banks=bank;
    lakePos=position;
    waterClip=gl_Position;`,
    )
  shader.fragmentShader =
    varyings +
    `
    uniform sampler2D lakeImage;
    uniform float level,parkTime,lamps,shower;
    ${rippleShader}
    uniform bool reflected;
    uniform vec3 horizon,zenith,sunTint,sunVector;
    float waveNoise(vec2 p) {
      vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
  ` +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
    vec2 uv=lakePos.xz, f=fract(uv+.5);
    vec4 dist=vec4(f.x,1.-f.x,f.y,1.-f.y)+vec4(1.)-banks;
    float edge=min(min(dist.x,dist.y),min(dist.z,dist.w));
    float t=parkTime;
    float span=max(length(dFdx(uv)),length(dFdy(uv)));
    float detail=1.-smoothstep(.025,.095,span);
    vec2 p=mix(uv,floor(uv*38.)/38.,detail);
    float rip=sin(p.y*16.-p.x*8.+t*2.+sin(p.y*6.+p.x))*.5+sin(p.x*5.-p.y*29.-t*2.6+cos(p.x*5.))*.32;
    float wind=sin(p.x*13.-p.y*6.+t*1.6)*.54+cos(p.y*8.+t*2.5)*.4;
    float grain=waveNoise(floor(vec2(p.x*6.,(p.y-p.x*.29)*24.)+vec2(t*.48,0.)));
    grain=mix(.5,grain,detail);
    float foam=1.-smoothstep(.06,.14,edge+rip*.05);
    float shallows=1.-smoothstep(.0,.72,edge+wind*.107);
    vec3 eye=(isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition))*mat3(viewMatrix);
    vec2 lookup=waterClip.xy/waterClip.w*vec2(.5,-.5)+.5;
    float rings=shower>0. && coverHeight(uv)<lakePos.y+.08 ? impacts(p*1.21,t)*shower:0.;
    lookup.y+=rings*.008;
    lookup+=vec2(wind*.0017,rip*.0039)+(grain-.5)*vec2(.0019,.0045);
    vec3 sky=mix(horizon,zenith,.68);
    vec3 mirror=sky;
    if(reflected&&abs(lakePos.y-level)<.015)mirror=texture2D(lakeImage,clamp(lookup,.002,.998)).rgb;
    float shimmer=smoothstep(.81,1.09,rip*.5+grain*.7+wind*.24);
    vec3 base=outgoingLight*vec3(.46,.88,.96);
    base+=vec3(.021,.24,.13)*shallows*(1.-lamps*.78);
    float fr=.39+.32*pow(1.-abs(eye.y),3.);
    vec3 waterTint=mix(vec3(.47,.97,.96),vec3(.94,.81,1.),lamps);
    outgoingLight=mix(base,mirror*waterTint,fr+lamps*.15);
    outgoingLight+=vec3(.2,.67,.72)*(foam*.51+shimmer*.65*detail)*(.92-.65*lamps);
    outgoingLight*=.94+.16*grain+.045*rip;
    vec3 N=normalize(vec3(wind*.13,1.,rip*.17));
    float spec=pow(max(0.,dot(reflect(-eye,N),sunVector)),115.);
    outgoingLight+=rings*vec3(.39,.65,.84);
    outgoingLight+=sunTint*detail*(spec*(.18+.61*grain)+smoothstep(.978,1.,grain)*shimmer*.68);
    #include <opaque_fragment>`,
    )
}

// Mirror the camera, not the park. A second reflection in camera space restores
// handedness. Flip the image vertically in the water shader to undo that part.
export class Reflections {
  constructor() {
    this.target = new T.WebGLRenderTarget(1, 1)
    this.flip = new T.Matrix4().makeScale(1, -1, 1)
    this.mirror = new T.Matrix4()
    this.size = new T.Vector2()
    this.frustum = new T.Frustum()
    this.sky = new T.Color()
    this.corner = new T.Vector4()
    this.bounds = new T.Box3()
  }
  // Two widely separated ponds can share a single mesh, so its bounding
  // sphere is a poor test for whether water is actually on screen.
  visibleArea(lake, camera) {
    this.mirror.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.mirror)
    this.bounds.makeEmpty()
    for (const patch of lake.userData.patches) {
      if (!this.frustum.intersectsBox(patch)) continue
      const { min, max } = patch
      for (let i = 0; i < 4; i++) {
        const p = this.corner.set(i & 1 ? min.x : max.x, min.y, i & 2 ? min.z : max.z, 1)
        p.applyMatrix4(this.mirror)
        // When crossing the near plane, the projected corners no longer
        // bound the water. Keep the full pass while looking down from a pier.
        if (p.w <= 0) {
          this.bounds.min.set(-1, -1, 0)
          this.bounds.max.set(1, 1, 0)
          return true
        }
        this.bounds.expandByPoint(p.divideScalar(p.w))
      }
    }
    return !this.bounds.isEmpty()
  }
  crop(eye) {
    const { min, max } = this.bounds
    const { width, height, viewport } = this.target
    // Reflect only the water's screen rectangle, with room for ripple
    // distortion. Keep the texture dimensions stable as the camera turns.
    const x = Math.max(0, Math.floor(width * (0.48 + min.x / 2)))
    const y = Math.max(0, Math.floor(height * (0.48 - max.y / 2)))
    const w = Math.min(width, Math.ceil(width * (0.52 + max.x / 2))) - x
    const h = Math.min(height, Math.ceil(height * (0.52 - min.y / 2))) - y
    if (w < 1 || h < 1) return false
    viewport.set(x, y, w, h)
    this.mirror.makeScale(width / w, height / h, 1)
    this.mirror.setPosition((width - 2 * x - w) / w, (height - 2 * y - h) / h, 0)
    eye.projectionMatrix.premultiply(this.mirror)
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
    return true
  }
  update(view, redraw) {
    const { lake, camera, renderer, scene, s } = view
    lakeUniforms.reflected.value = false
    if (!lake?.visible || !view.reflections || view.lowPower) return
    const y = lake.userData.level
    if (camera.position.y <= y + 0.03 || !this.visibleArea(lake, camera)) return
    lakeUniforms.reflected.value = true
    if (!redraw && !view.supersample && Math.abs(this.lastTime - s.time) < 1 / 24) return
    this.lastTime = s.time
    if (this.eye?.type !== camera.type) this.eye = camera.clone()
    const eye = this.eye.copy(camera)
    eye.matrixAutoUpdate = false
    eye.matrix
      .multiplyMatrices(this.mirror.copy(this.flip).setPosition(0, y * 2, 0), camera.matrixWorld)
      .multiply(this.flip)
    eye.updateMatrixWorld(true)
    renderer.getDrawingBufferSize(this.size)
    const ratio = Math.min(0.56, 640 / this.size.x)
    this.target.setSize(
      Math.max(1, Math.round(this.size.x * ratio)),
      Math.max(1, Math.round(this.size.y * ratio)),
    )
    if (!this.crop(eye)) {
      lakeUniforms.reflected.value = false
      return
    }
    lakeUniforms.lakeImage.value = this.target.texture
    lakeUniforms.level.value = y
    const old = scene.background,
      needs = renderer.shadowMap.needsUpdate
    scene.background = this.sky.copy(atmosphere.zenith.value).lerp(atmosphere.horizon.value, 0.23)
    // Only reflect the park, excluding tool overlays and the sky dome.
    const hide = [...scene.children, ...view.world.children].filter(
      (m) =>
        m.visible &&
        (m === lake ||
          m.userData.noMirror ||
          m === view.grid ||
          m === view.ghost ||
          m === view.sky ||
          m === view.peaks ||
          m === view.clouds ||
          m === view.site ||
          m === view.guide),
    )
    const counts = []
    for (const m of view.world.children)
      if (m.userData.forest) {
        counts.push([m, m.count])
        m.count = m.userData.reflectedCount
      }
    for (const m of hide) m.visible = false
    atmosphere.mirrorHeight.value = y - 0.015
    renderer.shadowMap.needsUpdate = false
    renderer.setRenderTarget(this.target)
    try {
      renderer.render(scene, eye)
    } finally {
      renderer.setRenderTarget(null)
      renderer.shadowMap.needsUpdate = needs
      atmosphere.mirrorHeight.value = -100
      for (const [m, count] of counts) m.count = count
      for (const m of hide) m.visible = true
      scene.background = old
    }
  }
}
