import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { atmosphere, lightScene, surface } from '../src/lighting.js'
import { newPark } from '../src/park.js'
import { SceneryShadows } from '../src/shadows.js'

test('Fast uses a single shadow map and updates its projection when the sun moves', () => {
  const sun = new T.DirectionalLight()
  const scene = new T.Scene()
  scene.background = new T.Color()
  scene.fog = new T.Fog()
  const shadows = new SceneryShadows(sun)
  const { shadow } = sun
  const live = new T.WebGLRenderTarget(8, 8)
  let released = false
  live.addEventListener('dispose', () => (released = true))
  shadow.map = live
  let passes = 0
  const renderer = {
    capabilities: { maxTextureSize: 4096 },
    shadowMap: { needsUpdate: true },
    getRenderTarget: () => null,
    setRenderTarget() {},
    render() {
      assert.equal(renderer.shadowMap.needsUpdate, false)
      passes++
    },
  }
  const view = { renderer, scene, sun, fill: new T.HemisphereLight(), s: newPark(), lighting: 0 }
  const draw = () => {
    lightScene(view, false)
    shadows.update(view, false)
  }

  view.lowPower = true
  draw()
  assert.ok(released)
  assert.equal(shadow.map, shadows.map)
  assert.equal(shadow.autoUpdate, false)
  assert.equal(renderer.shadowMap.needsUpdate, false)
  const day = shadow.matrix.clone()
  draw()
  assert.equal(passes, 1)
  view.lighting = 2
  draw()
  assert.ok(!shadow.matrix.equals(day))
  draw()
  assert.equal(passes, 2)
  assert.equal(shadow.map, shadows.map)

  view.lowPower = false
  draw()
  assert.equal(passes, 3)
  assert.equal(shadow.map, null, 'Three will allocate a separate map for moving rides')
  assert.equal(shadow.autoUpdate, true)
  assert.equal(renderer.shadowMap.needsUpdate, true)
})

test('only visitors use fade attributes and surface programs change once per budget switch', () => {
  const painted = surface(new T.MeshLambertMaterial())
  const visitor = surface(painted.clone(), 'paint', true)
  assert.notEqual(painted.customProgramCacheKey(), visitor.customProgramCacheKey())
  const compile = (material) => {
    const shader = { ...T.ShaderLib.lambert, uniforms: {} }
    material.onBeforeCompile(shader)
    return shader
  }
  assert.doesNotMatch(compile(painted).vertexShader, /guestOpacity/)
  assert.match(compile(visitor).vertexShader, /guestOpacity/)
  assert.match(compile(visitor).fragmentShader, /visitorAlpha/)
  const initial = painted.version
  try {
    atmosphere.lowPower.value = true
    painted.onBeforeRender()
    painted.onBeforeRender()
    assert.equal(painted.version, initial + 1)
    assert.equal(painted.defines.PARK_ECONOMY, 1)
  } finally {
    atmosphere.lowPower.value = false
  }
  painted.onBeforeRender()
  assert.equal(painted.version, initial + 2)
  assert.equal(painted.defines.PARK_ECONOMY, 0)
})
