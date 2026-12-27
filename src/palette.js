import { T } from './kit.js'
import { colorCube } from './visitorPalette.js'
import { atmosphere } from './lighting.js'

// Resolve subpixel coverage before quantizing. A rail narrower than one pixel
// can then move between pixels without blinking in and out of existence.
export function palettePass(renderer, supersample = false) {
  const depth = new T.DepthTexture(1, 1, T.UnsignedIntType)
  const target = new T.WebGLRenderTarget(1, 1, {
    depthTexture: depth,
    samples: Math.min(4, renderer.capabilities.maxSamples),
    // The glow prefilter samples between pixel centres. Interpolate its
    // coverage so tiny moving bulbs don't alternate between bright and dark.
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
  })
  const glow = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const screen = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const size = new T.Vector2(),
    delta = new T.Vector2()
  const vertexShader = `varying vec2 tex;
    void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}`
  const uniforms = {
    image: { value: target.texture },
    zMap: { value: depth },
    halo: { value: glow.texture },
    previous: { value: null },
    boarding: { value: 1 },
    lowPower: { value: false },
    pixel: { value: delta },
    scale: { value: 1 },
    clip: { value: new T.Vector2() },
    perspective: { value: false },
    classic: { value: true },
    bloom: { value: false },
    ink: { value: true },
    indexed: { value: false },
    swatches: { value: null },
    lamps: atmosphere.lamps,
  }
  const prefilter = new T.ShaderMaterial({
    uniforms,
    vertexShader,
    depthTest: false,
    depthWrite: false,
    fragmentShader: `varying vec2 tex;
    uniform sampler2D image;
    uniform vec2 pixel;
    vec3 bright(vec2 coord){
      vec4 c=texture2D(image,coord);
      return c.rgb*(1.-c.a);
    }
    void main(){
      vec3 c=vec3(0.);
      for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)c+=bright(tex+vec2(float(i),float(j))*pixel);
      gl_FragColor=vec4(c/9.,1.);
    }`,
  })
  const material = new T.ShaderMaterial({
    defines: supersample ? { SUPERSAMPLE: 1 } : {},
    uniforms,
    vertexShader,
    fragmentShader: `varying vec2 tex;
    uniform sampler2D image, zMap, halo, previous;
    uniform vec2 pixel,clip;
    uniform float scale,lamps,boarding;
    uniform bool perspective,ink,indexed,classic,lowPower,bloom;
    uniform highp sampler3D swatches;
    vec3 nearestColor(vec3 c){
      return texture(swatches,(clamp(c,0.,1.)*31.+.5)/32.).rgb;
    }
    // 4x4 ordered dots stay locked to the same pixels as the silhouettes.
    float bayer(vec2 p){
      ivec2 cell=ivec2(p);
      int a=cell.x^cell.y, b=cell.y;
      int n=((a&1)<<3)|((b&1)<<2)|(a&2)|((b&2)>>1);
      return (float(n)+.5)/16.;
    }
    vec3 retroColor(vec3 c,vec2 p){
      float lum=dot(c,vec3(.30,.49,.21));
      c=clamp((mix(vec3(lum),c,1.075)-.45)*1.04+.45,0.,1.);
      vec3 a=nearestColor(c);
      // Search along the quantization error, then use the closest mixture of
      // the two shades. Avoid speckling flat paint with distant colours.
      vec3 b=nearestColor(c+(c-a)*1.1);
      vec3 d=b-a;
      float dist=dot(d,d);
      float share=dot(c-a,d)/max(dist,.0001);
      share*=1.-smoothstep(.012,.039,dist);
      return bayer(p)<share ? b : a;
    }
    float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))));}
    // Keep the full silhouette and grain at output resolution. The hand-picked
    // ramps bind neighbouring shades without flattening all the lighting.
    vec3 classicColor(vec3 c,vec2 p){
      float l=dot(c,vec3(.30,.55,.15));
      c=(mix(vec3(l),c,1.12)-.46)*1.08+.46;
      c+=mix(vec3(.007,.016,.056),vec3(.04,.023,-.018),l);
      float dots=bayer(p)-.5;
      float leaves=smoothstep(.03,.17,c.g-max(c.r,c.b)*.90);
      c+=(hash(p)-.5)*(.027+.062*leaves);
      vec3 paint=nearestColor(c+dots*.052);
      c=mix(c,paint,.46);
      return floor(clamp(c,0.,1.)*23.+.5+dots*.78)/23.;
    }
    float depthAt(vec2 uv){
      float z=texture2D(zMap,uv).r;
      if(perspective)return clip.x*clip.y/(clip.y-z*(clip.y-clip.x));
      return mix(clip.x,clip.y,z);
    }
    // Opposite samples cancel on a slope. A nearby wall blocks the hemisphere,
    // while unrelated objects far ahead of the surface contribute no occlusion.
    float cavity(vec2 uv,vec2 off,float z,float r){
      vec2 d=z-vec2(depthAt(uv+off),depthAt(uv-off));
      vec2 slope=d/sqrt(d*d+r*r);
      vec2 falloff=1.-smoothstep(vec2(.25),vec2(1.35),abs(d));
      return max(0.,dot(slope,falloff)-.09);
    }
    vec3 glowAt(vec2 off){return texture2D(halo,tex+pixel*off).rgb;}
    vec3 shadePixel(vec2 uv){
      vec4 source=texture2D(image,uv);
      vec3 c=source.rgb;
      if(lowPower&&!ink) return c;
      float z=depthAt(uv);
      float unit=perspective?scale/max(.035,z):scale;
      float glow=1.-source.a;
      if(z<clip.y*.995){
        if(!lowPower){
        float r=clamp(unit*.235,2.,11.);
        vec2 span=pixel*r;
        float stepZ=r/unit;
        float occ=cavity(uv,vec2(span.x,0.),z,stepZ)+cavity(uv,vec2(0.,span.y),z,stepZ);
        #ifdef SUPERSAMPLE
          occ+=cavity(uv,span*.46,z,stepZ*.65)+cavity(uv,span*vec2(-.46,.46),z,stepZ*.65);
        #else
          occ*=1.7;
        #endif
        c*=1.-vec3(.093,.084,.068)*min(occ,3.25)*(1.-glow);
        }
        if(ink){
          vec4 nearZ=vec4(depthAt(uv+vec2(pixel.x,0.)),depthAt(uv-vec2(pixel.x,0.)),
                      depthAt(uv+vec2(0.,pixel.y)),depthAt(uv-vec2(0.,pixel.y)));
          vec4 d=(vec4(z)-nearZ)*min(1.,unit/26.);
          float crease=smoothstep(.13,.53,max(max(d.x,d.y),max(d.z,d.w)));
          float edge=smoothstep(.25,.7,-min(min(d.x,d.y),min(d.z,d.w)));
          if(indexed){
            float seam=smoothstep(.021,.105,-min(min(d.x,d.y),min(d.z,d.w)));
            c*=1.-(.27*crease+.23*edge+.15*seam)*(1.-glow);
          }else{
            // Stronger key lines on overhangs and a one-pixel sunlit lip.
            float lip=smoothstep(.21,.85,-d.z)*smoothstep(.05,.3,d.w+.12);
            c*=1.-(.34*crease+.17*edge)*(1.-glow);
            c+=vec3(.076,.061,.028)*lip*(1.-lamps);
          }
        }
      }
      return c;
    }
    void main(){
      vec2 p=gl_FragCoord.xy;
      // For offline capture, average four separately shaded points before
      // choosing a palette colour. Keep one hard-edged output pixel.
      #ifdef SUPERSAMPLE
        vec2 q=pixel*.25;
        vec3 c=.25*(shadePixel(tex+q)+shadePixel(tex-q)
          +shadePixel(tex+vec2(q.x,-q.y))+shadePixel(tex+vec2(-q.x,q.y)));
      #else
        vec3 c=shadePixel(tex);
      #endif
      if(bloom){
        vec3 light=glowAt(vec2(0.))*.25;
        #ifdef SUPERSAMPLE
        for(int i=0;i<8;i++){
          float angle=float(i)*.785398;
          vec2 dir=vec2(cos(angle),sin(angle));
          light+=glowAt(dir*3.2)*.066+glowAt(dir*7.2)*.029;
        }
        #else
          vec2 d=vec2(3.2,0.);
          light+=.132*(glowAt(d)+glowAt(-d)+glowAt(d.yx)+glowAt(-d.yx));
          d=vec2(4.8,4.8);
          light+=.058*(glowAt(d)+glowAt(-d)+glowAt(vec2(d.x,-d.y))+glowAt(vec2(-d.x,d.y)));
        #endif
        c+=light*(indexed?.56:1.05);
      }
      c=pow(max(vec3(0.),c),vec3(.463));
      c=c*vec3(1.023,1.,.985)+vec3(-.012,-.007,.006);
      if(classic){
        c=classicColor(c,p);
      }else if(indexed){
        c=retroColor(c,p);
      }else if(ink){
        float dither=mod(floor(p.x)+floor(p.y),2.)-.5;
        float leaves=smoothstep(.02,.14,c.g-max(c.r,c.b)*.88);
        c*=1.+(hash(p)-.5)*(.018+.064*leaves);
        vec3 tint=retroColor(c,p);
        // Preserve finer gradients in the reduced park view.
        c=mix(c,tint,.55);
        c=floor(clamp(c,0.,1.)*27.+.5+dither*.34)/27.;
      }
      if(boarding<1.) c=mix(texture2D(previous,tex).rgb,c,smoothstep(0.,1.,boarding));
      gl_FragColor=vec4(c,1.);
    }`,
    depthTest: false,
    depthWrite: false,
  })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  screen.add(quad)
  let frozen
  const draw = (scene, cam, { finish, firstPerson, lowPower, multisample, cache, boarding }) => {
    if (frozen && boarding === 1) {
      frozen.dispose()
      frozen = null
      uniforms.previous.value = null
    }
    uniforms.boarding.value = boarding
    uniforms.lowPower.value = lowPower
    const ink = finish !== 'smooth'
    uniforms.indexed.value = firstPerson && finish === 'pixel'
    uniforms.classic.value = finish === 'classic'
    uniforms.bloom.value = !lowPower && (uniforms.lamps.value > 0.05 || cam.position.y < 0)
    if (ink && !uniforms.swatches.value) {
      const map = new T.Data3DTexture(colorCube(), 32, 32, 32)
      map.minFilter = map.magFilter = T.NearestFilter
      map.needsUpdate = true
      uniforms.swatches.value = map
    }
    renderer.getDrawingBufferSize(size)
    const factor = supersample ? 2 : 1
    const samples = multisample ? Math.min(4, renderer.capabilities.maxSamples) : 0
    if (target.samples !== samples) {
      target.dispose()
      target.samples = samples
    }
    if (size.x * factor !== target.width || size.y * factor !== target.height) {
      target.setSize(size.x * factor, size.y * factor)
      glow.setSize(Math.max(1, Math.ceil(size.x / 3)), Math.max(1, Math.ceil(size.y / 3)))
      delta.set(1 / size.x, 1 / size.y)
    }
    uniforms.clip.value.set(cam.near, cam.far)
    uniforms.perspective.value = !!cam.isPerspectiveCamera
    uniforms.ink.value = ink
    uniforms.scale.value = cam.isPerspectiveCamera
      ? size.y * cam.projectionMatrix.elements[5] * 0.5
      : size.x * cam.projectionMatrix.elements[0] * 0.5
    renderer.setRenderTarget(target)
    atmosphere.writeGlow.value = true
    if (cache) cache.draw(renderer, scene, cam, target)
    else renderer.render(scene, cam)
    atmosphere.writeGlow.value = false
    if (uniforms.bloom.value) {
      renderer.setRenderTarget(glow)
      quad.material = prefilter
      renderer.render(screen, camera)
    }
    renderer.setRenderTarget(null)
    quad.material = material
    renderer.render(screen, camera)
  }
  // The previous frame is still in our render targets. Reapply its grading
  // once on the GPU, without reading pixels back to JS or keeping a history.
  draw.freeze = () => {
    frozen ??= new T.WebGLRenderTarget(size.x, size.y, { depthBuffer: false })
    uniforms.previous.value = null
    uniforms.boarding.value = 1
    renderer.setRenderTarget(frozen)
    renderer.render(screen, camera)
    renderer.setRenderTarget(null)
    uniforms.previous.value = frozen.texture
  }
  return draw
}
