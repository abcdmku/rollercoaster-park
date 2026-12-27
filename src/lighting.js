import * as T from 'three'
import { goods, weather } from './park.js'
import { rainfall, rippleShader } from './rain.js'
import { lowPower, shadePark } from './shadows.js'
import { brass, grainMap, steel, timber } from './finishes.js'

// One small, world-aligned light field instead of hundreds of point lights.
// RGB stores the local tint and falloff, alpha stores ground contact shade.
const size = 448,
  span = 80
const pixels = new Uint8ClampedArray(size * size * 4)
const field = new T.DataTexture(new Uint8Array(pixels.buffer), size, size)
field.magFilter = field.minFilter = T.LinearFilter
const grain = { value: grainMap() }
export const atmosphere = {
  lowPower,
  parkLight: { value: field },
  lamps: { value: 0 },
  phase: { value: 0 },
  mirrorHeight: { value: -100 },
  sunVector: { value: new T.Vector3() },
  sunTint: { value: new T.Color() },
  horizon: { value: new T.Color() },
  zenith: { value: new T.Color() },
  cloudCover: { value: 0 },
  shower: { value: 0 },
  roofs: { value: null },
  parkTime: { value: 0 },
  writeGlow: { value: false },
}

export function bakeLights(s) {
  pixels.fill(0)
  function pool(x, z, r, red, green, blue, shade = 0) {
    const scale = size / span
    x = x * scale + size / 2 - 0.5
    z = z * scale + size / 2 - 0.5
    r *= scale
    for (let j = Math.max(0, Math.ceil(z - r)); j <= Math.min(size - 1, z + r); j++) {
      for (let i = Math.max(0, Math.ceil(x - r)); i <= Math.min(size - 1, x + r); i++) {
        const t = 1 - ((i - x) ** 2 + (j - z) ** 2) / (r * r)
        if (t <= 0) continue
        const f = t * t,
          k = 4 * (j * size + i)
        pixels[k] += red * f
        pixels[k + 1] += green * f
        pixels[k + 2] += blue * f
        pixels[k + 3] = Math.max(pixels[k + 3], shade * f)
      }
    }
  }
  for (const b of s.objects) {
    const { type, x, z } = b,
      g = goods[type]
    if (type === 'lamp') pool(x, z, 3.4, 255, 156, 46)
    else if (type === 'lighthouse') pool(x, z, 4.3, 232, 102, 48, 130)
    else if (type === 'fountain') pool(x, z, 3.3, 22, 165, 232, 152)
    else if (['oak', 'pine', 'pink'].includes(type)) pool(x, z, 1.72, 0, 0, 0, 244)
    else if (type === 'hedge' || type === 'rock') pool(x, z, 0.92, 0, 0, 0, 180)
    else if (type === 'custom') {
      for (let i = 0; i < b.points.length; i += 5) {
        const [px, y, pz] = b.points[i]
        if (y >= 0 && y < 2.2) pool(x + px, z + pz, 1.85, 40, 25, 12)
      }
      for (const st of [b, ...(b.stops || [])]) pool(st.x, st.z, 3.7, 187, 118, 53, 98)
    } else if (g.thrill) {
      const r = Math.max(g.w, g.d)
      pool(x, z, r * 0.84, 182, 98, 62, 110)
      for (const side of [-1, 1]) {
        const a = r * 0.34 * side
        pool(x + (b.rot % 2 ? 0 : a), z + (b.rot % 2 ? a : 0), r * 0.48, 110, 52, 43)
      }
    } else if (g.group !== 'scenery') pool(x, z, 4.15, 255, 166, 61, 178)
    for (const st of [b, ...(b.stops || [])])
      for (const gate of Object.values(st.ports || {}))
        if (gate) pool(gate[0], gate[1], 2.15, 186, 112, 36)
  }
  for (const [cell, path] of Object.entries(s.paths)) {
    if (path !== 'plank' || s.land[cell]?.kind !== 'water') continue
    const [x, z] = cell.split(',').map(Number)
    if ((x + z) % 3 === 0) pool(x, z, 2.1, 186, 103, 32)
  }
  field.needsUpdate = true
}

