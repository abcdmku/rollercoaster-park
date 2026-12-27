// Both representations keep the same mesh, instance matrices and materials.
const variants = new WeakMap()
const models = new WeakMap()

export function registerDetail(near, far) {
  const pair = { near, far }
  variants.set(near, pair)
  variants.set(far, pair)
  // View.clear disposes the current geometry. Release its inactive partner too.
  let releasing = false
  function release({ target }) {
    if (releasing) return
    releasing = true
    const other = target === near ? far : near
    other.dispose()
    releasing = false
  }
  near.addEventListener('dispose', release)
  far.addEventListener('dispose', release)
}

export function trackDetail(group, body) {
  const parts = []
  group.traverse((mesh) => {
    const pair = variants.get(mesh.geometry)
    if (pair) parts.push({ mesh, pair })
  })
  if (!parts.length) return
  const geometry = variants.get(body.geometry)?.near ?? body.geometry
  if (!geometry.boundingSphere) geometry.computeBoundingSphere()
  const bounds = geometry.boundingSphere.clone()
  group.updateMatrixWorld()
  bounds.applyMatrix4(group.matrixWorld)
  // Include the full travel of cabins and planes, even when the fixed body
  // is just a platform at ground level.
  for (const { mesh } of parts) {
    if (mesh.isInstancedMesh && mesh.boundingSphere)
      bounds.union(mesh.boundingSphere.clone().applyMatrix4(mesh.matrixWorld))
  }
  // Every ride has the same projected scale in the map camera. Spread the
  // switch over several zoom steps instead of uploading the whole park's
  // close geometry in one frame. Consecutive builds get separated thresholds
  // and keep them across park edits. Walking still uses actual distance.
  const id = group.userData.b?.id ?? 0
  // Step through 19 one-pixel bands, biasing toward the cheaper model.
  const zoomBias = id > 0 ? ((id * 11) % 19) - 5 : 0
  models.set(group, { parts, bounds, zoomBias, geometryFar: undefined, cameraFar: false })
}

function select(model, far) {
  if (model.geometryFar === far) return
  model.geometryFar = far
  for (const { mesh, pair } of model.parts) mesh.geometry = far ? pair.far : pair.near
}

// The cached shadow map uses a stable silhouette independent of camera zoom.
export function restoreAttractionDetail(world) {
  for (const group of world.children) {
    const model = models.get(group)
    if (model) select(model, false)
  }
}

export function updateAttractionDetail({ world, camera, canvas, lowPower, supersample, riding }) {
  if (!canvas) return
  const pixels = canvas.height * camera.projectionMatrix.elements[5] * 0.5
  for (const group of world.children) {
    const model = models.get(group)
    if (!model) continue
    const { bounds } = model
    const scale = camera.isPerspectiveCamera
      ? pixels / Math.max(0.01, camera.position.distanceTo(bounds.center) - bounds.radius)
      : pixels
    // Leave a gap between entering and leaving the overview to avoid flicker
    // while panning or following a bobbing guest near the switch distance.
    const bias = camera.isOrthographicCamera ? model.zoomBias : 0
    const threshold = ((lowPower ? 65 : 52) + bias) * (model.cameraFar ? 1.2 : 1)
    model.cameraFar = !supersample && !(riding && group.userData.b.id === riding) && scale < threshold
    select(model, model.cameraFar)
  }
}
