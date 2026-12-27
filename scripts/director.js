// Appended to the game entry point by record.mjs only for offline capture.
import { gameName } from './identity.js'
{
  const comp = document.createElement('canvas')
  comp.width = 1280
  comp.height = 720
  const ctx = comp.getContext('2d')
  ctx.imageSmoothingEnabled = false
  const lay = document.createElement('canvas')
  lay.width = 640
  lay.height = 360
  const hud = lay.getContext('2d')
  hud.imageSmoothingEnabled = false
  const smooth = (t) => T.MathUtils.smoothstep(t, 0, 1)
  const cut = [0, 126, 276, 405, 555, 708, 804, 908, 1080]
  let seq = -1,
    guest,
    wheelSite
  const transition = 8
  const tail = []
  const mix = new OfflineAudioContext(2, 36000 * 48, 48000)
  window.prime = async () => {
    sound.enabled = true
    sound.clock = 0
    await sound.load(mix)
    if (Object.keys(sound.buffers).length !== 16) throw new Error('Missing effects')
  }
  window.samples = async () => {
    const b = await mix.startRendering()
    const ch = [b.getChannelData(0), b.getChannelData(1)]
    const out = new Int16Array(b.length * 2)
    for (let j = 0; j < b.length; j++)
      for (let i = 0; i < 2; i++)
        out[j * 2 + i] = Math.round(Math.max(-1, Math.min(1, ch[i][j])) * 32767)
    window.soundData = new Uint8Array(out.buffer)
    return out.byteLength
  }
  window.soundPart = (off, len) => {
    const part = window.soundData.subarray(off, off + len)
    let binary = ''
    for (let j = 0; j < part.length; j += 8192)
      binary += String.fromCharCode(...part.subarray(j, j + 8192))
    return btoa(binary)
  }
  const ortho = (cx, cz, zoom, yaw, pitch, perspective = false) => {
    Object.assign(view, { cx, cz, zoom, yaw, pitch, perspective })
    view.cameraUpdate()
  }
  const walk = (x, z, yaw, pitch = 0.08, bob = 0) => {
    view.walk = { x, z, yaw, pitch, bob, stride: 0 }
    view.cameraChanged = true
  }
  function reset(j) {
    view.home()
    view.hideGhost()
    view.glance = false
    view.lookPitch = view.lookYaw = 0
    view.lighting = 0
    view.trainIndex = 0
    s = newPark('pine')
    if (j === 1) {
      wheelSite = s.objects.find((b) => b.id === 3)
      s.objects = s.objects.filter((b) => b !== wheelSite)
    }
    if (j === 3) s.time = 76
    net = connect(s)
    view.cameraUpdate()
    view.rebuild(s)
    view.dirty = true
    if (j === 2) {
      guest = s.people.find((g) => g.id === 546)
      ortho(0.1, 5.5, 1.92, 0.19, 0.62)
      view.camera = view.cam
      view.scene.fog.near = view.orbitDistance + 5
      view.scene.fog.far = view.orbitDistance + 78
    }
    if (j === 4) {
      view.lighting = 1
      view.riding = 3
      const wheel = net.byId[3]
      wheel.running = true
      wheel.elapsed = 4
    }
    if (j === 5 || j === 6) {
      view.lighting = j === 6 ? 1 : 0
      const rocket = net.byId[2]
      rocket.running = true
      rocket.progress = j === 5 ? 0.197 : 0.64
      if (j === 5) view.riding = 2
    }
    if (j === 7) view.lighting = 2
  }
  function direct(n, j) {
    const t = n / 30
    if (j !== seq) {
      reset(j)
      seq = j
    }
    const k = n - cut[j]
    const v = k / (cut[j + 1] - cut[j])
    sound.clock = t
    const dt = (j === 5 ? 0.75 : j === 6 ? 0.84 : 1) / 60
    step(s, net, dt)
    if (j === 0) {
      ortho(0, 0, 0.94 + 0.165 * smooth(v), 0.6 + v * 0.29, 0.57 - 0.07 * v)
    }
    if (j === 1) {
      ortho(4.8, -5.6, 1.76 - 0.17 * v, 0.7 - v * 0.33, 0.62 - 0.13 * v)
      if (k === 63) {
        const b = wheelSite
        build(s, net, b.type, b.x, b.z, b.rot, { ports: b.ports, open: true })
        net = connect(s)
        view.rebuild(s)
        sound.play(buildSound(b.type), 0.85)
      }
    }
    if (j === 2) {
      if (k === 0) {
        watchGuest(guest)
        sound.play('click')
      }
      if (view.walk) visitFrame(dt)
    }
    if (j === 3)
      walk(
        0,
        15 - 3.25 * v,
        0.04 + 0.23 * v,
        0.048 - 0.08 * Math.sin(Math.PI * v),
        0.009 * Math.sin(k * 0.25),
      )
    if (j === 4) {
      view.lookPitch = 0.075 - v * 0.24
      view.lookYaw = 0.32 - v * 0.72
    }
    if (j === 6) ortho(-8.4, 4.6, 2.31 - 0.42 * v, -0.63 + v * 0.51, 0.31 + 0.05 * v, true)
    if (j === 7) ortho(1, 1, 1.45 - 0.55 * smooth(v), 0.49 + 0.46 * v, 0.47 + 0.09 * v)
    return dt
  }
  const rect = (x, y, w, h, col) => {
    hud.fillStyle = col
    hud.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  let logo
  // Stamp the letters on an integer grid. All edge, shadow and face pixels
  // are opaque palette entries, including corners and counters.
  function lettering() {
    const mask = document.createElement('canvas')
    mask.width = 320
    mask.height = 34
    const g = mask.getContext('2d')
    g.font = '35px "Jersey 10"'
    g.textAlign = 'center'
    g.fillText(gameName, 160, 26)
    const data = g.getImageData(0, 0, 320, 34).data
    const out = document.createElement('canvas')
    out.width = 640
    out.height = 68
    const dest = out.getContext('2d')
    const pixels = []
    let top = 34,
      bottom = 0
    for (let y = 0; y < 34; y++)
      for (let x = 0; x < 320; x++) {
        if (data[(y * 320 + x) * 4 + 3] < 128) continue
        pixels.push([2 * x, 2 * y])
        top = Math.min(y, top)
        bottom = Math.max(y, bottom)
      }
    for (const [dy, pad, color] of [
      [5, 5, '#151326'],
      [5, 3, '#821f25'],
      [4, 3, '#bd431b'],
      [0, 4, '#211729'],
      [0, 2, '#54251c'],
    ]) {
      dest.fillStyle = color
      for (const [x, y] of pixels) dest.fillRect(x - pad, y - pad + dy, 2 + 2 * pad, 2 + 2 * pad)
    }
    const colors = [
      '#fffde7',
      '#fff7c8',
      '#fff1ad',
      '#ffeb97',
      '#ffe788',
      '#ffd145',
      '#ffc236',
      '#ffb325',
      '#ffa11e',
      '#ff9317',
    ]
    for (const [x, y] of pixels) {
      dest.fillStyle = colors[Math.round((9 * (y / 2 - top)) / (bottom - top))]
      dest.fillRect(x, y, 2, 2)
    }
    return out
  }
  function title(y, amt) {
    if (!amt) return
    logo ??= lettering()
    hud.save()
    hud.globalAlpha = amt
    hud.drawImage(logo, 0, y - 52 + Math.round(9 * (1 - amt)))
    hud.restore()
  }
  function label(txt, amt) {
    hud.save()
    hud.globalAlpha = amt
    hud.font = '23px "Jersey 10"'
    const w = Math.round(hud.measureText(txt).width) + 26
    const x = 19 - Math.round(6 * (1 - amt)),
      y = 307
    rect(x + 2, y + 2, w, 31, '#141b21a0')
    rect(x, y, w, 31, '#17202a')
    rect(x + 1, y + 1, w - 2, 29, '#ffdf90')
    rect(x + 2, y + 2, w - 4, 27, '#6b442e')
    rect(x + 2, y + 2, w - 5, 26, '#1b5148')
    rect(x + 4, y + 4, w - 9, 1, '#428573')
    rect(x + 4, y + 25, w - 9, 1, '#103832')

    hud.fillStyle = '#13232a'
    hud.fillText(txt, x + 13, y + 23)
    hud.fillStyle = '#fff3cf'
    hud.fillText(txt, x + 13, y + 22)
    hud.restore()
  }
  function paint(n) {
    const k = n - cut[seq],
      left = cut[seq + 1] - n
    hud.clearRect(0, 0, 640, 360)
    if (seq === 1 && k < 76) {
      const point = (x, z) => {
        const v = new T.Vector3(wheelSite.x + x, 0.1, wheelSite.z + z).project(view.camera)
        return [Math.round((1 + v.x) * 320), Math.round((1 - v.y) * 180)]
      }
      hud.save()
      if (k < 63) {
        hud.globalAlpha = smooth((k - 19) / 12)
        hud.beginPath()
        for (const [x, z] of [
          [-4.5, -2.5],
          [4.5, -2.5],
          [4.5, 2.5],
          [-4.5, 2.5],
        ])
          hud.lineTo(...point(x, z))
        hud.closePath()
        hud.fillStyle = '#ffed823b'
        hud.fill()
        hud.strokeStyle = '#402b1c'
        hud.lineWidth = 3
        hud.stroke()
        hud.strokeStyle = '#ffef87'
        hud.lineWidth = 1.5
        hud.stroke()
      }
      hud.globalAlpha = smooth((k - 9) / 6) * smooth((76 - k) / 9)
      const [x, y] = point(0, 0),
        travel = 1 - smooth((k - 12) / 34)
      const cursor = [
        '#',
        '##',
        '#o#',
        '#oo#',
        '#ooo#',
        '#oooo#',
        '#ooooo#',
        '#oooooo#',
        '#ooooooo#',
        '#oooo####',
        '#oo#oo#',
        '#o# #oo#',
        '##  #oo#',
        '     ##',
      ]
      cursor.forEach((row, j) =>
        [...row].forEach((pixel, i) => {
          if (pixel !== ' ')
            rect(
              x + i * 2 + 124 * travel,
              y + j * 2 + 55 * travel + 3 * smooth(1 - Math.abs(k - 63) / 4),
              2,
              2,
              pixel === '#' ? '#181522' : '#fffde0',
            )
        }),
      )
      hud.restore()
    }
    if (seq === 0) title(274, smooth((k - 10) / 10) * smooth((left - 4) / 10))
    if (seq === 7) title(205, smooth((k - 63) / 12))
    const desc = [
      '',
      'Build a Sky Wheel',
      'Follow a guest',
      'Walk in the rain',
      'Sky Wheel',
      'Firebolt',
      '',
      '',
    ]
    if (desc[seq]) label(desc[seq], smooth((k - 3) / 7) * smooth((left - 8) / 8))
    if (seq === 7 && left < 16) rect(0, 0, 640, 360, 'rgba(9,15,24,' + smooth(1 - left / 16) + ')')
    ctx.drawImage(canvas, 0, 0, 1280, 720)
    if (seq && k < transition) {
      ctx.globalAlpha = 1 - smooth((k + 0.5) / transition)
      ctx.drawImage(tail[k * 2], 0, 0, comp.width, comp.height)
      ctx.globalAlpha = 1
    }
    ctx.drawImage(lay, 0, 0, 1280, 720)
  }
  window.capture = (n) => {
    const j = cut.findLastIndex((f) => f <= n)
    // Continue the outgoing simulation through the dissolve so neither
    // camera freezes and lighting changes never cut across a single frame.
    if (seq >= 0 && j !== seq) {
      for (let i = 0; i < transition * 2; i++) {
        const frame = n + i / 2
        view.frame(direct(frame, seq), 500 + (1000 * frame) / 30)
        const copy = (tail[i] ??= document.createElement('canvas'))
        copy.width = canvas.width
        copy.height = canvas.height
        copy.getContext('2d').drawImage(canvas, 0, 0)
      }
    }
    const dt = direct(n, j)
    view.frame(dt, 500 + (1000 * n) / 30)
    if (j === 2 && n === cut[j] && view.approach) view.approach.duration = 2650
    sound.update(view, 1)
    paint(n)
    return comp.toDataURL()
  }
}