export const skies = [
  {
    name: 'Day',
    direction: [-22, 35, 11],
    sun: 0xffeed2,
    power: 2.61,
    sky: 0xd5eaff,
    ground: 0xffdcc0,
    ambient: 1.5,
    horizon: 0xfff0cf,
    zenith: 0x308cdc,
    fog: 0xb1d9f0,
    bulbs: 0.015,
  },
  {
    name: 'Sunset',
    direction: [-30, 19, -15],
    sun: 0xffac60,
    power: 3.32,
    sky: 0xa9adfc,
    ground: 0xffaa9c,
    ambient: 1.22,
    horizon: 0xffb286,
    zenith: 0x554999,
    fog: 0xd98895,
    bulbs: 0.63,
  },
  {
    name: 'Night',
    direction: [-15, 29, -24],
    sun: 0x839bff,
    power: 1.32,
    sky: 0x7984e1,
    ground: 0x8868ae,
    ambient: 0.81,
    horizon: 0x50447b,
    zenith: 0x0c1236,
    fog: 0x343769,
    bulbs: 1,
  },
]
const overcast = new T.Color(0x8f9db8)
const storm = new T.Color(0x536986)
export function lightScene(view, cut) {
  const { scene, sun, fill, s, lighting } = view
  const a = atmosphere,
    mode = cut ? 0 : lighting,
    env = skies[mode]
  const conditions = weather(s).sky
  const rain = cut ? 0 : rainfall(s)
  const grey = conditions === 'rain' ? 0.35 + rain * 0.61 : conditions === 'cloud' ? 0.34 : 0
  a.lowPower.value = !!view.lowPower
  a.shower.value = rain
  a.phase.value = mode
  a.parkTime.value = s.time
  a.cloudCover.value = grey
  a.lamps.value = env.bulbs + (mode === 0 && !cut ? grey * 0.29 : 0)
  sun.position.fromArray(env.direction)
  sun.shadow.intensity = [0.78, 0.7, 0.48][mode] * (1 - 0.48 * grey)
  sun.intensity = env.power * (1 - 0.72 * grey)
  sun.color.setHex(env.sun).lerp(overcast, grey * 0.48)
  fill.color.setHex(env.sky)
  fill.groundColor.setHex(env.ground)
  fill.intensity = env.ambient * (1 + 0.15 * grey)
  a.sunVector.value.copy(sun.position).normalize()
  a.sunTint.value.copy(sun.color).multiplyScalar(sun.intensity * 0.38)
  const haze = grey * (mode === 2 ? 0.12 : 0.83)
  a.horizon.value.setHex(env.horizon).lerp(overcast, haze)
  a.zenith.value.setHex(env.zenith).lerp(overcast, haze)
  scene.fog.color.setHex(env.fog).lerp(overcast, haze)
  scene.background.copy(scene.fog.color)
  if (rain) {
    a.lamps.value += rain * (1 - env.bulbs) * 0.21
    scene.fog.far -= rain * 30
    if (mode !== 2) a.zenith.value.lerp(storm, rain * 0.74)
  }
  return rain
}

// A discarded fragment can prevent early depth rejection even when the
// condition is always false. Only guests fade, and the economy renderer
// never draws a mirrored pass. Pick the variant when the budget changes.
function updateSurface() {
  const economy = Number(lowPower.value)
  if (this.defines.PARK_ECONOMY === economy) return
  this.defines.PARK_ECONOMY = economy
  this.needsUpdate = true
}

