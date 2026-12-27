import { Kit, T } from './kit.js'
import { registerDetail } from './rideDetail.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

const bulb = mergeVertices(
  new T.OctahedronGeometry(0.57).deleteAttribute('uv').deleteAttribute('normal'),
)
bulb.computeVertexNormals()
const pipe = new T.CylinderGeometry(0.56, 0.56, 1, 4, 1, true)
const beam = new T.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1, true, Math.PI / 4)
const panel = new T.PlaneGeometry()
const posts = new WeakMap()

// Build both meshes from the same placement commands. The park overview keeps
// every marquee pixel and chasing lamp, with fewer facets on small details.
export class RideKit extends Kit {
  constructor() {
    super()
    this.far = new Kit()
    this.far.frame = this.frame
  }
  add(g, c, x, y, z, w, h, d, q) {
    if (!this.closeUp) {
      const far = this.far
      far.brightness = this.brightness
      if (g.type === 'DodecahedronGeometry' && Math.max(w, h, d) < 0.39) {
        far.add(bulb, c, x, y, z, w, h, d, q)
      } else if (g.type === 'CylinderGeometry' && g.parameters.radiusBottom === 0.5) {
        // Joined tubular rails are only a few pixels across. Keep the same
        // endpoints and banking without drawing internal caps at every joint.
        far.add(pipe, c, x, y, z, w, h, d, q)
      } else if (this.facade && g.type === 'BoxGeometry' && !q && d < 0.12) {
        far.add(panel, c, x, y, z + d / 2, w, h, 1)
      } else if (g.type === 'BoxGeometry' && Math.max(w, d) < 0.12 && h > 0.16) {
        far.add(beam, c, x, y, z, w, h, d, q)
      } else if (g.type === 'CylinderGeometry' && w < 0.14 && g.parameters.radialSegments > 5) {
        if (!posts.has(g)) posts.set(g, new T.CylinderGeometry(g.parameters.radiusTop, 1, 1, 5))
        far.add(posts.get(g), c, x, y, z, w, h, d, q)
      } else far.add(g, c, x, y, z, w, h, d, q)
    }
    return super.add(g, c, x, y, z, w, h, d, q)
  }
  face(c, ...vs) {
    if (!this.closeUp) this.far.face(c, ...vs)
    super.face(c, ...vs)
  }
  mesh(material) {
    const mesh = super.mesh(material)
    if (this.far.indices && this.far.indices < this.indices * 0.92) {
      registerDetail(mesh.geometry, this.far.mesh(material).geometry)
    }
    return mesh
  }
}
