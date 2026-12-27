import { T, V, Kit, polar, white, shade, gold, red, teal, wood, pennant } from './kit.js'
import { TAU, rng } from './park.js'
import { atmosphere } from './lighting.js'

export function skyDome() {
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: atmosphere,
    vertexShader: `varying vec3 skyRay;
      void main(){
        skyRay=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader: `varying vec3 skyRay;
      uniform float phase,cloudCover,parkTime;
      uniform vec3 sunVector,horizon,zenith;
      float hash(vec3 p) {
        vec3 q=fract(p*vec3(.1031,.103,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      void main(){
        vec3 d=normalize(skyRay);
        float night=step(1.5,phase);
        float sun=max(0.,dot(sunVector,d));
        vec3 col=mix(horizon,zenith,pow(smoothstep(-.15,.74,d.y),.43));
        vec3 warm=mix(vec3(1.,.71,.35),vec3(.34,.47,.82),night);
        col+=warm*(pow(sun,12.)*.33+pow(sun,90.)*.53)*(1.-cloudCover);
        if(night>.5){
          vec3 p=d*175.;
          float star=hash(floor(p));
          col+=vec3(.92,.94,1.)*step(.992,star)*(.74+.26*sin(parkTime*.8+star*937.))
            *(1.-smoothstep(.09,.31,length(fract(p)-.5)))*smoothstep(.05,.34,d.y);
        }
        col=mix(col,mix(vec3(1.,.95,.68),vec3(.78,.94,1.),night),smoothstep(.9989,.9991,sun)*(1.-cloudCover));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  })
  const sky = new T.Mesh(new T.SphereGeometry(85, 32, 18), material)
  sky.renderOrder = 5
  sky.frustumCulled = false
  return sky
}

// Three rings of faceted ridges hide the edge of the board in a front seat.
export function backdrop() {
  const group = new T.Group(),
    r = rng(758)
  for (let layer = 0; layer < 3; layer++) {
    const k = new Kit(),
      count = 119 + layer * 34,
      crest = [],
      rock = [],
      base = []
    for (let i = 0; i < count; i++) {
      const a = (i * TAU) / count,
        range = 83 - layer * 11 + 3.8 * r()
      const h =
        (0.28 + 0.72 * Math.pow(Math.sin(a * (4 + layer) + layer), 2)) * [15.6, 8.2, 4.5][layer] +
        r() * [4.9, 2.6, 1.4][layer]
      crest.push(polar(range, a, h))
      rock.push(polar(range - 5 - r() * 4, a + 0.011, h * (0.61 + r() * 0.27)))
      base.push(polar(range - 14, a, -1.6))
    }
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count,
        snow = !layer && crest[i].y > 13.7
      const c = [0x889bca, 0x5998be, 0x307f7d][layer],
        cap = snow ? white : c
      k.face(shade(cap, 0.67 + r() * 0.5), crest[i], rock[i], crest[j])
      k.face(shade(cap, 0.71 + r() * 0.4), crest[j], rock[i], rock[j])
      k.face(shade(c, 0.61 + r() * 0.66), rock[i], base[i], rock[j])
      k.face(shade(c, 0.67 + r() * 0.49), rock[j], base[i], base[j])
    }
    const material = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false })
    material.customProgramCacheKey = () => 'ridge' + layer
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, atmosphere)
      shader.vertexShader =
        'varying float high;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nhigh=position.y;',
        )
      shader.fragmentShader =
        'varying float high;uniform vec3 zenith,horizon;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        vec3 haze=mix(horizon,zenith,.53);
        float fade=(1.-smoothstep(-1.,10.,high))*.22;
        outgoingLight=mix(outgoingLight,haze,${[0.32, 0.27, 0.16][layer]}+fade);
        #include <opaque_fragment>`,
        )
    }
    const m = k.mesh(material)
    m.castShadow = m.receiveShadow = false
    m.onBeforeRender = () => {
      material.color
        .copy(atmosphere.horizon.value)
        .lerp(atmosphere.zenith.value, 0.37)
        .multiplyScalar(1.19)
    }
    group.add(m)
  }
  return group
}
// Compose billows in five shade bands on a shared, nearest-filtered atlas.
// Each bank has its own silhouette and position in the sky.
function cloudAtlas(random) {
  const w = 128,
    h = 64,
    rows = 8
  const bytes = new Uint8Array(w * h * rows * 4)
  for (let bank = 0; bank < rows; bank++) {
    const draw = (cx, cy, rx, ry, light) => {
      for (let j = Math.floor(cy - ry); j <= cy + ry; j++)
        for (let i = Math.floor(cx - rx); i <= cx + rx; i++) {
          const x = (i - cx) / rx,
            y = (j - cy) / ry,
            d = x * x + y * y
          if (i < 0 || i >= w || j < 0 || j >= h || d > 1) continue
          const k = 4 * ((bank * h + j) * w + i)
          const v = Math.sqrt(1 - d) * 0.42 + y * 0.71 - x * 0.32 + light
          bytes[k] = v > 0.94 ? 254 : v > 0.54 ? 224 : v > 0.1 ? 155 : v > -0.22 ? 85 : 30
          bytes[k + 3] = 255
        }
    }
    const cx = 48 + random() * 31
    draw(64, 14, 60, 7, 0)
    for (let i = 0; i < 9; i++) {
      const x = 19 + i * 11
      const r = 6 + Math.max(0, 1 - Math.abs(x - cx) / 40) * (11 + random() * 12)
      draw(x, 14 + r * 0.71, 10 + random() * 8, r, 0.21)
    }
    for (let i = 0; i < 15; i++) {
      const x = 17 + random() * 93,
        r = 4 + random() * 7
      draw(x, 12 + random() * 9, r * 1.35, r, -0.09)
    }
    for (let i = 0; i < 9; i++)
      draw(17 + random() * 93, 6 + random() * 6, 4 + random() * 11, 1 + random() * 2, -0.45)
  }
  const texture = new T.DataTexture(bytes, w, h * rows)
  texture.magFilter = texture.minFilter = T.NearestFilter
  texture.needsUpdate = true
  return texture
}
function aerostat(group, x, y, z, c) {
  const k = new Kit()
  const bands = [
    [0.48, 0.28],
    [0.67, 0.34],
    [1.23, 0.77],
    [1.45, 0.86],
    [1.91, 1],
    [2.34, 0.93],
    [2.7, 0.68],
    [2.89, 0.34],
    [2.94, 0],
  ]
  const v = (i, j) => polar(bands[j][1], (i * TAU) / 16, bands[j][0])
  for (let i = 0; i < 16; i++)
    for (let j = 0; j < bands.length - 1; j++) {
      const tint = j === 2 || j === 6 ? gold : i % 2 ? c : white
      k.face(shade(tint, j < 3 ? 0.77 : 1), v(i, j), v(i, j + 1), v(i + 1, j + 1), v(i + 1, j))
    }
  k.box(wood, 0, 0, 0, 0.42, 0.29, 0.42)
  k.box(gold, 0, 0.119, 0, 0.46, 0.067, 0.46)
  for (const dx of [-0.19, 0.19])
    for (const dz of [-0.19, 0.19]) k.box(0x3d2732, dx, 0.332, dz, 0.032, 0.49, 0.032)
  k.glow().blob(0xff9720, 0, 0.47, 0, 0.22, 0.36, 0.22)
  pennant(k, 0, 2.92, 0, c, 0.38)
  const balloon = k.mesh()
  balloon.position.set(x, y, z)
  balloon.castShadow = balloon.receiveShadow = false
  balloon.material = balloon.material.clone()
  balloon.material.fog = false
  group.add(balloon)
}
export function skyClouds() {
  const k = new Kit(),
    random = rng(641),
    uv = []
  const map = cloudAtlas(random)
  for (let i = 0; i < 37; i++) {
    const a = i * 2.399
    const d = 38 + random() * 19,
      y = 10 + random() * 27
    const w = 5 + random() * 8,
      h = w * (i % 3 === 1 ? 0.18 : 0.3 + random() * 0.19)
    const row = i % 8
    const v = (u, t) => polar(d, a + (u * w) / d, y + t * h)
    k.face(white, v(-1, 0), v(1, 0), v(1, 2), v(-1, 2))
    uv.push(0, row / 8, 1, row / 8, 1, (row + 1) / 8, 0, (row + 1) / 8)
  }
  const mat = new T.ShaderMaterial({
    uniforms: { ...atmosphere, atlas: { value: map } },
    side: T.DoubleSide,
    vertexShader: `varying vec2 coord;
    void main(){coord=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 coord;
    uniform sampler2D atlas;
    uniform vec3 horizon,zenith;
    uniform float phase,cloudCover;
    void main(){
      vec4 paint=texture2D(atlas,coord);
      if(paint.a<.5)discard;
      vec3 shade=mix(zenith,horizon,.29);
      vec3 pearl=phase<.5?vec3(1.,1.,.98):phase<1.5?vec3(1.,.54,.27):vec3(.125,.139,.32);
      vec3 fair=mix(shade,pearl,paint.r);
      vec3 storm=mix(zenith*.53,horizon*.88,paint.r);
      gl_FragColor=vec4(mix(fair,storm,cloudCover),1.);
    }`,
  })
  const clouds = k.mesh(mat)
  clouds.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  clouds.receiveShadow = clouds.castShadow = false
  const group = new T.Group()
  group.add(clouds)
  aerostat(group, -6, 14, -36, red)
  aerostat(group, 27, 10, 18, teal)
  return group
}
