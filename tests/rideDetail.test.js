import assert from 'node:assert/strict'
import test from 'node:test'
import { T } from '../src/kit.js'
import { newPark } from '../src/park.js'
import { restoreAttractionDetail } from '../src/rideDetail.js'
import { attractions, updateAttractionDetail } from '../src/rides.js'

function overview(types) {
  const park = newPark('pine')
  if (types) park.objects = park.objects.filter((b) => types.includes(b.type))
  const world = new T.Group()
  const animations = []
  attractions(park, world, animations, [])
  for (const animate of animations) animate(0, 1 / 60)
  world.updateMatrixWorld(true)
  const camera = new T.OrthographicCamera(-20, 20, 12, -12)
  return { world, camera, canvas: { height: 720 }, lowPower: true }
}

function triangles(group) {
  let total = 0,
    moving = 0
  group.traverseVisible((mesh) => {
    if (!mesh.isMesh) return
    const n =
      ((mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3) * (mesh.count ?? 1)
    total += n
    if (!mesh.userData.staticShadow) moving += n
  })
  return { total, moving }
}

test('the overview cuts ride geometry while keeping the same vehicles, bulbs and shadow casters', () => {
  const view = overview()
  const full = triangles(view.world)
  const meshes = new Map()
  view.world.traverse((mesh) => {
    if (mesh.isMesh) meshes.set(mesh, [mesh.geometry, mesh.instanceMatrix, mesh.userData.staticShadow])
  })
  updateAttractionDetail(view)
  const reduced = triangles(view.world)
  assert(reduced.total < full.total * 0.55)
  assert(reduced.moving < full.moving * 0.6)
  for (const [mesh, [geometry, matrix, fixed]] of meshes) {
    assert.equal(mesh.instanceMatrix, matrix)
    assert.equal(mesh.userData.staticShadow, fixed)
    assert.equal(!!mesh.geometry.attributes.bulb, !!geometry.attributes.bulb)
  }
  restoreAttractionDetail(view.world)
  for (const [mesh, [geometry]] of meshes) assert.equal(mesh.geometry, geometry)
  updateAttractionDetail(view)
  assert.deepEqual(triangles(view.world), reduced)
  view.supersample = true
  updateAttractionDetail(view)
  assert.deepEqual(triangles(view.world), full)
})

test('the seated view and each shop close-up retain full detail independently', () => {
  const view = overview(['burger', 'wheel'])
  const [wheel, a, b] = view.world.children
  const shopA = a.children[0],
    shopB = b.children[0]
  const near = shopA.geometry
  const wheelFull = triangles(wheel)
  updateAttractionDetail(view)
  const far = shopA.geometry
  assert.equal(shopB.geometry, far)
  assert.notEqual(near, far)
  assert(triangles(wheel).moving < wheelFull.moving)
  view.riding = wheel.userData.b.id
  updateAttractionDetail(view)
  assert.deepEqual(triangles(wheel), wheelFull)
  view.camera = new T.PerspectiveCamera(70, 16 / 9)
  view.camera.position.copy(a.position)
  updateAttractionDetail(view)
  assert.equal(shopA.geometry, near)
  assert.equal(shopB.geometry, far)
  let disposed = 0
  near.addEventListener('dispose', () => disposed++)
  far.addEventListener('dispose', () => disposed++)
  far.dispose()
  assert.equal(disposed, 2)
})

test('a shadow refresh and small zoom corrections do not make the ride detail flicker', () => {
  const view = overview(['carousel'])
  const full = triangles(view.world)
  updateAttractionDetail(view)
  const reduced = triangles(view.world)
  assert(reduced.total < full.total)
  view.canvas.height = 70 * 24
  restoreAttractionDetail(view.world)
  updateAttractionDetail(view)
  assert.deepEqual(triangles(view.world), reduced)
  view.canvas.height = 84 * 24
  updateAttractionDetail(view)
  assert.deepEqual(triangles(view.world), full)
  view.canvas.height = 70 * 24
  updateAttractionDetail(view)
  assert.deepEqual(triangles(view.world), full)
})
