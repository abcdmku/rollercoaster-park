import * as T from 'three'
import { DAY, rng, weather } from './park.js'

// Use park time, including for the short build-up and tail of a shower. Loading
// a save or joining a running park must give both players the same weather.
export function rainfall(s) {
  if (weather(s).sky !== 'rain') return 0
  const phase = s.time % DAY
  const rise =
    weather({ mode: s.mode, time: s.time - DAY }).sky === 'rain'
      ? 1
      : T.MathUtils.smoothstep(phase, 0, 2.5)
  const fall =
    weather({ mode: s.mode, time: s.time + DAY }).sky === 'rain'
      ? 1
      : T.MathUtils.smoothstep(DAY - phase, 0, 3)
  return rise * fall * (0.85 + 0.15 * Math.sin(s.time * 0.91))
}

const coverShader = `
  uniform sampler2D roofs;
  float coverHeight(vec2 point) {
    return 31.9-texture2D(roofs,point*vec2(1.,-1.)/68.+.5).r*48.;
  }
`

// Shared by exposed paving and lakes. Separate the centres within each cell
// so adjacent rings can never clip each other at the tile boundary.
export const rippleShader = `
  ${coverShader}
  float impacts(vec2 p, float t) {
    vec2 cell=floor(p);
    vec3 h=fract(cell.xyx*vec3(.0973,.1137,.1099));
    h+=dot(h,h.zyx+19.19);
    h=fract((h.xxy+h.yzz)*h.zyx);
    float age=fract(t*(.75+h.z*.38)+h.x);
    vec2 d=fract(p)-.5-(h.yz-.5)*.48;
    float r=length(d);
    float ring=1.-smoothstep(.015,.041,abs(r-age*.55));
    float drop=1.-smoothstep(.01,.067,r);
    return (ring+drop*(1.-smoothstep(.01,.09,age)))*(1.-smoothstep(.04,.46,age));
  }
`

