import {
  Kit,
  T,
  V,
  white,
  dark,
  wood,
  gold,
  steel,
  red,
  teal,
  shade,
  lit,
  canopy,
  fence,
  ring,
  pennant,
  polar,
} from './kit.js'
import { PI, TAU, goods, rng, height, ground, key, near, LIMIT } from './park.js'
import { trestle, queueEdges, queueRails } from './site.js'
import { beacon, boat } from './effects.js'
import { Lake } from './water.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { atmosphere, surface } from './lighting.js'
const foliage = surface(lit.clone(), 'foliage')
// Trunks and crowns are closed solids. Their far sides are always hidden.
foliage.side = T.FrontSide
// Little sprays of leaves, sampled in tree coordinates. A volume wraps each
// irregular silhouette without UV seams. Mipmaps merge the strokes in the
// distance and the fast renderer uses only the model's painted colours.
function leafSprays() {
  const size = 32,
    mask = size - 1
  const pixels = new Uint8Array(size ** 3).fill(128)
  const r = rng(1461)
  for (let i = 0; i < 1500; i++) {
    const x = Math.floor(r() * size),
      y = Math.floor(r() * size),
      z = Math.floor(r() * size)
    const side = r() < 0.5 ? 1 : -1
    function leaf(dx, dy, dz, shade) {
      const ix = (x + dx * side) & mask,
        iy = (y + dy) & mask,
        iz = (z + dz) & mask
      pixels[ix + size * (iy + size * iz)] = shade
    }
    leaf(0, 0, 0, 64)
    leaf(0, 0, 1, 75)
    leaf(1, 0, 0, 82)
    leaf(1, 0, 1, 104)
    leaf(0, 1, 0, 193)
    leaf(1, 1, 0, 182)
    leaf(0, 1, 1, 155)
    leaf(-1, 2, 0, 207)
    leaf(1, 1, 1, 161)
    leaf(2, 1, 1, 178)
  }
  const volume = new T.Data3DTexture(pixels, size, size, size)
  volume.format = T.RedFormat
  volume.generateMipmaps = true
  volume.minFilter = T.LinearMipmapLinearFilter
  volume.magFilter = T.NearestFilter
  volume.wrapS = volume.wrapT = volume.wrapR = T.RepeatWrapping
  volume.needsUpdate = true
  return volume
}
const leafVolume = leafSprays()
const lightLeaves = foliage.onBeforeCompile
foliage.onBeforeCompile = (shader) => {
  lightLeaves(shader)
  shader.uniforms.leaves = { value: leafVolume }
  shader.vertexShader =
    'varying vec3 leafCoord;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nleafCoord=position*.6875;',
    )
  shader.fragmentShader =
    'varying vec3 leafCoord;\nuniform highp sampler3D leaves;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      #if !PARK_ECONOMY
      float leaf=texture(leaves,leafCoord).r-.52;
      diffuseColor.rgb*=1.+leaf*vec3(1.55,1.12,.48)*smoothstep(.32,.55,leafCoord.y);
      #endif
    `,
    )
}
import { paving, tileUV } from './paving.js'
import { basement, excavations, passage } from './underground.js'

// During construction the game state is edited in place. Compare only the
// inputs that affect each layer and detach reusable meshes before disposal.
const scenery = new WeakMap()
export function retainScenery(s, world) {
  const tunnels = [],
    gates = [],
    props = []
  for (const b of s.objects) {
    if (b.blueprint) tunnels.push([b.foot, b.clearance, b.buried])
    if (b.ports) for (const stop of [b, ...(b.stops || [])]) gates.push(stop.ports)
    if (goods[b.type].group === 'scenery') props.push([b.id, b.type, b.x, b.z, b.rot])
  }
  const layers = [
    { draw: landscape, key: JSON.stringify([s.land, s.paths, s.decks, tunnels, gates]) },
    { draw: decorations, key: JSON.stringify([s.land, props]) },
  ]
  const old = scenery.get(world)
  if (old) {
    restoreTrees({ world })
    for (const [i, layer] of layers.entries()) {
      if (old[i].key !== layer.key) continue
      layers[i] = old[i]
      world.remove(...old[i].meshes)
    }
  }
  return layers
}
export function buildScenery(s, world, anims, layers = retainScenery(s), net) {
  for (const layer of layers) {
    if (layer.meshes) {
      world.add(...layer.meshes)
      anims.push(...layer.anims)
      if (layer.forest) forests.set(world, layer.forest)
    } else {
      const start = world.children.length,
        first = anims.length
      layer.lake = layer.draw(s, world, anims, net)
      layer.meshes = world.children.slice(start)
      layer.anims = anims.slice(first)
      layer.forest = forests.get(world)
    }
  }
  scenery.set(world, layers)
  return layers[0].lake
}

// Small flower heads and finials keep their bright facets without carrying
// the same 36 faces as a boulder. Match their projected area from above.
function faceted(g) {
  // Flat shading derives the face normal in the fragment shader. Share the
  // corner vertices here and use radial normals for the shadow bias.
  const indexed = mergeVertices(g.deleteAttribute('uv').deleteAttribute('normal'))
  indexed.computeVertexNormals()
  return indexed
}
const bud = faceted(new T.OctahedronGeometry(0.55)),
  crown = faceted(new T.IcosahedronGeometry(0.51)),
  flower = new T.ConeGeometry(0.82, 1, 4, 1, true).rotateY(PI / 4),
  reed = new T.ConeGeometry(1, 1, 4, 1, true),
  lily = new T.CircleGeometry(1, 8).rotateX(-PI / 2)

// Keep one draw per section, but keep short runs of neighbouring tiles in
// its index buffer. A section's bounding sphere can intersect a camera that
// sees none of its detail, especially at eye level. Cull against the actual
// vertex bounds so fences, flowers and lamps overhanging a tile stay intact.
function clipSection(mesh, runs) {
  const { geometry } = mesh
  const { index } = geometry
  geometry.computeBoundingBox()
  const all = index.array
  index.setUsage(T.DynamicDrawUsage)
  let visible
  // Section vertices are authored in world space. Each pass supplies its
  // own frustum, including the overhead shadow and overscanned park cameras.
  mesh.intersectsFrustum = (frustum) => {
    if (!frustum.intersectsBox(geometry.boundingBox)) return false
    const clip = atmosphere.lowPower.value
    if (!clip && index.array === all) return true
    let changed = false
    for (const run of runs) {
      const show = !clip || frustum.intersectsBox(run.box)
      if (show !== run.show) {
        run.show = show
        changed = true
      }
    }
    if (changed) {
      visible ??= new all.constructor(all.length)
      let count = 0
      for (const run of runs) {
        if (!run.show) continue
        visible.set(run.indices, count)
        count += run.indices.length
      }
      geometry.setDrawRange(0, count)
      index.array = count === all.length ? all : visible
      index.clearUpdateRanges()
      if (count > 0) index.addUpdateRange(0, count)
      index.needsUpdate = true
    }
    return geometry.drawRange.count > 0
  }
}
class SceneryKit extends Kit {
  // Landscape tiles arrive in rows. Start a run every eight tiles or when
  // changing rows. Player-placed props use the same grouping in build order.
  cell(x, z) {
    const id = x * 16 + Math.floor(z / 8)
    if (id !== this.cellID) {
      this.cellID = id
      this.runs ??= []
      if (this.runs.at(-1)?.start !== this.indices)
        this.runs.push({ start: this.indices, vertex: this.vertices })
    }
    return this
  }
  mesh(material) {
    const mesh = super.mesh(material)
    const runs = this.runs
    if (!runs?.length) return mesh
    if (runs.at(-1).start === this.indices) runs.pop()
    for (let i = 0; i < runs.length; i++) {
      const run = runs[i],
        next = runs[i + 1]
      run.box = new T.Box3().setFromArray(
        this.positions.subarray(3 * run.vertex, 3 * (next?.vertex ?? this.vertices)),
      )
      run.indices = mesh.geometry.index.array.subarray(run.start, next?.start)
      run.show = true
    }
    clipSection(mesh, runs)
    return mesh
  }
  blob(c, x, y, z, w, h = w, d = w) {
    if (w <= 0.2) return this.add(bud, c, x, y, z, w, h, d)
    if (w <= 0.72) return this.add(crown, c, x, y, z, w, h, d)
    return super.blob(c, x, y, z, w, h, d)
  }
  cyl(c, x, y, z, r, h, top = r, count = 10, rx = 0, rz = 0) {
    if (Math.max(r, top) < 0.19) count = Math.min(count, 6)
    return super.cyl(c, x, y, z, r, h, top, count, rx, rz)
  }
}

// Let each camera cull whole sections of paving trim, shoreline, flowers
// and props. Keep related details in a single draw per section.
function section(groups, x, z) {
  const id = Math.floor(x / 16) * 16 + Math.floor(z / 16)
  if (!groups.has(id)) groups.set(id, new SceneryKit())
  return groups.get(id).cell(x, z)
}
function addScenery(scene, groups) {
  for (const k of groups.values()) {
    if (!k.vertices) continue
    const mesh = k.mesh()
    mesh.matrixAutoUpdate = false
    mesh.userData.staticShadow = true
    scene.add(mesh)
  }
}

// Draw a single outward-facing tile edge. Touching level tiles have no side
// between them, so the soil band and paving cannot overlap along the joint.
function tileSide(k, c, x, z, a, b, bottom, top) {
  const dx = (a - x) / 2,
    dz = (b - z) / 2
  const l = x + dx + dz,
    r = x + dx - dz,
    u = z + dz - dx,
    v = z + dz + dx
  k.face(c, V(l, bottom, u), V(l, top, u), V(r, top, v), V(r, bottom, v))
}

export function landscape(s, scene, anims, net) {
  const uv = []
  const holes = excavations(s),
    edgesByTile = queueEdges(net),
    sub = new Kit()
  let land = new SceneryKit(),
    sections = new Map(),
    lake = new Lake(),
    rand = rng(278)
  const grass = [0x80c450, 0x7bc34c, 0x80c850, 0x7dca4a, 0x80c549, 0x79c248]
  const stone = [0x81847a, 0x9a967f, 0xb4ac90, 0x999684]
  const pick = (arr) => arr[Math.floor(rand() * arr.length)]
  for (let x = -45; x <= 45; x++)
    for (let z = -45; z <= 45; z++) {
      let i = key(x, z),
        y = height(s, x, z),
        kind = ground(s, x, z).kind,
        water = kind === 'water'
      let c = water ? 0x1bb5cf : kind === 'sand' ? 0xf8d486 : pick(grass)
      let edges = near(x, z),
        h = water ? y - 0.18 : y
      let outer = Math.max(Math.abs(x), Math.abs(z)) > LIMIT
      if (outer) c = shade(c, 0.83)
      if (water)
        c = edges.some((a) => ground(s, ...a).kind !== 'water')
          ? 0x45b8bb
          : pick([0x2189b5, 0x1e90b8, 0x1d93b7])
      const detail = section(sections, x, z)
      land.cell(x, z)
      const start = land.vertices * 3
      if (holes.has(i)) {
        land.box(0x382e37, x, h - 2.5, z, 1, 0.12, 1)
        for (let [a, b] of edges)
          if (!holes.has(key(a, b)) && !holes.corridor.has(key(a, b))) {
            let dx = a - x,
              dz = b - z
            detail.box(
              0x826452,
              x + dx * 0.491,
              h - 1.25,
              z + dz * 0.491,
              dx ? 0.025 : 1,
              2.5,
              dz ? 0.025 : 1,
            )
            detail.box(
              0xbca081,
              x + dx * 0.49,
              h + 0.027,
              z + dz * 0.49,
              dx ? 0.084 : 1,
              0.1,
              dz ? 0.084 : 1,
            )
          }
      } else if (water) lake.tile(s, x, h, z)
      else
        land.face(
          c,
          V(x - 0.5, h, z - 0.5),
          V(x - 0.5, h, z + 0.5),
          V(x + 0.5, h, z + 0.5),
          V(x + 0.5, h, z - 0.5),
        )
      if (!holes.has(i))
        for (const [a, b] of edges) {
          const bottom = height(s, a, b) - (ground(s, a, b).kind === 'water' ? 0.18 : 0)
          if (bottom >= h) continue
          const lip = Math.max(bottom, h - 0.09)
          tileSide(land, water ? c : shade(c, 0.78), x, z, a, b, lip, h)
          if (bottom < lip) tileSide(land, 0xa07142, x, z, a, b, bottom, lip)
        }
      tileUV(land, uv, start, x, z, kind)
      if (!holes.has(i) && water && rand() < 0.7) {
        if (rand() < 0.15) {
          detail.add(lily, 0x70b340, x, h + 0.022, z, 0.13, 1, 0.13)
          detail.add(lily, 0x67a734, x + 0.21, h + 0.021, z - 0.11, 0.11, 1, 0.11)
          detail.blob(0xff9bb8, x, h + 0.07, z, 0.115)
        }
      }
      if (!holes.has(i) && !water && !s.paths[i]) {
        if (rand() < 0.42 && kind === 'grass') {
          let a = x + rand() - 0.5,
            b = z + rand() - 0.5
          for (let k = 0; k < 3; k++) {
            let m = a + k * 0.064
            detail.face(
              k === 1 ? 0xb5df51 : 0x59a239,
              V(m - 0.022, h, b),
              V(m + 0.02, h, b),
              V(m + rand() * 0.1 - 0.04, h + 0.05 + rand() * 0.055, b + 0.025),
            )
          }
        }
        if (rand() < 0.064 && kind === 'grass')
          for (let n = 0; n < 5; n++)
            detail.add(
              flower,
              n % 2 ? white : 0xffda31,
              x + rand() * 0.47,
              h + 0.032,
              z + rand() * 0.4,
              0.052,
              0.06,
              0.056,
            )
        for (let [ex, ez] of edges)
          if (ground(s, ex, ez).kind === 'water') {
            for (let j = 0; j < 3; j++) {
              let offset = j * 0.34 - 0.34
              let dx = x + (ex - x) * 0.5 + (ez - z) * offset,
                dz = z + (ez - z) * 0.5 + (ex - x) * offset
              detail.blob(
                pick(stone),
                dx,
                y - 0.06,
                dz,
                0.23 + rand() * 0.46,
                0.23 + rand() * 0.32,
                0.3 + rand() * 0.27,
              )
              if (rand() < 0.22)
                for (let l = 0; l < 5; l++)
                  detail.add(
                    reed,
                    0x629e30,
                    dx + rand() * 0.18 - 0.09,
                    y + 0.14,
                    dz + rand() * 0.16 - 0.1,
                    0.042,
                    0.32 + rand() * 0.4,
                    0.042,
                  )
            }
          }
      }
      let path = s.paths[i]
      if (!path) continue
      const access = edgesByTile.get(i)
      let plank = path === 'plank',
        queue = path === 'queue',
        brick = path === 'brick'
      let color = plank
        ? 0xd49352
        : queue
          ? 0xa0cee4
          : brick
            ? 0xd58359
            : pick([0xedd19d, 0xf1d49e, 0xf1d5a2, 0xf0d29b])
      if (s.decks?.[i]) {
        const deck = s.decks[i],
          floor = Math.min(deck.low, deck.low + deck.rise) * 0.38
        const buried = floor < y - 0.01
        trestle(buried ? sub : detail, x, z, deck, color, buried ? floor - 0.15 : h, s, access)
        if (buried) passage(detail, s, x, z, deck, h, access)
        continue
      }
      const pavingStart = land.vertices * 3
      // The pavement is one continuous surface. Shared edges meet exactly
      // and only the exposed sides need a fascia.
      const top = y + 0.076
      land.face(
        color,
        V(x - 0.5, top, z - 0.5),
        V(x - 0.5, top, z + 0.5),
        V(x + 0.5, top, z + 0.5),
        V(x + 0.5, top, z - 0.5),
      )
      for (const [a, b] of edges) {
        const adjacent = key(a, b)
        let bottom = h - 0.018
        if (s.paths[adjacent] && !s.decks?.[adjacent]) bottom = Math.max(bottom, height(s, a, b) + 0.076)
        if (bottom >= top) continue
        tileSide(land, plank ? wood : 0xc18b59, x, z, a, b, bottom, top)
      }
      tileUV(land, uv, pavingStart, x, z, path)
      if (access) {
        queueRails(detail, x, top, z, access)
        continue
      }
      for (let [a, b] of edges) {
        let dx = a - x,
          dz = b - z,
          side = s.paths[key(a, b)]
        if (side && !((plank || queue) && side !== path)) continue
        let u = x + dx * 0.473,
          v = z + dz * 0.473
        if (!side)
          detail.box(
            plank ? wood : queue ? white : 0xf7ecbc,
            u,
            y + 0.085,
            v,
            dx ? 0.08 : 0.993,
            0.065,
            dz ? 0.08 : 0.993,
          )
        if (!side && !plank && !queue) {
          detail.box(
            0x976d42,
            u + dx * 0.046,
            y + 0.041,
            v + dz * 0.046,
            dx ? 0.024 : 1,
            0.103,
            dz ? 0.024 : 1,
          )
        }
        if (!side && (plank || queue)) {
          if (plank && water && (x + z) % 3 === 0) {
            detail.box(0x633f2a, u, y + 0.262, v, 0.122, 0.972, 0.122)
            detail.box(0xe09334, u, y + 0.715, v, 0.196, 0.072, 0.196)
            detail.glow().box(0xffc467, u, y + 0.859, v, 0.152, 0.22, 0.152)
            detail.cyl(0x305363, u, y + 1.027, v, 0.192, 0.122, 0.061, 4)
            detail.blob(gold, u, y + 1.113, v, 0.094)
          }
          fence(
            detail,
            V(u + dz * 0.5, y + 0.09, v + dx * 0.5),
            V(u - dz * 0.5, y + 0.09, v - dx * 0.5),
            plank ? wood : 0x2d669f,
            0.38,
            1,
          )
        }
      }
    }
  land.cell(0, 0)
  land.face(0x73a340, V(-180, -12, -180), V(-180, -12, 180), V(180, -12, 180), V(180, -12, -180))
  let g = land.mesh(paving)
  while (uv.length < land.vertices * 2) uv.push(0.25, 0.25)
  g.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.castShadow = false
  g.renderOrder = 4
  g.userData.ground = true
  g.userData.noMirror = true
  scene.add(g)
  addScenery(scene, sections)
  basement(scene, s, sub)
  return lake.build(scene)
}
// Indexed crowns carry their own colours from the underside to the sunlit
// leaves. Keep the gradients on the vertices so moving the camera never
// changes the pattern or triggers a noise calculation per fragment.
const canopyLobe = faceted(new T.DodecahedronGeometry(0.534)),
  limb = faceted(new T.CylinderGeometry(0.54, 1, 1, 4, 1, true)),
  twig = faceted(new T.CylinderGeometry(0.46, 1, 1, 3, 1, true)),
  up = V(0, 1, 0)
function tint(k, first, i, color) {
  const start = (first + i) * 3
  k.c[start] = Math.round(color.r * 65535)
  k.c[start + 1] = Math.round(color.g * 65535)
  k.c[start + 2] = Math.round(color.b * 65535)
}
function branch(k, shape, color, a, b, width) {
  const dir = b.clone().sub(a)
  const center = a.clone().lerp(b, 0.5)
  const height = dir.length()
  k.add(
    shape,
    color,
    center.x,
    center.y,
    center.z,
    width,
    height,
    width,
    new T.Quaternion().setFromUnitVectors(up, dir.normalize()),
  )
}

// The points of each bough droop below the inner skirt. A separate
// underside closes the crown for visitors walking underneath.
function needles(k, seed, distant, full, fast) {
  const r = rng(seed * 711)
  const spruce = [0x177150, 0x23733d, 0x228356, 0x18675a][seed % 4]
  for (let j = 0; j < 4; j++) {
    const tips = (fast ? [4, 4, 3, 3] : full ? [11, 11, 9, 8] : [8, 8, 7, 6])[j]
    const radius = 0.79 - j * 0.122
    const collar = full && !distant
    const large = 2 * tips
    const positions = [0, 1, 0, 0, -0.04, 0],
      triangles = []
    const trunk = new T.Color(spruce).multiplyScalar(0.46 + 0.12 * j)
    const tip = new T.Color(spruce).lerp(new T.Color(0xbac73a), 0.041 + 0.031 * j)
    const colors = [j === 3 ? tip : trunk, new T.Color(0x14403c)]
    for (let i = 0; i < large; i++) {
      const a = ((i + r() * 0.24) * TAU) / large + 0.4 * j
      const point = i % 2 === 0
      const scale = (point ? 0.92 : 0.61) + r() * 0.12
      const height = (point ? -0.087 : 0.106) + r() * 0.12
      positions.push(scale * Math.cos(a), height, scale * Math.sin(a))
      colors.push(point ? tip.clone().multiplyScalar(0.88 + r() * 0.42) : trunk)
      const p = i + 2,
        q = 2 + ((i + 1) % large)
      triangles.push(1, p, q)
      if (collar) triangles.push(0, q + large, p + large, p + large, q + large, p, p, q + large, q)
      else triangles.push(0, q, p)
    }
    if (collar) {
      for (let i = 0; i < large; i++) {
        const p = (i + 2) * 3
        positions.push(positions[p] * 0.66, 0.39 + positions[p + 1] * 0.27, positions[p + 2] * 0.66)
        colors.push(i % 2 ? trunk : tip)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setIndex(triangles)
    g.computeVertexNormals()
    const first = k.vertices
    k.add(g, spruce, 0, 0.47 + 0.433 * j, 0, radius, 1.02 - j * 0.043, radius)
    colors.forEach((c, i) => tint(k, first, i, c))
  }
}

export function tree(k, type, seed, distant = false, detail = 'full') {
  const r = rng(seed * 1123),
    pine = type === 'pine',
    pink = type === 'pink',
    full = detail === 'full',
    fast = detail === 'fast' || distant
  const bark = pink ? 0x754448 : 0x82452b
  const fork = V(pine ? 0 : 0.057, pine ? 0.86 : 0.79, 0)
  branch(k, limb, bark, V(), fork, pine ? 0.131 : 0.156)
  if (pine) {
    needles(k, seed, distant, full, fast)
    return
  }
  const dark = new T.Color(pink ? 0xad4260 : 0x166647)
  const mid = new T.Color(
    pink
      ? [0xfc85ae, 0xf9819b, 0xe774ad, 0xf68094][seed % 4]
      : [0x64aa28, 0x55a92e, 0x398c3d, 0x74b72a][seed % 4],
  )
  const light = new T.Color(pink ? 0xffe5cd : 0xd1dd4a)
  const accent = rng(seed * 219)
  function lobe(shape, x, y, z, w, h, d, shade) {
    const first = k.vertices,
      pos = shape.attributes.position
    const rotation = new T.Quaternion().setFromAxisAngle(up, accent() * TAU)
    k.add(shape, white, x, y, z, w, h, d, rotation)
    const base = dark.clone().lerp(mid, shade)
    const top = mid.clone().lerp(light, Math.min(1, shade * (pink ? 0.93 : 0.48)))
    for (let i = 0; i < pos.count; i++) {
      const t = Math.max(0, Math.min(1, pos.getY(i) + 0.4 + accent() * 0.19))
      tint(k, first, i, base.clone().lerp(top, t))
    }
  }
  // Only the permanent treeline beyond the build boundary uses this
  // two-tier silhouette. No camera-dependent changes when walking past.
  if (distant && detail === 'fast') {
    lobe(canopyLobe, 0, 1.29, 0, 2.17, 1.33, 2.14, 0.31)
    lobe(crown, r() * 0.28 - 0.14, 1.69, 0, 1.67, 1.32, 1.71, 0.72)
    return
  }
  const shape = full && !distant ? canopyLobe : crown
  const angle = r() * TAU
  for (let j = 0; j < 6; j++) {
    const a = angle + (j * TAU) / 6 + r() * 0.16
    const radius = 0.51 + r() * 0.11,
      h = 1.19 + r() * 0.29
    const center = polar(radius, a, h)
    if (j % 2 === 0) {
      const start = fork.clone().multiplyScalar(0.64 + j * 0.04)
      branch(k, twig, bark, start, center, 0.089)
    }
    const scale = 1 + r() * 0.14,
      tuftColor = 0.31 + r() * 0.44
    lobe(shape, center.x, h, center.z, scale, 0.87 + r() * 0.23, scale, 0.14 + (h - 1.19) * 1.1)
    if (fast) continue
    const tuft = polar(radius + 0.27, a + 0.22, h + 0.155)
    lobe(crown, tuft.x, tuft.y, tuft.z, 0.55, 0.59, 0.56, tuftColor)
    if (full) {
      for (let n = -1; n <= 1; n++) {
        const p = polar(radius + 0.36, a + n * 0.28, h + accent() * 0.28)
        lobe(crown, p.x, p.y, p.z, 0.39, 0.38, 0.4, 0.31 + accent() * 0.45)
      }
    }
  }
  lobe(shape, 0, 1.69, 0, 1.48, 1.32, 1.51, 0.72)
  if (fast) return
  for (let j = 0; j < 4; j++) {
    const a = angle + 0.34 + (j * TAU) / 4
    const p = polar(0.46, a, 1.72 + r() * 0.13)
    lobe(shape, p.x, p.y, p.z, 0.91, 0.81, 0.93, 0.58 + r() * 0.38)
    if (full)
      for (let i = -1; i <= 1; i++) {
        const q = polar(0.52, a + i * 0.4, p.y + 0.28 + accent() * 0.086)
        lobe(crown, q.x, q.y, q.z, 0.43, 0.35, 0.44, 0.58 + accent() * 0.42)
      }
  }
}
export function prop(k, type, r) {
  switch (type) {
    case 'lighthouse': {
      k.cyl(0x716761, 0, 0.161, 0, 1.45, 0.322, 1.3, 12)
      for (let i = 0; i < 6; i++) {
        let w = 1.18 - 0.085 * i
        k.cyl(i % 2 ? red : white, 0, 0.7 + i * 0.764, 0, w, 0.766, w - 0.085, 16)
        for (let j = 0; j < 4; j++) {
          let v = polar(w - 0.019, (PI / 2) * j)
          k.glow(0.68).box(
            0xffbd53,
            v.x * 1.06,
            0.669 + i * 0.764,
            v.z * 1.06,
            0.029,
            0.198,
            0.103,
            (-PI / 2) * j,
          )
          k.box(dark, v.x, 0.67 + i * 0.764, v.z, 0.077, 0.282, 0.198, (-PI / 2) * j)
        }
      }
      k.box(0x56372c, 0, 0.718, 1.121, 0.568, 0.837, 0.092)
      k.box(0x177482, 0, 0.703, 1.168, 0.439, 0.744, 0.063)
      k.box(white, 0, 1.187, 1.136, 0.694, 0.135, 0.38)
      k.blob(gold, 0.127, 0.719, 1.207, 0.077)
      for (let i = 0; i < 3; i++)
        k.box(0xb9afa2, 0, 0.112 - i * 0.085, 1.38 + i * 0.166, 0.76, 0.343, 0.254)
      k.cyl(dark, 0, 4.956, 0, 1.04, 0.185, 1.048, 16)
      k.glow(0.88).cyl(0xffcb57, 0, 5.52, 0, 0.587, 0.992, 0.587, 12)
      for (let j = 0; j < 12; j++) {
        let a = (j * PI) / 6,
          v = polar(0.616, a),
          w = polar(1.01, a)
        k.cyl(dark, v.x, 5.52, v.z, 0.041, 1.056)
        k.cyl(white, w.x, 5.253, w.z, 0.026, 0.422)
      }
      ring(k, white, 1.005, 5.459, 0.052, 12)
      k.cyl(red, 0, 6.283, 0, 0.892, 0.63, 0.117, 12)
      k.blob(gold, 0, 6.604, 0, 0.278)
      pennant(k, 0, 6.69, 0)
      break
    }
    case 'sailboat': {
      const c = [red, teal, 0x275cbf, 0xff8b1a][Math.floor(r() * 4)]
      k.box(c, 0, 0.159, 0, 1.72, 0.394, 0.86)
      for (let j of [-1, 1]) {
        k.box(white, 0, 0.351, j * 0.426, 1.71, 0.103, 0.076)
        k.box(c, 0.969 * j, 0.275, 0, 0.573, 0.319, 0.78, 0, 0, 0.421 * j)
        k.box(white, 0.969 * j, 0.421, 0, 0.569, 0.1, 0.827, 0, 0, 0.421 * j)
      }
      k.cyl(wood, 0, 1.694, 0, 0.037, 2.761, 0.026)
      for (let i = 0; i < 5; i++) {
        const p = (t) => V(0, 0.667 + t * 2.237, 0),
          q = (t) => V((1 - t) * 1.095, 0.667 + t * 2.237, 0.103 * (1 - t))
        k.face(i === 3 ? c : white, p(i / 5), q(i / 5), q((i + 1) / 5), p((i + 1) / 5))
      }
      k.face(c, V(-0.091, 0.842, 0.053), V(-0.145, 2.8, 0.053), V(-1.192, 0.885, 0.182))
      pennant(k, 0, 2.755, 0, c, 0.621)
      break
    }
    case 'hut': {
      const c = [red, teal, 0x475cb1, gold][Math.floor(r() * 4)]
      k.box(white, 0, 0.59, 0, 0.897, 1.16, 0.92)
      k.box(c, 0, 0.543, 0.466, 0.53, 1.082, 0.073)
      k.blob(gold, 0.16, 0.583, 0.514, 0.086)
      for (let j of [-1, 1]) {
        k.box(c, 0.224 * j, 1.264, 0, 0.616, 0.079, 1.067, 0, 0, -0.57 * j)
        k.face(white, V(-0.448, 1.161, 0.46 * j), V(0.448, 1.161, 0.46 * j), V(0, 1.412, 0.46 * j))
        for (let i = -2; i <= 2; i++) k.box(c, 0.448 * j, 0.527, i * 0.181, 0.049, 1.054, 0.087)
        k.box(0xa96539, 0.474 * j, 0.214, 0, 0.034, 0.078, 0.908)
      }
      k.box(0x713330, 0, 0.725, -0.466, 0.55, 0.398, 0.052)
      k.box(0x439fbe, 0, 0.725, -0.497, 0.476, 0.321, 0.024)
      k.box(white, 0, 0.725, -0.516, 0.039, 0.327, 0.028)
      break
    }
    case 'picket':
      fence(k, V(-0.5, 0, 0), V(0.5, 0, 0), white, 0.55, 4)
      for (let j = 0; j < 4; j++) k.cyl(white, -0.5 + j * 0.25, 0.596, 0, 0.07, 0.092, 0, 4)
      break
    case 'bunting':
      for (let i of [-1, 1]) k.cyl(0x704525, 0.47 * i, 0.88, 0, 0.04, 1.76)
      for (let i = 0; i < 4; i++) {
        let pos = (t) => V(-0.49 + t * 0.245, 1.76 - 0.164 * Math.sin((t * PI) / 4), 0)
        k.beam(dark, pos(i), pos(i + 1), 0.033)
        k.face(
          [red, gold, teal, white][i],
          pos(i + 0.03),
          pos(i + 0.97),
          pos(i + 0.5).add(V(0, -0.293, 0.049)),
        )
      }
      break
    case 'arch':
      for (let sign of [-1, 1]) {
        k.box(white, 0.412 * sign, 0.63, 0, 0.132, 1.26, 0.221)
        k.box(white, 0.412 * sign, 0.166, 0, 0.242, 0.33, 0.31)
      }
      for (let j = 0; j < 10; j++) {
        let a = (PI * j) / 10
        let x = 0.43 * Math.cos(a),
          y = 1.265 + 0.42 * Math.sin(a)
        k.blob(0x39842a, x, y, 0, 0.39, 0.406, 0.474)
        k.blob(j % 2 ? 0xff3366 : 0xffe0ab, x, y, 0.205, 0.122)
      }
      break
    case 'flowers': {
      for (let a of [-0.477, 0.477]) {
        k.box(white, 0, 0.127, a, 0.96, 0.167, 0.045)
        k.box(white, a, 0.127, 0, 0.045, 0.167, 0.96)
      }
      k.box(0x28602d, 0, 0.1, 0, 0.879, 0.188, 0.879)
      let col = [0xff3b34, 0xffb901, 0xf84291, 0xdf252b, 0xfff9bd][Math.floor(r() * 5)]
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) {
          const x = (i - 1.5) * 0.213 + (r() - 0.5) * 0.064,
            z = (j - 1.5) * 0.213 + (r() - 0.5) * 0.064,
            h = 0.24 + r() * 0.049
          const outer = i === 0 || j === 0 || i === 3 || j === 3
          // Four cupped petals around a contrasting centre. Twist each
          // blossom independently without changing the park's random stream.
          const phase = x * 37 + z * 58,
            petal = outer ? col : white
          const heart = V(x, h, z)
          for (let p = 0; p < 4; p++) {
            const a = phase + (p * PI) / 2,
              u = Math.cos(a),
              v = Math.sin(a)
            const point = (length, width, dy) =>
              V(x + u * length - v * width, h + dy, z + v * length + u * width)
            k.face(
              p % 2 ? 0x4c9630 : 0x72bf35,
              V(x, 0.18, z),
              point(0.116, 0.048, -0.015),
              point(0.061, -0.036, 0.004),
            )
            k.face(
              p % 2 ? shade(petal, 0.82) : petal,
              heart,
              point(0.057, 0.052, 0.026),
              point(0.094, 0.005, 0.036 + 0.012 * u),
              point(0.049, -0.037, 0.026),
            )
          }
          k.face(
            outer ? 0xffda42 : col,
            V(x - 0.035, h + 0.023, z - 0.026),
            V(x, h + 0.026, z + 0.039),
            V(x + 0.035, h + 0.023, z - 0.026),
          )
        }
      break
    }
    case 'hedge':
      k.box(0x236c35, 0, 0.208, 0, 0.94, 0.416, 0.94)
      for (let a of [-0.22, 0.22])
        for (let b of [-0.22, 0.22]) {
          const first = k.vertices
          k.add(crown, 0x478828, a, 0.441, b, 0.78, 0.52, 0.78)
          const base = new T.Color(0x267036),
            top = new T.Color(r() < 0.5 ? 0x84b92e : 0x65ac31)
          for (let i = 0; i < crown.attributes.position.count; i++)
            tint(k, first, i, base.clone().lerp(top, crown.attributes.position.getY(i) + 0.5))
        }
      break
    case 'lamp':
      k.cyl(dark, 0, 0.09, 0, 0.185, 0.179, 0.156, 8)
      k.cyl(dark, 0, 0.2, 0, 0.126, 0.4, 0.076, 6)
      for (const h of [0.194, 0.41, 1.05, 1.482]) k.cyl(gold, 0, h, 0, h < 0.4 ? 0.136 : 0.087, 0.038)
      for (const sign of [-1, 1]) {
        k.beam(0x284c57, V(0, 1.168, 0), V(0.261 * sign, 1.383, 0), 0.028)
        k.beam(dark, V(0, 1.386, 0), V(0.342 * sign, 1.386, 0), 0.041)
        k.blob(gold, 0.342 * sign, 1.386, 0, 0.07)
        const x = 0.279 * sign
        k.box(dark, x, 1.299, 0, 0.023, 0.21, 0.023)
        k.cyl(wood, x, 1.036, 0, 0.079, 0.179, 0.153, 8)
        k.cyl(0x2b6328, x, 1.121, 0, 0.179, 0.075, 0.185, 8)
        for (let j = 0; j < 7; j++) {
          const a = (j * TAU) / 7
          k.blob(
            j % 2 ? 0xff3458 : 0xffd844,
            x + 0.124 * Math.cos(a),
            1.169 + 0.038 * Math.sin(a * 3),
            0.124 * Math.sin(a),
            0.113,
          )
        }
      }
      k.cyl(0x244654, 0, 0.93, 0, 0.051, 1.48, 0.038, 7)
      k.cyl(gold, 0, 1.57, 0, 0.105, 0.068)
      k.glow().cyl(0xffd685, 0, 1.77, 0, 0.125, 0.36, 0.181, 6)
      k.cyl(0x284c57, 0, 2, 0, 0.245, 0.16, 0.06, 6)
      k.blob(gold, 0, 2.13, 0, 0.112)
      for (let i of [-1, 1]) k.box(dark, 0.13 * i, 1.77, 0.035, 0.024, 0.36, 0.028)
      break
    case 'flag':
      k.cyl(white, 0, 1, 0, 0.039, 2)
      pennant(k, 0, 1.54, 0, red)
      k.box(0x209de8, 0.17, 1.44, 0, 0.34, 0.49, 0.04)
      k.box(gold, 0.17, 1.34, 0, 0.35, 0.082, 0.046)
      break
    case 'bench':
      for (let i of [-0.31, 0.31]) {
        k.box(dark, i, 0.14, 0, 0.07, 0.27, 0.31)
        k.box(dark, i, 0.39, -0.155, 0.06, 0.35, 0.045)
      }
      for (let i = 0; i < 3; i++)
        k.box(i === 1 ? 0xa96539 : 0xc08b57, 0, 0.26, -0.1 + i * 0.112, 0.97, 0.065, 0.097)
      for (let i = 0; i < 2; i++)
        k.box(
          i ? 0xc08b57 : 0xa96539,
          0,
          0.43 + i * 0.115,
          -0.116 - i * 0.015,
          0.97,
          0.1,
          0.045,
          0,
          -0.13,
        )
      break
    case 'bin':
      k.cyl(teal, 0, 0.28, 0, 0.192, 0.56, 0.209, 8)
      k.cyl(dark, 0, 0.54, 0, 0.211, 0.135)
      k.cyl(0x14826a, 0, 0.635, 0, 0.236, 0.087, 0.19)
      break
    case 'rock':
      k.blob(0x939483, 0.04, 0.18, 0, 0.95, 0.72, 0.86)
      k.blob(0xa6a397, -0.3, 0.12, 0.31, 0.61, 0.46, 0.51)
      break
    case 'umbrella':
      k.cyl(wood, 0, 0.395, 0, 0.46, 0.084)
      k.cyl(white, 0, 0.74, 0, 0.046, 1.46)
      for (let i = 0; i < 4; i++) {
        let { x, z } = polar(0.58, (i * PI) / 2)
        k.cyl(wood, x, 0.21, z, 0.174, 0.12)
        k.cyl(steel, x, 0.095, z, 0.053, 0.19)
      }
      canopy(k, r() < 0.5 ? red : teal, 1.2, 0.8, 0.38, 10)
      break
  }
}
// Revolve the moulded stone rim as adjoining faces. The diamonds are inlaid
// into the tile faces themselves, so they cannot flicker above the basin.
function stoneBowl(k, count, profile) {
  for (let i = 0; i < count; i++) {
    const a = (i * TAU) / count,
      b = ((i + 1) * TAU) / count
    for (let j = 1; j < profile.length; j++) {
      const [r0, h0] = profile[j - 1],
        [r1, h1, c] = profile[j]
      const p = polar(r0, a, h0),
        q = polar(r1, a, h1),
        u = polar(r1, b, h1),
        v = polar(r0, b, h0)
      if (c !== 'tile') {
        k.face(c, p, q, u, v)
        continue
      }
      const side = i % 2 ? 0x119586 : 0x1b5998
      const l = p.clone().lerp(q, 0.5),
        t = q.clone().lerp(u, 0.5),
        r = u.clone().lerp(v, 0.5),
        d = v.clone().lerp(p, 0.5)
      k.face(side, p, l, d)
      k.face(side, l, q, t)
      k.face(side, t, u, r)
      k.face(side, d, r, v)
      k.face(i % 2 ? gold : white, l, t, r, d)
    }
  }
}
function fountainArc(from, control, to, steps, radius) {
  const path = new T.QuadraticBezierCurve3(from, control, to)
  return new T.TubeGeometry(path, steps, radius, 3, false)
}
const lowJet = fountainArc(V(1.25, 0.456, 0), V(1.05, 0.951, 0), V(0.88, 0.385, 0), 6, 0.017),
  spill = fountainArc(V(0.634, 1.446, 0), V(0.957, 1.675, 0), V(1.146, 0.38, 0), 8, 0.033)
function spray(k, geometry, angle) {
  const start = k.vertices
  k.glow(0.36).add(geometry, white, 0, 0, 0, 1, 1, 1, new T.Quaternion().setFromAxisAngle(up, -angle))
  // One bright edge catches the sky along the length of the stream.
  const colors = [new T.Color(0xe4ffff), new T.Color(0x54c5ef), new T.Color(0x83edff)]
  for (let i = 0; i < geometry.attributes.position.count; i++) tint(k, start, i, colors[(i % 4) % 3])
}

export function fountain(k) {
  stoneBowl(k, 32, [
    [1.478, 0],
    [1.478, 0.097, 0x945636],
    [1.443, 0.136, 0xf2b767],
    [1.443, 0.292, 'tile'],
    [1.504, 0.322, 0x925536],
    [1.522, 0.402, 0xf7bc73],
    [1.487, 0.448, 0xffe3a4],
    [1.32, 0.448, 0xffefcb],
    [1.29, 0.411, 0xfbc07d],
    [1.29, 0.372, 0x45809b],
  ])
  k.glow(0.36).cyl(0x31c7ed, 0, 0.389, 0, 1.305, 0.029, 1.305, 32)
  k.cyl(0x927461, 0, 0.475, 0, 0.402, 0.161, 0.351, 12)
  k.cyl(white, 0, 0.85, 0, 0.284, 0.662, 0.148, 12)
  for (let i = 0; i < 8; i++) {
    const p = polar(0.212, (i * TAU) / 8)
    k.cyl(0xf9bb64, p.x, 0.846, p.z, 0.052, 0.636, 0.038, 5)
  }
  stoneBowl(k, 20, [
    [0.16, 1.09],
    [0.296, 1.128, 0xe88b49],
    [0.623, 1.219, 0xffebbe],
    [0.74, 1.29, 0xf7bd65],
    [0.731, 1.345, 0x1e8095],
    [0.777, 1.366, gold],
    [0.777, 1.433, white],
    [0.715, 1.462, 0xffdda2],
    [0.681, 1.405, 0x347b95],
  ])
  k.cyl(0x48cdf6, 0, 1.423, 0, 0.701, 0.027, 0.701, 20)
  k.cyl(white, 0, 1.591, 0, 0.199, 0.349, 0.118, 12)
  k.cyl(gold, 0, 1.74, 0, 0.153, 0.054, 0.145, 12)
  k.blob(gold, 0, 1.89, 0, 0.338)
  for (let i = 0; i < 6; i++) {
    const a = (i * TAU) / 6,
      p = polar(1.25, a)
    k.blob(gold, p.x, 0.431, p.z, 0.153)
    spray(k, lowJet, a)
  }
  for (let i = 0; i < 10; i++) spray(k, spill, (i * TAU) / 10)
}
export function decorations(s, scene, anims) {
  let sections = new Map(),
    drops = new SceneryKit(),
    r = rng(513),
    groups = {},
    trees = ['pine', 'oak', 'pink'],
    shadows = []
  function plant(x, y, z, type, seed, scale) {
    const distant = Math.max(Math.abs(x), Math.abs(z)) > LIMIT
    const id = type + seed + (distant ? '_edge' : '')
    if (!groups[id]) {
      // One set of buffers, one draw per model. A profile switch only
      // changes the draw range. No extra objects, shaders or per-tree draws.
      const temp = new Kit()
      tree(temp, type, seed + 20, distant)
      const full = temp.indices
      tree(temp, type, seed + 20, distant, 'normal')
      const normal = temp.indices
      tree(temp, type, seed + 20, distant, 'fast')
      const geo = temp.mesh().geometry
      geo.setDrawRange(0, full)
      groups[id] = { matrices: [], geo, full, normal }
    }
    let m = new T.Matrix4()
      .makeRotationY(r() * TAU)
      .scale(V(scale, scale, scale))
      .setPosition(x, y, z)
    groups[id].matrices.push(m)
    shadows.push([x, y, z, scale * 1.7])
  }
  for (let b of s.objects) {
    if (goods[b.type].group !== 'scenery') continue
    let { x, z, type } = b,
      y = height(s, x, z),
      random = rng(b.id * 137)
    if (trees.includes(type)) plant(x, y, z, type, b.id % 4, 0.67 + random() * 0.57)
    else {
      const k = section(sections, x, z).at(x, y, z, (b.rot * PI) / 2)
      if (type === 'lighthouse') beacon(scene, anims, x, y, z)
      if (type === 'sailboat') {
        const vessel = new Kit()
        prop(vessel, type, random)
        boat(scene, anims, vessel, x, y, z, (b.rot * PI) / 2)
      } else if (type === 'fountain') {
        fountain(k)
        drops.at(x, y, z)
        for (let i = 0; i < 33; i++) {
          let a = polar(0.82 + r() * 0.44, r() * TAU)
          drops.blob(i % 2 ? white : 0x83ddff, a.x, 0.48 + r() * 0.17, a.z, 0.105, 0.18, 0.105)
        }
        for (let j = 0; j < 5; j++) {
          let a = polar(0.17, (j * TAU) / 5)
          drops.blob(0x91f1ff, a.x, 1.85 + r() * 0.19, a.z, 0.09, 0.52, 0.09)
        }
      } else prop(k, type, random)
      if (type !== 'flowers') shadows.push([x, y, z, type === 'fountain' ? 3.45 : 1])
    }
  }
  for (let x = -45; x <= 45; x += 2)
    for (let z = -45; z <= 45; z += 2) {
      if (Math.max(Math.abs(x), Math.abs(z)) >= 34 && r() < 0.74)
        plant(x + r(), 0, z + r(), r() < 0.65 ? 'pine' : 'oak', Math.floor(r() * 4), 0.87 + r() * 0.86)
    }
  // The mirror only needs trees close to a shoreline. Keep those instances first.
  const coastal = new Set()
  for (const [cell, l] of Object.entries(s.land)) {
    if (l.kind !== 'water') continue
    const [x, z] = cell.split(',').map(Number)
    if (near(x, z).every((p) => ground(s, ...p).kind === 'water')) continue
    for (let a = x - 7; a <= x + 7; a++) for (let b = z - 7; b <= z + 7; b++) coastal.add(key(a, b))
  }
  const batches = []
  forests.set(scene, { batches, detail: 'full', projection: new T.Matrix4() })
  for (let { geo, matrices, full, normal } of Object.values(groups)) {
    for (const m of matrices)
      m.nearLake = coastal.has(key(Math.round(m.elements[12]), Math.round(m.elements[14])))
    matrices.sort((a, b) => Number(b.nearLake) - Number(a.nearLake))
    let mesh = new T.InstancedMesh(geo, foliage, matrices.length)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.userData.forest = matrices
    mesh.userData.reflectedCount = matrices.filter((m) => m.nearLake).length
    mesh.userData.staticShadow = true
    mesh.matrixAutoUpdate = false
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    geo.computeBoundingSphere()
    const all = mesh.instanceMatrix.array
    batches.push({ mesh, full, normal, all, visible: new Float32Array(all.length) })
    scene.add(mesh)
  }
  let f = drops.mesh()
  anims.push((t) => (f.position.y = 0.075 * Math.sin(t * 6)))
  addScenery(scene, sections)
  scene.add(f)
  // The contact shader already rounds the footprint. A quad covers its
  // entire falloff with two triangles instead of a ten-triangle fan.
  const footprint = new T.PlaneGeometry(1, 1).rotateX(-PI / 2)
  let blobs = new T.InstancedMesh(footprint, shadeMaterial, shadows.length)
  blobs.userData.noMirror = true
  shadows.forEach(([x, y, z, size], i) =>
    blobs.setMatrixAt(i, new T.Matrix4().makeScale(size, 1, size * 0.88).setPosition(x, y + 0.012, z)),
  )
  scene.add(blobs)
}

// One instanced draw per tree model. The main camera only needs trees in
// its frustum, but the shadow, rain and reflection cameras each need their
// own view of the full forest. Retain the original shoreline-first ordering.
const forests = new WeakMap()
const projection = new T.Matrix4(),
  transform = new T.Matrix4(),
  frustum = new T.Frustum(),
  bounds = new T.Sphere()
// Keep a single silhouette across cameras. Panning, orbiting or walking past
// a tree never changes its detail, and the overhead maps use the same crown.
function treeDetail(view, forest) {
  const detail =
    !view.camera || view.supersample || view.budget?.mode === 'full'
      ? 'full'
      : view.lowPower
        ? 'fast'
        : 'normal'
  if (detail === forest.detail) return
  forest.detail = detail
  for (const { mesh, full, normal } of forest.batches) {
    const geo = mesh.geometry
    if (detail === 'full') geo.setDrawRange(0, full)
    else if (detail === 'fast') geo.setDrawRange(normal, geo.index.count - normal)
    else geo.setDrawRange(full, normal - full)
  }
  if (view.sceneryShadows) view.sceneryShadows.invalid = true
}
export function restoreTrees(view) {
  const forest = forests.get(view.world)
  if (!forest) return
  treeDetail(view, forest)
  for (const b of forest.batches) {
    const { mesh, all } = b
    if (mesh.instanceMatrix.array === all) continue
    mesh.instanceMatrix.array = all
    mesh.instanceMatrix.needsUpdate = true
    b.version = mesh.instanceMatrix.version
    mesh.count = b.count
  }
}
export function optimizeTrees(view) {
  const { world, camera } = view
  const forest = forests.get(world)
  if (!forest) return
  treeDetail(view, forest)
  projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const moved = !forest.projection.equals(projection)
  if (moved) forest.projection.copy(projection)
  frustum.setFromProjectionMatrix(projection)
  for (const b of forest.batches) {
    const { mesh, all, visible } = b
    // Reuse the compacted matrices until the camera moves or a reservation
    // edit rewrites the full buffer (even when its instance count is equal).
    if (moved || b.version !== mesh.instanceMatrix.version || b.count !== mesh.count) {
      b.version = mesh.instanceMatrix.version
      b.count = mesh.count
      b.visibleCount = 0
      for (let i = 0; i < b.count; i++) {
        transform.fromArray(all, i * 16)
        bounds.copy(mesh.geometry.boundingSphere).applyMatrix4(transform)
        if (frustum.intersectsSphere(bounds)) transform.toArray(visible, b.visibleCount++ * 16)
      }
    }
    if (b.visibleCount === b.count) continue
    mesh.instanceMatrix.array = visible
    mesh.instanceMatrix.needsUpdate = true
    mesh.count = b.visibleCount
  }
}

export const disc = new T.CircleGeometry(0.5, 10).rotateX(-PI / 2)
export const shadeMaterial = new T.MeshBasicMaterial({
  color: 0x183725,
  transparent: true,
  opacity: 0.32,
  depthWrite: false,
})
// Feather contact shadows in object space, including the instanced guests.
shadeMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader =
    'varying vec2 contactUV;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\ncontactUV = position.xz;',
    )
  shader.fragmentShader =
    'varying vec2 contactUV;\n' +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      'diffuseColor.a *= 1. - smoothstep(.18, .49, length(contactUV));\n#include <opaque_fragment>',
    )
}
