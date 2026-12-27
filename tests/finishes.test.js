import test from 'node:test'
import assert from 'node:assert/strict'
import { Kit, T, V, wood, gold, red, steel } from '../src/kit.js'
import { brass, steel as polished, timber } from '../src/finishes.js'
import { surface } from '../src/lighting.js'

test('a kit preserves individual timber, metal and paint finishes across buffer growth', () => {
  const k = new Kit()
  k.box(red, 0, 0, 0, 1, 1, 1)
  assert(!k.mesh().geometry.attributes.coat)
  const painted = k.vertices
  k.beam(wood, V(0, 0, 0), V(1, 2, 0), 0.2)
  const beamEnd = k.vertices
  k.face(gold, V(), V(1, 0, 0), V(1, 1, 0))
  const capEnd = k.vertices
  for (let j = 0; j < 12; j++) k.cyl(steel, j, 0, 0, 0.1, 0.8)
  const postEnd = k.vertices
  k.box(red, 1, 0, 0, 1, 1, 1)
  const mesh = k.mesh()
  const { position, coat } = mesh.geometry.attributes
  assert.equal(coat.count, position.count)
  assert.equal(coat.array.byteLength, 3 * position.count)
  for (const [from, to, finish] of [
    [0, painted, 0],
    [painted, beamEnd, timber],
    [beamEnd, capEnd, brass],
    [capEnd, postEnd, polished],
    [postEnd, k.vertices, 0],
  ]) {
    for (let i = from; i < to; i++) assert.equal(coat.getX(i), finish)
  }
})

test('grain follows a beam through placement and orientation changes', () => {
  const makeBeam = (x, yaw, end) => {
    const k = new Kit().at(x, 0, 0, yaw)
    k.beam(wood, V(), end, 0.14)
    return k.mesh().geometry.attributes.coat
  }
  const grain = makeBeam(0, 0, V(0, 5, 0))
  const turned = makeBeam(12, Math.PI / 3, V(3, 0, 4))
  assert.deepEqual(turned.array, grain.array)
  const span = (values) => Math.max(...values) - Math.min(...values)
  const along = span(Array.from({ length: grain.count }, (_, i) => grain.getY(i)))
  const across = span(Array.from({ length: grain.count }, (_, i) => grain.getZ(i)))
  assert(along > across && across > 0)
})

test('timber uses a shared mipmapped grain map and visitors stay matte', () => {
  function compile(fade = false) {
    const material = surface(new T.MeshLambertMaterial(), 'paint', fade)
    const shader = { ...T.ShaderLib.lambert, uniforms: {} }
    material.onBeforeCompile(shader)
    return shader
  }
  const map = compile().uniforms.grain.value
  assert.equal(map, compile().uniforms.grain.value)
  assert.equal(map.format, T.RedFormat)
  assert.equal(map.generateMipmaps, true)
  assert.equal(map.minFilter, T.LinearMipmapLinearFilter)
  assert.equal(map.magFilter, T.NearestFilter)
  const visitor = compile(true)
  assert(!visitor.uniforms.grain)
  assert.doesNotMatch(visitor.vertexShader, /finishUV/)
})
