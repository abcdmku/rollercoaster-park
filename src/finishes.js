import * as T from 'three'

// The modeller's palette doubles as a material key. The batches can share
// one shader even where a wood rail, a steel pin and a brass cap meet.
export const timber = 1,
  steel = 2,
  brass = 3
const finishes = new Map()
for (const c of [0x904721, 0x775743, 0xa96539, 0x653f2a, 0xc08b57, 0x7d3e1c, 0x713330, 0xb28c67])
  finishes.set(c, timber)
for (const c of [0x677288, 0xbfcbd2, 0x485673]) finishes.set(c, steel)
for (const c of [0xffb414, 0xffbf50, 0xfca834, 0xf7b54d]) finishes.set(c, brass)
export const finishFor = (color) => finishes.get(color)

// A tile of long, broken wood fibres bending around two small knots. One
// channel, mipmapped to an even stain on receding rails and station floors.
export function grainMap() {
  const size = 64
  const pixels = new Uint8Array(size * size)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const a = (x * Math.PI) / 32
      const bend = Math.sin(a) + 0.6 * Math.cos(a * 2 + y * 0.2)
      const fibre = Math.floor(y + bend)
      const fleck = Math.floor((x + fibre * 5) / 8)
      let shade = 128 + 16 * Math.sin(fibre * 2.674) + 10 * Math.cos(fibre * 0.6 + fleck)
      for (const [u, v] of [
        [22, 19],
        [44, 43],
      ]) {
        const r = (x - u) ** 2 * 0.11 + (y - v) ** 2
        if (r < 3) shade = 74
        else if (r < 7) shade = 153
        else if (r < 13) shade = 97
      }
      pixels[x + y * size] = shade
    }
  const map = new T.DataTexture(pixels, size, size, T.RedFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.NearestFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}
