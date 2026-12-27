// Small bitmap sprites are drawn at their native grid and scaled with nearest filtering.
const sprites = {}
export function icon(name, sz = 32) {
  if (!sprites[name]) sprites[name] = paint(name)
  return (
    '<img draggable="false" alt="" width="' + sz + '" height="' + sz + '" src="' + sprites[name] + '">'
  )
}
function paint(name) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 24
  const ctx = cv.getContext('2d', { willReadFrequently: true }),
    ink = '#20233c',
    cream = '#fffbe1',
    gold = '#ffb916',
    light = '#fff38e',
    orange = '#de6718',
    red = '#f33e36',
    ruby = '#ac2231',
    blue = '#2582d8',
    navy = '#1a447d',
    green = '#3dba51',
    pine = '#00654e',
    gray = '#9aabb8',
    brown = '#8a4325',
    sand = '#f49d64',
    skin = '#ffd696'
  function box(c, x, y, w = 1, h = 1) {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  function stroke(c, x, y, X, Y, w = 1) {
    let l = Math.max(Math.abs(X - x), Math.abs(Y - y), 1)
    for (let i = 0; i <= l; i++)
      box(c, Math.round(x + ((X - x) * i) / l), Math.round(y + ((Y - y) * i) / l), w, w)
  }
  function ball(c, x, y, w, h = w) {
    for (let i = -h; i <= h; i++)
      for (let j = -w; j <= w; j++)
        if ((i / (h + 0.37)) ** 2 + (j / (w + 0.37)) ** 2 <= 1) box(c, x + j, y + i)
  }
  function poly(c, pts) {
    for (let y = 0; y < 24; y++)
      for (let x = 0; x < 24; x++) {
        let b = false
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          let [a, f] = pts[i],
            [u, v] = pts[j]
          if (f > y !== v > y && x < ((u - a) * (y - f)) / (v - f) + a) b = !b
        }
        if (b) box(c, x, y)
      }
  }
  function rim() {
    let copy = ctx.getImageData(0, 0, 24, 24)
    for (let i = 0; i < 576; i++)
      if (copy.data[i * 4 + 3]) {
        let x = i % 24,
          y = Math.floor(i / 24)
        box(ink, x - 1, y, 3, 1)
        box(ink, x, y - 1, 1, 3)
      }
    let tmp = ctx.getImageData(0, 0, 24, 24)
    for (let i = 0; i < 576; i++)
      if (copy.data[i * 4 + 3]) for (let j = 0; j < 4; j++) tmp.data[i * 4 + j] = copy.data[i * 4 + j]
    ctx.putImageData(tmp, 0, 0)
  }
  function head(x, y, c, shirt) {
    box(shirt, x - 4, y + 5, 9, 4)
    box(shirt, x - 3, y + 4, 7, 2)
    box(ink, x - 3, y + 2, 7, 2)
    box(sand, x - 3, y - 1, 7, 4)
    box(skin, x - 2, y, 5, 3)
    box(c, x - 3, y - 3, 7, 3)
    box(c, x - 2, y - 4, 5, 1)
    box(c, x - 3, y, 1, 2)
    box(ink, x - 1, y + 1)
    box(ink, x + 2, y + 1)
  }
  function coin(x, y) {
    box(ink, x - 6, y - 2, 13, 5)
    box(ink, x - 4, y - 3, 9, 7)
    box(orange, x - 5, y - 1, 11, 3)
    box(gold, x - 4, y, 6, 3)
    box(light, x - 5, y - 1, 11, 2)
    box(light, x - 4, y - 2, 9, 2)
    box(gold, x - 3, y - 1, 8, 2)
    box(cream, x - 4, y - 1, 3)
    box(orange, x + 2, y + 1, 2, 2)
  }
  function tile(top, side) {
    poly(side, [
      [2, 9],
      [12, 5],
      [22, 9],
      [22, 16],
      [12, 21],
      [2, 16],
    ])
    poly(brown, [
      [12, 10],
      [22, 9],
      [22, 16],
      [12, 21],
    ])
    poly(top, [
      [2, 8],
      [12, 3],
      [22, 8],
      [22, 10],
      [12, 15],
      [2, 10],
    ])
  }
  if (name === 'save') {
    box(navy, 3, 3, 18, 18)
    box(blue, 4, 3, 15, 17)
    box(ink, 7, 3, 10, 8)
    box(gray, 8, 3, 8, 7)
    box(ink, 13, 4, 2, 5)
    box(cream, 6, 13, 12, 8)
    box('#e35c30', 6, 13, 12, 2)
    box(gray, 8, 16, 8)
    box(gray, 8, 18, 7)
  } else if (name === 'zoomIn' || name === 'zoomOut') {
    stroke(ink, 13, 13, 18, 18, 4)
    stroke(brown, 15, 15, 19, 19, 3)
    stroke(sand, 16, 15, 20, 19)
    ball(ink, 9, 9, 7)
    ball(gray, 9, 9, 6)
    ball('#b0eafa', 9, 9, 5)
    box(cream, 6, 5, 4)
    box(cream, 5, 6, 2, 3)
    box(ink, 5, 9, 9, 2)
    if (name === 'zoomIn') box(ink, 9, 5, 2, 9)
  } else if (name === 'map') {
    for (let i = 0; i < 3; i++) {
      const x = 3 + 6 * i
      poly(i % 2 ? '#c09a61' : '#ffe6a7', [
        [x, 5 + (i % 2) * 2],
        [x + 6, 7 - (i % 2) * 2],
        [x + 6, 20 - (i % 2) * 2],
        [x, 18 + (i % 2) * 2],
      ])
    }
    stroke(blue, 5, 7, 12, 14, 2)
    stroke(blue, 12, 14, 18, 12, 2)
    stroke(red, 13, 8, 17, 12, 2)
    stroke(red, 13, 12, 17, 8, 2)
    box(green, 5, 14, 3, 3)
  } else if (name === 'eye') {
    ball(cream, 11, 12, 10, 6)
    ball(blue, 12, 12, 5)
    ball(ink, 12, 12, 3)
    box(cream, 10, 9, 3, 2)
    stroke(ink, 2, 11, 6, 7)
    stroke(ink, 17, 7, 21, 11)
  } else if (name === 'water') {
    tile('#35abdb', '#367e9d')
    stroke(cream, 5, 9, 9, 7)
    stroke(cream, 9, 7, 14, 9)
    stroke(cream, 14, 9, 16, 8)
    stroke('#7ff2eb', 8, 11, 13, 12)
    box(navy, 13, 16, 2, 2)
  } else if (name === 'list') {
    box(brown, 4, 4, 16, 18)
    box('#fff7c0', 5, 5, 14, 15)
    box(gray, 9, 2, 6, 4)
    box(ink, 11, 3, 2)
    for (let y of [8, 12, 16]) {
      box(y === 12 ? red : green, 7, y, 2, 2)
      box(navy, 10, y, 7)
      box(gray, 10, y + 1, 5)
    }
  } else if (name === 'grid') {
    for (let i = 0; i < 4; i++) {
      stroke(cream, 3 + 3 * i, 10 - 2 * i, 12 + 3 * i, 16 - 2 * i)
      stroke(gold, 3 + 3 * i, 10 + 2 * i, 12 + 3 * i, 4 + 2 * i)
    }
  } else if (name === 'spanner') {
    stroke(ink, 4, 16, 14, 6, 4)
    stroke(gray, 4, 17, 15, 6, 3)
    ball(gray, 16, 7, 5)
    ball(ink, 5, 18, 1)
    box(ink, 16, 3, 5, 4)
    stroke(cream, 7, 14, 12, 9)
  } else if (name === 'sign') {
    box(brown, 10, 4, 3, 18)
    box(sand, 10, 5, 1, 15)
    poly(gold, [
      [3, 6],
      [16, 6],
      [22, 11],
      [16, 16],
      [3, 16],
    ])
    stroke(cream, 4, 6, 15, 6)
    box(ink, 6, 10, 9, 2)
    box(ink, 13, 9, 2, 4)
  } else if (name === 'select') {
    poly(ink, [
      [4, 2],
      [21, 15],
      [14, 16],
      [18, 21],
      [13, 23],
      [10, 17],
      [5, 21],
    ])
    poly(gray, [
      [5, 4],
      [19, 14],
      [12, 15],
      [16, 20],
      [14, 21],
      [10, 15],
      [6, 19],
    ])
    poly('#ffffff', [
      [5, 4],
      [17, 13],
      [11, 13],
      [14, 20],
      [10, 14],
      [6, 17],
    ])
  } else if (name === 'rides') {
    for (let i = 0; i < 3; i++) {
      let x = 5 + i * 6,
        y = 5 - i
      box(navy, x, y, 3, 8)
      box(blue, x, y, 2, 6)
      box('#9adffe', x, y, 2)
      stroke(gray, x + 2, y + 3, x + 5, y + 6, 2)
    }
    for (let x of [6, 16]) {
      ball(ink, x, 18, 2)
      box(gray, x, 18)
    }
    poly(ruby, [
      [2, 10],
      [16, 8],
      [19, 6],
      [22, 9],
      [20, 16],
      [6, 18],
      [3, 16],
    ])
    poly(red, [
      [2, 10],
      [16, 8],
      [19, 6],
      [22, 9],
      [20, 13],
      [6, 16],
      [3, 15],
    ])
    stroke('#ff9175', 3, 10, 15, 8)
    stroke(gold, 5, 13, 19, 11, 2)
    stroke(cream, 16, 9, 20, 8)
    stroke(ink, 2, 21, 21, 18)
    stroke(gray, 3, 21, 21, 18)
  } else if (name === 'burger') {
    box(brown, 3, 16, 18, 5)
    box(orange, 2, 15, 20, 4)
    box(gold, 3, 16, 17, 2)
    box('#552929', 1, 12, 22, 4)
    box('#a44524', 3, 12, 16, 2)
    box(red, 3, 11, 18, 2)
    box(green, 1, 9, 22, 2)
    for (let i of [2, 9, 15, 20]) box(green, i, 10, 2, 2)
    ball(orange, 11, 7, 9, 5)
    box(orange, 2, 7, 20, 3)
    box(gold, 3, 6, 17, 3)
    box(gold, 5, 4, 13, 3)
    box(gold, 8, 3, 7, 1)
    for (const [x, y] of [
      [5, 7],
      [9, 4],
      [11, 7],
      [15, 5],
    ])
      box(cream, x, y, 2)
  } else if (name === 'drink') {
    stroke(red, 13, 8, 16, 1, 2)
    box(red, 16, 1, 5, 2)
    poly(navy, [
      [5, 8],
      [20, 8],
      [18, 23],
      [7, 23],
    ])
    poly(blue, [
      [5, 8],
      [18, 8],
      [16, 22],
      [7, 22],
    ])
    box('#73d7ed', 7, 10, 2, 9)
    box(gray, 4, 7, 17, 3)
    box(cream, 5, 6, 15, 2)
    ball(light, 12, 15, 4)
    ball(gold, 12, 15, 3)
    stroke(cream, 10, 13, 14, 16)
    stroke(cream, 14, 13, 10, 16)
  } else if (name === 'ice') {
    poly(orange, [
      [5, 10],
      [19, 10],
      [13, 23],
      [11, 23],
    ])
    poly(gold, [
      [6, 11],
      [16, 11],
      [12, 22],
    ])
    for (let i = 0; i < 3; i++) stroke(brown, 8 + i * 3, 13, 11 + i * 2, 17)
    ball('#d94164', 12, 9, 7, 5)
    ball('#ff98ad', 11, 8, 6, 5)
    ball(cream, 10, 6, 3, 2)
    ball(red, 14, 3, 2)
    box(cream, 13, 2)
  } else if (name === 'shops') {
    box(brown, 4, 9, 16, 12)
    box(sand, 5, 10, 13, 10)
    box(ink, 6, 10, 12, 6)
    box(gold, 7, 17, 10, 3)
    box(cream, 4, 15, 16, 2)
    box('#89d9ff', 8, 12, 2, 3)
    box(red, 14, 13, 2, 2)
    for (let i = 0; i < 5; i++) {
      let c = i % 2 ? cream : red
      poly(c, [
        [5 + i * 3, 4],
        [8 + i * 3, 4],
        [6 + i * 4, 9],
        [2 + i * 4, 9],
      ])
      box(c, 2 + i * 4, 9, 4, 2)
      box(i % 2 ? gray : ruby, 2 + i * 4, 11, 4)
      box(c, 3 + i * 4, 11, 2)
    }
    box('#ff9870', 5, 3, 14)
    box(cream, 8, 4, 2)
  } else if (name === 'paths') {
    tile('#ecc18a', '#b16c3e')
    stroke('#fdf1af', 3, 9, 12, 5)
    stroke('#fdf1af', 12, 5, 20, 9)
    for (let i = 0; i < 3; i++) stroke(brown, 4 + i * 4, 11 + i * 2, 14 + i * 4, 6 + i * 2)
    stroke(brown, 7, 7, 16, 12)
    stroke('#f9d89f', 7, 8, 16, 13)
    box('#77391b', 12, 15, 1, 5)
  } else if (name === 'terrain') {
    tile('#83d646', '#c77a3b')
    stroke(green, 2, 10, 11, 14, 2)
    stroke(pine, 12, 14, 20, 10, 2)
    box('#a3f458', 10, 6, 4, 2)
    box('#b2f674', 7, 8, 3)
    box(brown, 6, 15, 2, 2)
    box(sand, 9, 18)
    box('#562e22', 17, 15, 2, 2)
  } else if (name === 'scenery') {
    box(brown, 9, 13, 5, 9)
    box(sand, 10, 17, 1, 4)
    ball(pine, 11, 10, 8, 6)
    ball(pine, 6, 12, 4)
    ball(pine, 17, 11, 4)
    ball(green, 6, 10, 4)
    ball(green, 12, 6, 5)
    ball(green, 15, 10, 4)
    ball('#97dc45', 9, 7, 4, 3)
    ball('#97dc45', 13, 5, 3)
    box('#d4f75a', 10, 4, 3, 2)
    box('#c4f162', 5, 9, 2)
    box('#218742', 9, 13, 5, 2)
  } else if (name === 'walk') {
    stroke(navy, 10, 14, 7, 19, 3)
    stroke(navy, 11, 14, 14, 18, 3)
    box(ink, 6, 20, 5, 2)
    box(ink, 14, 20, 5, 2)
    box(orange, 6, 9, 5, 6)
    head(11, 6, brown, red)
    box(blue, 8, 2, 8, 4)
    box('#58c1fe', 9, 2, 4)
    box(navy, 12, 5, 7, 1)
    stroke(skin, 15, 12, 18, 10, 2)
    box(skin, 18, 8, 2, 3)
  } else if (name === 'staff') {
    box(navy, 4, 18, 16, 4)
    box(blue, 6, 16, 12, 6)
    box(cream, 11, 17, 2, 4)
    box(ink, 8, 14, 8, 3)
    box(brown, 6, 7, 12, 7)
    box(sand, 7, 10, 11, 5)
    box(skin, 9, 9, 9, 5)
    box(sand, 10, 14, 6, 2)
    box(ink, 11, 11, 1, 2)
    box(ink, 16, 11, 1, 2)
    box(ink, 5, 8, 16, 2)
    box(blue, 5, 4, 13, 4)
    box(blue, 7, 3, 9)
    box(navy, 6, 7, 14, 2)
    box('#8bd5ff', 7, 4, 3)
    box(gold, 12, 5, 3, 2)
    box(gold, 15, 19, 2)
  } else if (name === 'remove') {
    stroke(brown, 4, 19, 15, 8, 3)
    stroke(sand, 4, 19, 15, 8)
    poly(gray, [
      [5, 9],
      [10, 4],
      [13, 5],
      [15, 3],
      [21, 9],
      [17, 13],
      [15, 11],
      [13, 13],
      [10, 10],
    ])
    stroke(cream, 6, 8, 10, 4, 2)
    stroke('#53617b', 12, 12, 16, 8, 2)
    stroke(red, 15, 5, 19, 9, 2)
  } else if (name === 'money') {
    for (let i = 0; i < 4; i++) coin(8, 17 - i * 4)
    coin(15, 18)
    coin(15, 14)
    return cv.toDataURL()
  } else if (name === 'people') {
    head(6, 9, brown, green)
    head(16, 8, orange, red)
    box(ink, 7, 11, 10, 10)
    head(11, 12, '#633120', blue)
  } else if (name === 'star') {
    poly(orange, [
      [12, 1],
      [15, 8],
      [23, 9],
      [17, 15],
      [19, 22],
      [12, 18],
      [5, 22],
      [7, 15],
      [1, 9],
      [9, 8],
    ])
    poly(gold, [
      [12, 1],
      [15, 8],
      [22, 9],
      [16, 14],
      [18, 20],
      [12, 16],
      [6, 20],
      [8, 14],
      [1, 9],
      [9, 8],
    ])
    stroke(light, 11, 7, 9, 10, 2)
    box(cream, 6, 10, 3, 2)
  } else if (name === 'camera') {
    box(navy, 2, 7, 20, 13)
    box(cream, 2, 6, 20, 5)
    box(gray, 2, 9, 20, 2)
    box(ink, 8, 4, 8, 3)
    box(cream, 9, 4, 6, 2)
    box(red, 4, 4, 2, 2)
    box(gold, 18, 7, 3, 2)
    ball(ink, 12, 13, 6)
    ball(gray, 12, 13, 5)
    ball(navy, 12, 13, 4)
    ball(blue, 12, 13, 3)
    box(cream, 10, 10, 3, 2)
    box('#67eaf4', 13, 15, 2, 1)
  } else if (name === 'twilight' || name === 'moon') {
    if (name === 'twilight') {
      ball(orange, 9, 11, 7)
      ball(gold, 8, 10, 6)
      box(light, 5, 6, 5, 2)
    }
    ball(navy, 15, 13, 7)
    ball(cream, 14, 13, 5)
    ball(navy, 16, 11, 4)
    stroke(light, 19, 3, 19, 7)
    stroke(light, 17, 5, 21, 5)
    box(light, 15, 14, 2, 2)
  } else if (name === 'sun') {
    for (let i = 0; i < 8; i++) {
      let x = Math.cos((i * Math.PI) / 4),
        y = Math.sin((i * Math.PI) / 4)
      stroke(gold, 11 + 8 * x, 11 + 8 * y, 11 + 10 * x, 11 + 10 * y, 2)
    }
    ball(orange, 12, 12, 6)
    ball(gold, 11, 11, 5)
    box(cream, 9, 8, 3, 2)
    box(light, 8, 10, 2)
  } else if (name === 'rain' || name === 'cloud') {
    ball(cream, 8, 11, 5)
    ball(gray, 14, 11, 6)
    ball(cream, 12, 8, 5)
    ball(gray, 18, 12, 3)
    if (name === 'rain') for (let x of [6, 11, 16]) stroke(blue, x, 18, x - 1, 20, 2)
  } else if (name === 'park') {
    box(cream, 4, 2, 2, 20)
    poly(ruby, [
      [6, 3],
      [13, 3],
      [19, 6],
      [22, 4],
      [22, 13],
      [17, 15],
      [11, 12],
      [6, 13],
    ])
    poly(red, [
      [6, 3],
      [13, 3],
      [17, 5],
      [21, 5],
      [21, 12],
      [16, 13],
      [12, 10],
      [6, 11],
    ])
    box('#ff9470', 7, 4, 5, 2)
    box(gold, 3, 1, 4, 3)
    box(gray, 3, 20, 5, 2)
  } else {
    if (name === 'pause') {
      box(ink, 5, 5, 5, 14)
      box(ink, 14, 5, 5, 14)
    }
    if (name === 'play')
      poly(ink, [
        [6, 3],
        [21, 12],
        [6, 21],
      ])
    if (name === 'fast' || name === 'turbo') {
      let n = name === 'fast' ? 2 : 3
      for (let i = 0; i < n; i++) {
        let x = (n === 2 ? 3 : 1) + i * (n === 2 ? 9 : 7)
        poly(ink, [
          [x, 5],
          [x + (n === 2 ? 9 : 7), 12],
          [x, 19],
        ])
      }
    }
    if (name === 'plus' || name === 'minus') {
      box(ink, 4, 10, 16, 4)
      if (name === 'plus') box(ink, 10, 4, 4, 16)
    }
    if (name === 'down')
      poly(ink, [
        [3, 8],
        [21, 8],
        [12, 17],
      ])
    if (name === 'close') {
      stroke(ink, 5, 5, 16, 16, 3)
      stroke(ink, 5, 16, 16, 5, 3)
    }
    if (name === 'left' || name === 'right') {
      if (name === 'right') {
        ctx.translate(24, 0)
        ctx.scale(-1, 1)
      }
      box(ink, 7, 5, 10, 3)
      box(ink, 16, 6, 3, 3)
      box(ink, 18, 8, 3, 9)
      box(ink, 16, 16, 3, 3)
      box(ink, 6, 17, 11, 3)
      poly(ink, [
        [2, 7],
        [10, 1],
        [10, 13],
      ])
    }
    if (name === 'home') {
      poly(ink, [
        [1, 12],
        [12, 2],
        [23, 12],
        [20, 12],
        [20, 21],
        [5, 21],
        [5, 12],
      ])
      box(cream, 10, 14, 5, 7)
    }
    if (name === 'expand') {
      for (let i = 0; i < 2; i++) {
        ctx.translate(24, 24)
        ctx.rotate(Math.PI)
        box(ink, 3, 3, 8, 3)
        box(ink, 3, 3, 3, 8)
        stroke(ink, 5, 5, 9, 9, 3)
      }
    }
    return cv.toDataURL()
  }
  rim()
  return cv.toDataURL()
}
