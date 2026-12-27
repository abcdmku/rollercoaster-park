import { T } from './kit.js'

// Vehicle anchors carry the exact transform used by the on-board camera and
// ride audio. Their shared parts can each be drawn in a single instanced call.
export function rideInstances(parent, kit, rows, { colors, bounds } = {}) {
  const { geometry, material } = kit.mesh()
  const mesh = new T.InstancedMesh(geometry, material, rows.length)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  if (bounds) mesh.boundingSphere = bounds.clone()
  if (colors) rows.forEach((_, i) => mesh.setColorAt(i, new T.Color(colors[i % colors.length])))
  parent.add(mesh)
  return (moved) => {
    if (!moved) return
    for (let i = 0; i < rows.length; i++) mesh.setMatrixAt(i, rows[i].matrix)
    mesh.instanceMatrix.needsUpdate = true
    // A fixed ride can use one envelope. Trains need fresh bounds as they move.
    if (!bounds) mesh.computeBoundingSphere()
  }
}
