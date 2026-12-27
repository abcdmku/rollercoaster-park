import { T } from './kit.js'

// Vehicle anchors carry the exact transform used by the on-board camera and
// ride audio. Their shared parts can each be drawn in a single instanced call.
export function rideInstances(parent, kit, rows, { colors, passengers = false, bounds } = {}) {
  const { geometry, material } = kit.mesh()
  const mesh = new T.InstancedMesh(geometry, material, rows.length)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  if (bounds) mesh.boundingSphere = bounds.clone()
  if (colors) rows.forEach((_, i) => mesh.setColorAt(i, new T.Color(colors[i % colors.length])))
  if (passengers) for (const row of rows) row.userData.passengers = { visible: true }
  parent.add(mesh)
  let hidden
  return (moved) => {
    // A player occupies at most one row. Omit that row even on a paused ride.
    const skip = passengers && rows.find((row) => !row.userData.passengers.visible)
    if (!moved && skip === hidden) return
    hidden = skip
    mesh.count = 0
    for (const row of rows) if (row !== skip) mesh.setMatrixAt(mesh.count++, row.matrix)
    mesh.instanceMatrix.needsUpdate = true
    // A fixed ride can use one envelope. Trains need fresh bounds as they move.
    if (!bounds) mesh.computeBoundingSphere()
  }
}
