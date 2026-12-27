import { Kit, T } from './kit.js'
import { registerDetail } from './rideDetail.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

const bulb = mergeVertices(
  new T.OctahedronGeometry(0.57).deleteAttribute('uv').deleteAttribute('normal'),
)
bulb.computeVertexNormals()
// Flat shading computes its face normals from the projected triangle.
// Share the corners of small trims, keeping the large walls' independent
// normals for shadow bias. An indexed box then has 8 vertices instead of 24.
const trim = mergeVertices(new T.BoxGeometry().deleteAttribute('uv').deleteAttribute('normal'))
trim.setAttribute('normal', trim.attributes.position.clone())
const pipe = new T.CylinderGeometry(0.56, 0.56, 1, 4, 1, true)
const beam = new T.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1, true, Math.PI / 4)
const panel = new T.PlaneGeometry()
const posts = new WeakMap()

// Small bollards, lamp holders and hubs have capped ends. Fan the caps
// from a rim vertex, omitting the central vertex and two triangles per cap.
function post(g, segments) {
  let sizes = posts.get(g)
  if (!sizes) posts.set(g, (sizes = new Map()))
  if (!sizes.has(segments)) {
    const shape = new T.CylinderGeometry(g.parameters.radiusTop, 1, 1, segments, 1, true)
    const index = Array.from(shape.index.array)
    const base = segments + 1
    for (let i = 1; i < segments - 1; i++) {
      if (g.parameters.radiusTop) index.push(0, i, i + 1)
      index.push(base, base + i + 1, base + i)
    }
    shape.setIndex(index)
    sizes.set(segments, shape)
  }
  return sizes.get(segments)
}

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
      } else if (this.facade && g.type === 'BoxGeometry' && !q && d < 0.15) {
        far.add(panel, c, x, y, z + d / 2, w, h, 1)
      } else if (g.type === 'BoxGeometry' && Math.max(w, d) < 0.12 && h > 0.16) {
        far.add(beam, c, x, y, z, w, h, d, q)
      } else if (g.type === 'BoxGeometry' && Math.max(w, d, h) < 0.4) {
        far.add(trim, c, x, y, z, w, h, d, q)
      } else if (g.type === 'CylinderGeometry' && w < 0.25 && g.parameters.radiusTop <= 1.5) {
        const limit = w < 0.085 ? 4 : w < 0.16 ? 6 : 8
        const shape = post(g, Math.min(limit, g.parameters.radialSegments))
        far.add(shape, c, x, y, z, w, h, d, q)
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