export function surface(material, finish = 'paint', fade = false) {
  const paint = finish === 'paint'
  const coated = paint && !fade
  material.defaultAttributeValues = { bulb: [0], guestOpacity: [1], coat: [0, 0, 0] }
  material.defines = { ...material.defines, PARK_ECONOMY: Number(lowPower.value) }
  material.onBeforeRender = updateSurface
  material.customProgramCacheKey = () => (fade ? finish + '-fade' : finish)
  material.onBeforeCompile = (shader) => {
    shadePark(shader)
    Object.assign(shader.uniforms, atmosphere)
    if (coated) shader.uniforms.grain = grain
    const varyings =
      'varying vec3 parkPos;\n' +
      (coated ? 'varying vec3 finishUV;\n' : '') +
      (paint ? 'varying float glowPower;\n' : '') +
      (fade ? 'varying float visitorAlpha;\n' : '')
    shader.vertexShader =
      varyings +
      (coated ? 'attribute vec3 coat;\n' : '') +
      (paint ? 'attribute float bulb;\n' : '') +
      (fade ? 'attribute float guestOpacity;\n' : '') +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `
      #include <worldpos_vertex>
      #ifdef USE_SHADOWMAP
        parkPos = worldPosition.xyz;
      #else
        parkPos = mvPosition.xyz * mat3(viewMatrix) + cameraPosition;
      #endif
      ${coated ? 'finishUV=vec3(coat.x,coat.yz/64.);' : ''}
      ${paint ? 'glowPower=bulb;' : ''}
      ${fade ? 'visitorAlpha=guestOpacity;' : ''}`,
      )
    shader.fragmentShader =
      varyings +
      (coated ? 'uniform sampler2D grain;\n' : '') +
      `
      uniform sampler2D parkLight;
      uniform bool writeGlow;
      uniform float lamps, mirrorHeight, parkTime, shower;
      ${finish === 'ground' ? rippleShader : ''}
      uniform vec3 sunVector, sunTint;
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      #if !PARK_ECONOMY
        if(parkPos.y<mirrorHeight) discard;
      #endif
      ${
        fade
          ? `
        if(visitorAlpha<1. && visitorAlpha<fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))) discard;
      `
          : ''
      }
      // Lambert already supplies the eye and light vectors in view space.
      #if NUM_DIR_LIGHTS > 0
        vec3 sunDir=directionalLights[0].direction;
      #else
        vec3 sunDir=mat3(viewMatrix)*sunVector;
      #endif
      float up=dot(normal,viewMatrix[1].xyz);
      float sunOnFace=clamp(dot(normal,sunDir)*1.4,0.,1.);
      float edge=1.-abs(dot(geometryViewDir,normal));
      float under=1.-smoothstep(-1.,-.14,parkPos.y);
      vec3 color=diffuseColor.rgb;
      float fresnel=edge*edge*edge;
      ${
        paint
          ? `
        // Cool ambient shade under overhangs, bright warm planes facing
        // the sun. Keep skin and clothing matte under the same light.
        float sky=clamp(.39+.38*up+.26*sunOnFace,0.,1.);
        outgoingLight+=reflectedLight.indirectDiffuse*
          mix(vec3(-.34,-.24,.018),vec3(.095,.055,-.04),sky);
        ${coated ? finishShader : ''}
        float buried=0.;
        if(under>0.) {
          buried=under*(1.-smoothstep(8.7,9.2,-parkPos.y));
          float warm=.46+.32*cos((parkPos.x+parkPos.z)*4.53);
          outgoingLight=mix(outgoingLight,color*(vec3(.22,.23,.36)+vec3(.8,.36,.085)*warm),buried);
        }
        float power=glowPower;
        if(power>3.) power=.26+.94*smoothstep(.18,1.,cos(power*1.257-parkTime*2.2));
        power*=max(lamps,buried);
        outgoingLight+=power*(color*1.55+vec3(.062,.028,.009));
      `
          : finish === 'foliage'
            ? `
        // Warm translucent leaf tips and blue-green shadowed undersides.
        float tips=smoothstep(-.32,1.05,up+.26*sunOnFace);
        outgoingLight*=mix(vec3(.50,.74,1.01),vec3(1.24,1.06,.70),tips);
        outgoingLight+=color*vec3(.28,.18,.08)*fresnel*sunOnFace*sunTint;
      `
            : `
        vec4 local=texture2D(parkLight,parkPos.xz/80.+.5);
        outgoingLight*=1.-.48*local.a;
        if (shower>.001 && up>.95 && parkPos.y>-.15 && coverHeight(parkPos.xz)<parkPos.y+.08) {
          float path=abs(step(.5,vMapUv.x)-step(.5,vMapUv.y));
          vec2 wet=floor(parkPos.xz*54.)/54.;
          float puddle=smoothstep(-.52,.3,sin(wet.x*6.2+sin(wet.y*9.))+cos(wet.y*7.1+wet.x*2.5));
          float coat=shower*path*(.23+.77*puddle);
          outgoingLight*=1.-shower*.16-coat*.24;
          outgoingLight+=coat*(vec3(.21,.32,.46)*(.1+.9*fresnel)+lamps*local.rgb*.45);
          outgoingLight+=shower*path*vec3(.27,.39,.5)*impacts(wet*1.8,parkTime);
        }
      `
      }
      // Ground always needs the light field's contact shadows. Other daytime
      // surfaces can omit the faint spill from dimmed lamps on slower GPUs.
      #if PARK_ECONOMY
      if(lamps>.016)
      #endif
      {
        ${finish === 'ground' ? '' : 'vec4 local=texture2D(parkLight,parkPos.xz/80.+.5);'}
        vec3 spill=local.rgb*(.12+.98*exp(-max(0.,parkPos.y)*.4));
        outgoingLight+=(color+.048)*spill*lamps*1.09*(1.-under);
      }
      #include <opaque_fragment>
      // Opaque geometry can carry the bloom mask in the unused alpha channel.
      ${paint ? 'if(writeGlow)gl_FragColor.a=1.-clamp(power*1.7,0.,1.);' : ''}
      `,
      )
  }
  return material
}

// One draw can contain enamel, timber and polished trim. The bright band on
// metal follows the reflected horizon, while grain follows the model.
const finishShader = `
  float kind=finishUV.x;
  if(kind>${steel - 0.5}){
    bool bronze=kind>${brass - 0.5};
    vec3 tint=bronze?vec3(1.,.68,.24):vec3(.68,.84,1.);
    float skyReflection=2.*dot(geometryViewDir,normal)*up-dot(geometryViewDir,viewMatrix[1].xyz);
    float ribbon=1.-smoothstep(.03,.27,abs(skyReflection-.31));
    outgoingLight*=.79+.32*smoothstep(-.32,.22,skyReflection);
    outgoingLight+=tint*sunTint*(.06+.26*sunOnFace)*(.4*fresnel+ribbon);
  }
  #if !PARK_ECONOMY
    if(kind>${timber - 0.5} && kind<${timber + 0.5}){
      float fibre=texture2D(grain,finishUV.yz).r-.5;
      outgoingLight*=1.+fibre*vec3(1.7,2.05,2.24);
    }else{
      float daylight=clamp(dot(reflectedLight.directDiffuse,vec3(1.65)),0.,1.);
      float h=dot(reflect(-geometryViewDir,normal),sunDir);
      float glint=.07*smoothstep(.64,1.,h)+.28*smoothstep(.955,1.,h);
      outgoingLight+=sunTint*daylight*sunOnFace*glint*(.45+.55*color);
      outgoingLight+=fresnel*max(up+.26,0.)*vec3(.05,.08,.11)*(.3+color);
    }
  #endif
`