// A single draw of narrow camera-facing ribbons. Every drop has a fixed
// trajectory in the park, so turning the camera changes its apparent slant.
function makeDrops() {
  const geometry = new T.InstancedBufferGeometry()
  const count = 19400
  const seeds = new Float32Array(count * 4)
  const random = rng(5301)
  for (let i = 0; i < seeds.length; i++) seeds[i] = random()
  geometry.setAttribute('seed', new T.InstancedBufferAttribute(seeds, 4))
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3),
  )
  geometry.setIndex([0, 1, 2, 2, 1, 3])
  geometry.instanceCount = count
  const mat = new T.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      amount: { value: 0 },
      dim: { value: 0 },
      pixels: { value: new T.Vector2() },
      roofs: { value: null },
    },
    depthWrite: false,
    transparent: true,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      uniform float time,amount,dim;
      ${coverShader}
      uniform vec2 pixels;
      attribute vec4 seed;
      varying float strength;
      void main(){
        float age=fract(seed.z+time*(.41+.18*seed.w));
        float height=18.-age*19.;
        vec2 wind=vec2(.15,.045)+vec2(.028,.019)*sin(time*1.6);
        vec2 ground=(seed.xy-.5)*68.-height*wind;
        // A second, lower volume adds nearby streaks to eye-level views.
        // Wrap on a fixed world grid so the shower doesn't turn with you.
        bool local=gl_InstanceID>=18000;
        float edge=1.;
        if(local){
          height=mod(height-cameraPosition.y+3.,9.5)-3.+cameraPosition.y;
          vec2 delta=mod(seed.xy*16.-height*wind-cameraPosition.xz+8.,16.)-8.;
          ground=cameraPosition.xz+delta;
          edge=1.-smoothstep(5.5,8.,length(delta));
        }
        float roof=coverHeight(ground);
        vec3 head=vec3(ground.x,height,ground.y);
        vec4 front=viewMatrix*vec4(head,1.);
        vec4 tail=viewMatrix*vec4(head+vec3(-wind.x,1.,-wind.y)*(.105+.25*seed.w),1.);
        vec4 a=projectionMatrix*front;
        vec4 b=projectionMatrix*tail;
        float depth=-front.z;
        if(height < max(roof,-.24) || depth<.58 || b.w<=.01){
          gl_Position=vec4(2.,2.,2.,1.);
          return;
        }
        vec2 line=(b.xy/b.w-a.xy/a.w)*pixels*.5;
        float len=max(.01,length(line));
        vec2 dir=line/len;
        vec2 offset=dir*min(len,18.)*position.y+vec2(dir.y,-dir.x)*position.x*(.38+.21*seed.w);
        gl_Position=a;
        gl_Position.xy+=offset*2.*a.w/pixels;
        float nearFade=isOrthographic?1.:smoothstep(.58,1.6,depth)*(1.-smoothstep(9.,24.,depth));
        float glint=.65+.35*sin(seed.x*135.+time*3.);
        strength=amount*nearFade*glint*(.58+.21*seed.w)*(1.-.81*position.y)*min(1.,len*.64)*edge;
        strength*=1.-smoothstep(11.,18.,height);
      } `,
    fragmentShader: `
      uniform float dim;
      varying float strength;
      void main(){
        gl_FragColor=vec4(mix(vec3(.82,.93,1.),vec3(.53,.74,1.),dim),strength);
      }
    `,
  })
  const mesh = new T.Mesh(geometry, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 9
  mesh.userData.noMirror = true
  return mesh
}

// An overhead depth map stops drops at actual roofs, trees and platforms.
// Build it lazily, and reuse it until construction or moving attractions
// require another sample. The normal camera depth handles foreground objects.
export class Rain {
  constructor(scene) {
    this.scene = scene
  }
  init() {
    this.overhead = new T.OrthographicCamera(-34, 34, 34, -34, 0.1, 48.1)
    this.overhead.position.set(0, 32, 0)
    this.overhead.up.set(0, 0, -1)
    this.overhead.lookAt(0, 0, 0)
    this.cover = new T.WebGLRenderTarget(768, 768, { depthTexture: new T.DepthTexture(768, 768) })
    this.depth = new T.MeshDepthMaterial({ side: T.DoubleSide })
    this.drops = makeDrops()
    this.drops.material.uniforms.roofs.value = this.cover.depthTexture
    this.scene.add(this.drops)
  }
  scan({ world, renderer, s }) {
    const { scene } = this
    const original = scene.overrideMaterial,
      target = renderer.getRenderTarget()
    const hidden = []
    for (const o of [...scene.children, ...world.children]) {
      if (
        o.visible &&
        ((o.parent === scene && o !== world) ||
          (o.isInstancedMesh && !o.userData.forest) ||
          o.userData.basement)
      ) {
        o.visible = false
        hidden.push(o)
      }
    }
    try {
      scene.overrideMaterial = this.depth
      renderer.setRenderTarget(this.cover)
      renderer.render(scene, this.overhead)
      this.worldId = world.id
      this.last = s.time
    } finally {
      scene.overrideMaterial = original
      for (const o of hidden) o.visible = true
      renderer.setRenderTarget(target)
    }
  }
  update(view, amount, reduced) {
    if (!amount) {
      if (this.drops) this.drops.visible = false
      return null
    }
    if (!this.drops) this.init()
    if (
      this.worldId !== view.world.id ||
      Math.abs(view.s.time - this.last) > (view.quickFrames > 4 ? 0.28 : 1.5)
    )
      this.scan(view)
    this.drops.visible = true
    const u = this.drops.material.uniforms
    u.time.value = view.s.time
    u.amount.value = amount * (reduced ? 0.65 : 1)
    u.dim.value = view.lighting / 2
    view.renderer.getDrawingBufferSize(u.pixels.value)
    this.drops.geometry.instanceCount = Math.floor(
      (view.camera.isOrthographicCamera ? 5850 : 19400) * (reduced ? 0.4 : 1),
    )
    return this.cover.depthTexture
  }
}
