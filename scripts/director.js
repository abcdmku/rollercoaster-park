// Appended to the game entry point by record.mjs only for offline capture.
import { gameName } from './identity.js'
import { seatsPerTrain } from './operations.js'
import { trackDrops } from './thrill.js'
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
  // The new wheel lands on a beat, four after the shot begins.
  const placed = 60
  const smooth = (t) => T.MathUtils.smoothstep(t, 0, 1)
  // Shot boundaries in thirtieths of a second. Each one falls on a beat of the
  // 120 BPM theme, and the drops arrive as it builds.
  const cut = [0, 96, 201, 261, 321, 396, 501, 561, 636, 726, 831, 936, 1080]
  const [
    opening,
    building,
    carousel,
    swings,
    hopper,
    follow,
    rain,
    flume,
    plunge,
    firebolt,
    phone,
    finale,
  ] = cut.keys()
  // The phone shot runs a second copy of the game with a touchscreen. This one
  // draws the phone around it.
  const touchscreen = window.matchMedia('(pointer: coarse)').matches
  window.phoneShot = phone
  window.phoneSize = { width: 780, height: 360 }
  const transition = 5
  let seq = -1,
    filmTime = 0,
    guest,
    wheelSite,
    runner,
    drop,
    mix
  window.cuts = cut
  window.dissolve = transition * 2
  // Ride volume in decibels. The theme leads until the drops take over.
  const levels = {
    [opening]: -9,
    [building]: -7,
    [carousel]: -6,
    [swings]: -6,
    [hopper]: -3,
    [follow]: -6,
    [rain]: 0,
    [flume]: -2.5,
    [plunge]: -1,
    [firebolt]: -1,
    [phone]: -6,
    [finale]: -8,
  }
  window.levels = Object.values(levels)
  // Every shot records in its own browser with its own slice of the soundtrack,
  // plus enough of a tail to cover the dissolve into the next one.
  window.prime = async (j) => {
    const length = (cut[j + 1] - cut[j] + (j < finale ? transition : 0)) / 30
    mix = new OfflineAudioContext(2, Math.round(length * 48000), 48000)
    sound.enabled = true
    sound.musicEnabled = false
    sound.clock = 0
    await sound.load(mix)
    if (Object.keys(sound.buffers).length < 32) throw new Error('Missing ride audio')
  }
  window.samples = async () => {
    const b = await mix.startRendering()
    const ch = [b.getChannelData(0), b.getChannelData(1)]
    const out = new Float32Array(b.length * 2)
    for (let j = 0; j < b.length; j++) for (let i = 0; i < 2; i++) out[j * 2 + i] = ch[i][j]
    window.soundData = new Uint8Array(out.buffer)
    return out.byteLength
  }
  window.soundPart = (off, len) => {
    const part = window.soundData.subarray(off, off + len)
    let binary = ''
    for (let j = 0; j < part.length; j += 8192) binary += String.fromCharCode(...part.subarray(j, j + 8192))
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
  // Aim at a point in the air instead of the ground at the centre of the view.
  const aim = (p, zoom, yaw, pitch, perspective) => {
    ortho(p.x, p.z, zoom, yaw, pitch, perspective)
    view.cam.position.y += p.y - 1.6
    view.cam.updateMatrixWorld()
  }
  // Join a ride partway through a full run. These visitors are extra, so the
  // paths stay as busy as before, and they walk off at the exit as usual.
  function fill(ride, { elapsed = 3, progress = 0.4 } = {}) {
    const free = s.people.filter((p) => !p.job)
    const aboard = s.people.filter((p) => p.seated && p.target === ride.id).length
    for (let i = aboard; i < seatsPerTrain(ride, goods[ride.type]); i++) {
      const id = s.next++
      const seed = id * 7 + i * 4
      s.people.push({
        ...free[(ride.id * 23 + i) % free.length],
        ...{ id, seed, target: ride.id, seated: true, train: 0, seatIndex: i },
        ...{
          queuing: false,
          route: [],
          u: 0,
          wait: 0,
          balloon: false,
          souvenir: false,
        },
      })
    }
    Object.assign(ride, { running: true, held: false, elapsed, progress })
  }
  // Keep trees and small buildings out from between the camera and a ride.
  function clear(name, yaw, reach = 11) {
    const b = s.objects.find((o) => o.name === name)
    s.objects = s.objects.filter((o) => {
      const x = o.x - b.x,
        z = o.z - b.z
      const along = x * Math.sin(yaw) + z * Math.cos(yaw),
        across = x * Math.cos(yaw) - z * Math.sin(yaw)
      return goods[o.type].thrill || along < 1 || along > reach || Math.abs(across) > 6
    })
  }
  const ride = (name) => net.rides.find((b) => b.name === name)
  // Place the head car a set number of seconds before a drop.
  function before(name, index, seconds) {
    const b = ride(name)
    fill(b)
    runner = view.trains.find((r) => r.b === b && !r.number)
    settle()
    drop = trackDrops(runner)[index]
    const shift = runner.u - b.progress
    let u = drop.crest
    const { speeds } = runner.profile
    for (let t = 0; t < seconds; t += 1 / 60)
      u -= speeds[Math.floor(((u + 1) % 1) * speeds.length)] / 60 / runner.length
    b.progress = (u - shift + 2) % 1
    settle()
  }
  function settle() {
    for (const f of view.anims) f(s.time, 0)
  }
  const track = (u) => runner.curve.getPointAt((u + 1) % 1).applyMatrix4(runner.group.matrixWorld)
  const heading = (u) => {
    const { t } = runner.frames[Math.floor(((u + 1) % 1) * (runner.frames.length - 1))]
    return Math.atan2(t.x, t.z)
  }
  function reset(j) {
    view.home()
    view.hideGhost()
    view.glance = false
    view.lookPitch = view.lookYaw = 0
    view.lighting = 0
    view.trainIndex = 0
    s = newPark(j === flume ? 'pier' : 'pine')
    if (j === building) {
      wheelSite = s.objects.find((b) => b.id === 3)
      s.objects = s.objects.filter((b) => b !== wheelSite)
    }
    if (j === rain) s.time = 76
    if (j === carousel) clear('Carousel', 0.7, 40)
    if (j === swings) clear('Chair Swings', 3.55)
    if (j === hopper) clear('Cloud Hopper', 2.6)
    net = connect(s)
    if (j === follow) {
      // Start on the straight stretch beside the fountain.
      const fountain = ([x, z], i, route) => x === 0 && z === 7 && route[i + 6]?.[1] === 1
      guest = s.people.find((p) => !p.job && p.route.some(fountain))
      if (!guest) throw new Error('No guest is approaching the fountain')
      ;[guest.x, guest.z] = guest.route.splice(0, guest.route.findIndex(fountain) + 1).at(-1)
    }
    cashLabels.clear()
    if (j === building || (j === phone && touchscreen))
      watchCash(s, (event) => cashLabels.add(event, filmTime))
    view.cameraUpdate()
    view.rebuild(s, net)
    view.dirty = true
    if (j !== follow && j !== rain) for (const b of net.rides) fill(b, { elapsed: 3 + b.id, progress: 0.4 })
    if (j === hopper) ride('Cloud Hopper').elapsed = 7.15
    if (j === flume) before('Foam Falls', 0, 0.75)
    if (j === plunge) before('Firebolt', 0, 0.5)
    if (j === firebolt) {
      before('Firebolt', 0, 0.45)
      view.riding = 2
    }
    if (j === phone && !touchscreen) view.lighting = 1
    if (j === finale) {
      view.lighting = 2
      before('Firebolt', 0, 1.4)
    }
    settle()
    if (j === follow) {
      ortho(0.1, 5.5, 1.92, 0.19, 0.62)
      view.camera = view.cam
      view.scene.fog.near = view.orbitDistance + 5
      view.scene.fog.far = view.orbitDistance + 78
    }
  }
  // Fingers on the glass, in the phone's own pixels: [x, y, strength].
  let fingers = []
  const tapped = 46
  // Pinch towards Firebolt, tap Walk, then push the stick forward.
  function handle(k, dt) {
    const { width, height } = document.documentElement.getBoundingClientRect()
    fingers = []
    if (k < tapped + 4) {
      const pinch = smooth((k - 9) / 27)
      ortho(-4.5 * pinch, 1.5 * pinch, 1.05 + 0.95 * pinch, Math.PI / 4, Math.PI / 6)
      const press = smooth((k - 5) / 4) * smooth((40 - k) / 4)
      const spread = 38 + 92 * pinch
      for (const side of [-1, 1])
        if (press) fingers.push([width / 2 + side * spread, height / 2 + 14 - side * spread * 0.45, press])
      const tap = smooth((k - tapped + 4) / 3) * smooth((tapped + 4 - k) / 2)
      if (tap) {
        const button = [...document.querySelectorAll('[data-act=walk]')].find((b) => b.offsetWidth)
        const box = button.getBoundingClientRect()
        fingers.push([box.left + box.width / 2, box.top + box.height / 2, tap])
      }
    } else {
      if (!view.walk) {
        Object.assign(view, { cx: 0, cz: 0 })
        toggleWalk()
        sync()
        sound.play('click')
      }
      const push = smooth((k - tapped - 7) / 5)
      const v = Math.max(0, k - tapped - 9) / 50
      Object.assign(view.walk, { x: 0.85, z: 10.4 - 3 * v, yaw: 0.03 + 0.2 * v, pitch: 0.05 })
      view.walk.bob = 0.009 * push * Math.sin(k * 0.5)
      view.cameraChanged = true
      visitFrame(dt)
      const thumb = walkHUD.stick.firstChild
      thumb.style.transform = 'translateY(' + -25 * push + 'px)'
      const box = thumb.getBoundingClientRect()
      if (push) fingers.push([box.left + box.width / 2, box.top + box.height / 2, push])
      if (k % 6 === 0) walkHUD.refresh(net, view.walk)
    }
    if (k % 6 === 0) updateStats()
  }
  function direct(n, j) {
    const t = n / 30
    filmTime = 500 + 1000 * t
    if (j !== seq) {
      seq = j
      reset(j)
    }
    const k = n - cut[j]
    const v = k / (cut[j + 1] - cut[j])
    sound.clock = k / 30
    // Ease off a little so there is time to see each row let go of the bar.
    const dt = (j === plunge ? 0.8 : 1) / 60
    step(s, net, dt)
    if (j === opening) ortho(0, 0, 0.94 + 0.165 * smooth(v), 0.6 + v * 0.29, 0.57 - 0.07 * v)
    if (j === building) {
      ortho(4.8, -5.6, 1.76 - 0.17 * v, 0.7 - v * 0.33, 0.62 - 0.13 * v)
      if (k === placed) {
        const b = wheelSite
        build(s, net, b.type, b.x, b.z, b.rot, { ports: b.ports, open: true })
        net = connect(s)
        view.rebuild(s, net)
        sound.play(buildSound(b.type), 0.85)
      }
    }
    if (j === carousel) {
      const b = ride('Carousel')
      aim({ x: b.x, y: 1.55, z: b.z }, 6 + 0.5 * v, 0.62 + 0.16 * v, 0.13)
    }
    if (j === swings) {
      const b = ride('Chair Swings')
      aim({ x: b.x, y: 1.9, z: b.z }, 4.7 + 0.4 * v, 3.45 + 0.2 * v, 0.3)
    }
    if (j === hopper) {
      const b = ride('Cloud Hopper')
      const seat = view.rideSeats.rides.get(b.id)[0][0]
      const y = seat.anchor.getWorldPosition(new T.Vector3()).y
      aim({ x: b.x, y: 0.7 + y * 0.9, z: b.z }, 5.2, 2.55 + 0.12 * v, 0.27)
    }
    if (j === follow) {
      if (k === 0) {
        watchGuest(guest)
        sound.play('click')
      }
      if (view.walk) visitFrame(dt)
    }
    if (j === rain)
      walk(0, 15 - 2 * v, 0.04 + 0.15 * v, 0.048 - 0.08 * Math.sin(Math.PI * v), 0.009 * Math.sin(k * 0.25))
    if (j === flume || j === plunge) {
      // Drift from the crest down the drop with the middle of the train.
      const car = runner.train[Math.floor(runner.train.length / 2)].getWorldPosition(new T.Vector3())
      const from = track(drop.crest)
      const angle = heading((drop.crest + drop.end) / 2)
      const p = from.lerp(car, j === flume ? 0.88 : 0.9)
      p.y += 0.35
      if (j === flume) aim(p, 6.4, angle + 0.7 - 0.15 * v, 0.4)
      else aim(p, 8.4, angle + 1.25 - 0.2 * v, 0.22)
    }
    if (j === phone) {
      if (touchscreen) handle(k, dt)
      else ortho(1 - 2 * v, 1, 1.5, 0.9 + 0.12 * v, 0.55)
    }
    if (j === finale) ortho(1, 1, 1.45 - 0.55 * smooth(v), 0.49 + 0.46 * v, 0.47 + 0.09 * v)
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
  function label(txt, amt, centre) {
    hud.save()
    hud.globalAlpha = amt
    hud.font = '23px "Jersey 10"'
    const w = Math.round(hud.measureText(txt).width) + 26
    const x = (centre ? Math.round(320 - w / 2) : 19) - Math.round(6 * (1 - amt)),
      y = centre ? 236 : 307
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
  // Receipts live in the HTML overlay. Composite the game's own amounts,
  // positions, timing and styling into each side of a dissolve.
  function copyScene(dest) {
    dest.drawImage(canvas, 0, 0, comp.width, comp.height)
    if (!cashLabels.items.length) return
    cashLabels.draw(view, filmTime, false)
    dest.save()
    dest.textAlign = 'center'
    dest.textBaseline = 'middle'
    dest.lineJoin = 'round'
    for (const { label } of cashLabels.items) {
      if (label.hidden) continue
      const { e, f } = new DOMMatrix(label.style.transform)
      const style = getComputedStyle(label)
      const y = f + parseFloat(style.lineHeight) / 2
      dest.font = style.fontSize + ' ' + style.fontFamily
      dest.globalAlpha = Number(style.opacity)
      dest.lineWidth = parseFloat(style.webkitTextStrokeWidth)
      dest.strokeStyle = style.webkitTextStrokeColor
      dest.fillStyle = style.color
      dest.shadowColor = '#101716'
      dest.shadowOffsetY = 2
      dest.strokeText(label.textContent, e, y)
      dest.shadowOffsetY = 0
      dest.fillText(label.textContent, e, y)
    }
    dest.restore()
  }
  function paint(n) {
    const k = n - cut[seq],
      left = cut[seq + 1] - n
    hud.clearRect(0, 0, 640, 360)
    if (seq === building && k < placed + 13) {
      const point = (x, z) => {
        const v = new T.Vector3(wheelSite.x + x, 0.1, wheelSite.z + z).project(view.camera)
        return [Math.round((1 + v.x) * 320), Math.round((1 - v.y) * 180)]
      }
      hud.save()
      if (k < placed) {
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
      hud.globalAlpha = smooth((k - 9) / 6) * smooth((placed + 13 - k) / 9)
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
              y + j * 2 + 55 * travel + 3 * smooth(1 - Math.abs(k - placed) / 4),
              2,
              2,
              pixel === '#' ? '#181522' : '#fffde0',
            )
        }),
      )
      hud.restore()
    }
    if (seq === opening) title(274, smooth((k - 10) / 10) * smooth((left - 4) / 10))
    if (seq === finale) {
      title(190, smooth((k - 50) / 12))
      label('Play in your browser', smooth((k - 68) / 10), true)
    }
    const desc = {
      [building]: 'Build your park',
      [carousel]: 'Carousel',
      [swings]: 'Chair Swings',
      [hopper]: 'Cloud Hopper',
      [follow]: 'Follow any guest',
      [rain]: 'Walk in the rain',
      [flume]: 'Foam Falls',
      [plunge]: 'Hands up on the big drop',
      [firebolt]: 'Front row on Firebolt',
      [phone]: 'Play on your phone',
    }[seq]
    if (desc) label(desc, smooth((k - 3) / 7) * smooth((left - 5) / 6))
    if (seq === finale && left < 16) rect(0, 0, 640, 360, 'rgba(9,15,24,' + smooth(1 - left / 16) + ')')
    copyScene(ctx)
  }
  let owed = 0
  function advance(n, j, draw) {
    owed += direct(n, j)
    if (!draw) return
    view.frame(owed, filmTime)
    owed = 0
    if (j === follow && n === cut[j] && view.approach) view.approach.duration = 2350
  }
  // One frame of a shot. The first few go into a dissolve, so hand back the
  // scene and the captions separately for blend() to combine later.
  window.capture = (n, j, draw = true) => {
    advance(n, j, draw)
    sound.update(view, 1)
    if (!draw) return
    paint(n)
    if (j && n - cut[j] < transition) return [comp.toDataURL(), lay.toDataURL()]
    ctx.drawImage(lay, 0, 0, 1280, 720)
    return [comp.toDataURL()]
  }
  // One step of the touchscreen game. The recorder photographs the whole page,
  // buttons included, and hands the picture to mount() in the other copy.
  window.play = async (n, j, draw = true) => {
    document.querySelector('#opening')?.remove()
    advance(n, j, draw)
    sound.update(view, 1)
    if (!draw) return
    cashLabels.draw(view, filmTime, false)
    await new Promise((resolve) => requestAnimationFrame(resolve))
    return fingers
  }
  window.mount = async (n, j, url, fingers, tail) => {
    const glass = await picture(url)
    advance(n, j, true)
    paint(n)
    const k = n - cut[j]
    ctx.filter = 'blur(9px) brightness(0.62)'
    ctx.drawImage(canvas, -24, -14, 1328, 748)
    ctx.filter = 'none'
    const { width, height } = glass
    const x = Math.round((1280 - width) / 2),
      y = 50 + Math.round(46 * (1 - smooth(k / 12)))
    const slab = (color, grow, radius) => {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.roundRect(x - grow, y - grow, width + 2 * grow, height + 2 * grow, radius)
      ctx.fill()
    }
    ctx.save()
    ctx.shadowColor = '#0009'
    ctx.shadowBlur = 34
    ctx.shadowOffsetY = 12
    slab('#0d0c1c', 18, 40)
    ctx.restore()
    slab('#6f6b99', 18, 40)
    slab('#2a2744', 15, 37)
    slab('#0d0c1c', 9, 30)
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(x, y, width, height, 18)
    ctx.clip()
    ctx.drawImage(glass, x, y)
    const ratio = width / window.phoneSize.width
    for (const [u, v, press] of fingers) {
      ctx.globalAlpha = 0.8 * press
      ctx.beginPath()
      ctx.arc(x + u * ratio, y + v * ratio, 27 - 5 * press, 0, Math.PI * 2)
      ctx.fillStyle = '#fffbe07a'
      ctx.fill()
      ctx.lineWidth = 3
      ctx.strokeStyle = '#fffbe0'
      ctx.stroke()
    }
    ctx.restore()
    if (tail) return [comp.toDataURL()]
    if (k < transition) return [comp.toDataURL(), lay.toDataURL()]
    ctx.drawImage(lay, 0, 0, 1280, 720)
    return [comp.toDataURL()]
  }
  // Continue the outgoing simulation through the dissolve so the camera and
  // the rides never freeze.
  window.overrun = (n, j) => {
    advance(n, j, true)
    sound.update(view, 1)
    copyScene(ctx)
    return comp.toDataURL()
  }
  const picture = async (url) => {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  }
  window.blend = async (scene, captions, tail, k) => {
    const [a, b, c] = await Promise.all([scene, captions, tail].map(picture))
    ctx.drawImage(a, 0, 0)
    ctx.globalAlpha = 1 - smooth((k + 0.5) / transition)
    ctx.drawImage(c, 0, 0)
    ctx.globalAlpha = 1
    ctx.drawImage(b, 0, 0, 1280, 720)
    return comp.toDataURL()
  }
}
