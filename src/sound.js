import { Vector3 } from 'three'
import { gameId, readSetting } from './identity.js'
import { rainfall } from './rain.js'
import { familyOf } from './families.js'
import { goods } from './park.js'

// Inline the effects so opening the standalone game over file:// works.
const files = import.meta.glob('./audio/*.mp3', { eager: true, query: '?inline', import: 'default' })
const loops = ['birds', 'crowd', 'rain', 'fountain', 'coaster', 'motor']
const trainPosition = new Vector3()
const clip = (n) => Math.max(-1, Math.min(1, n))
const distanceGain = (d, range) => Math.max(0, 1 - d / range) ** 2
const storage = gameId + '-sound'

export function buildSound(type) {
  if (type === 'remove') return 'remove'
  if (type === 'water' || type === 'sailboat') return 'splash'
  if (
    ['terrain', 'paths'].includes(goods[type]?.group) ||
    ['pine', 'pink', 'oak', 'flowers', 'hedge'].includes(type)
  )
    return 'earth'
  return goods[type]?.thrill ? 'rail' : 'hammer'
}

// One bus per sound family keeps even the busiest parks bounded. The closest
// operating source determines the level and direction of each mechanical loop.
export class ParkSound {
  constructor() {
    this.enabled = true
    this.buffers = {}
    this.beds = {}
    this.last = {}
    this.lastMix = -1
    this.distance = 0
    this.clock = null
  }
  listen() {
    try {
      this.enabled = readSetting(storage) !== 'off'
    } catch {}
    // Opening the system's output device can block the first pointer or key
    // event for hundreds of milliseconds. Prepare it behind the opening
    // screen. Decode into memory without connecting the output or starting
    // any voices until the player interacts.
    let ready, samples
    if (this.enabled && window.AudioContext) {
      try {
        ready = new AudioContext()
        if (ready.state === 'running') ready.suspend().catch(() => {})
        samples = this.decode(ready)
      } catch {
        // Some browsers require the constructor itself to run on a gesture.
      }
    }
    const unlock = () => {
      if (!this.enabled || !window.AudioContext) return
      if (!this.ctx) {
        try {
          this.load(ready ?? new AudioContext(), samples).catch(() => {})
          ready = samples = null
        } catch {
          return
        }
      }
      if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {})
    }
    window.addEventListener('pointerdown', unlock, { capture: true })
    window.addEventListener('keydown', unlock, { capture: true })
    document.addEventListener('visibilitychange', () => this.volume())
    this.unlock = unlock
  }
  toggle() {
    this.enabled = !this.enabled
    try {
      localStorage.setItem(storage, this.enabled ? 'on' : 'off')
    } catch {}
    if (this.enabled) this.unlock()
    this.volume()
    if (this.enabled) this.play('click')
  }
  get now() {
    return this.clock ?? this.ctx.currentTime
  }
  volume() {
    if (this.master)
      this.master.gain.setTargetAtTime(this.enabled && !document.hidden ? 0.8 : 0, this.now, 0.022)
  }
  decode(ctx) {
    return Object.entries(files).map(async ([path, url]) => {
      const id = path.split('/').pop().split('.')[0]
      try {
        const bytes = await (await fetch(url)).arrayBuffer()
        return [id, await ctx.decodeAudioData(bytes)]
      } catch {
        // One unsupported clip shouldn't disable the rest of the park.
        return [id, null]
      }
    })
  }
  async load(ctx, samples = this.decode(ctx)) {
    this.ctx = ctx
    const master = (this.master = ctx.createGain())
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -10
    limiter.ratio.value = 6
    master.gain.value = 0.8
    master.connect(limiter).connect(ctx.destination)
    await Promise.all(
      samples.map(async (sample) => {
        const [id, buf] = await sample
        if (!buf) return
        this.buffers[id] = buf
        if (!loops.includes(id)) return
        const voice = this.voice(buf, 0, 1, 0, true)
        this.beds[id] = voice
      }),
    )
  }
  voice(buffer, level, rate, pan, loop = false) {
    const c = this.ctx
    const src = c.createBufferSource(),
      gain = c.createGain(),
      stereo = c.createStereoPanner()
    src.buffer = buffer
    src.loop = loop
    src.playbackRate.value = rate
    gain.gain.value = level
    stereo.pan.value = clip(pan)
    src.connect(gain).connect(stereo).connect(this.master)
    src.start(this.now)
    return { src, gain: gain.gain, pan: stereo.pan }
  }
  // Short percussive interface sounds start immediately, even while the
  // environmental recordings are decoding on the first interaction.
  tick(freq, decay, level, type = 'sine') {
    const t = this.now
    const src = this.ctx.createOscillator(),
      env = this.ctx.createGain()
    src.type = type
    src.frequency.setValueAtTime(freq, t)
    src.frequency.exponentialRampToValueAtTime(freq * 0.65, t + decay)
    env.gain.setValueAtTime(level, t)
    env.gain.exponentialRampToValueAtTime(0.0001, t + decay)
    src.connect(env).connect(this.master)
    src.start(t)
    src.stop(t + decay)
  }
  play(id, gain = 0.48, rate = 1, pan = 0) {
    if (!this.ctx || !this.enabled || this.now - (this.last[id] ?? -20) < (id === 'cheer' ? 8 : 0.055))
      return
    this.last[id] = this.now
    if (id === 'click') return this.tick(1050, 0.047, 0.085, 'triangle')
    if (id === 'error') return this.tick(160, 0.19, 0.075, 'square')
    if (id === 'notice') return this.tick(1550, 0.32, 0.084)
    if (id === 'turnstile') return this.tick(430, 0.102, 0.09, 'square')
    if (id === 'foot' || id === 'splash') this.tick(124 * rate, 0.109, 0.065)
    if (this.buffers[id]) this.voice(this.buffers[id], gain, rate, pan)
  }
  bed(name, level, pan = 0, rate = 1) {
    const b = this.beds[name]
    if (!b) return
    const t = this.now
    b.gain.setTargetAtTime(level, t, 0.12)
    b.pan.setTargetAtTime(clip(pan), t, 0.085)
    b.src.playbackRate.setTargetAtTime(rate, t, 0.135)
  }
  update(view, speed) {
    if (!this.ctx || !this.enabled || this.now - this.lastMix < 0.045) return
    this.lastMix = this.now
    const { s, walk, riding, camera } = view
    const ground = !!(walk || riding)
    const x = ground ? camera.position.x : view.cx,
      z = ground ? camera.position.z : view.cz
    const y = ground ? camera.position.y : 2
    const outside = y < -0.05 || (!ground && view.cut) ? 0.08 : 1
    const rain = rainfall(s) * outside
    const running = speed ? 1 : 0
    const right = camera.matrixWorld.elements
    const pan = (px, pz) => ((px - x) * right[0] + (pz - z) * right[8]) / (ground ? 5 : 18)
    const range = ground ? 12 : 27
    let fountain = 0,
      motor = 0,
      coaster = 0,
      fp = 0,
      mp = 0,
      cp = 0,
      pitch = 1
    for (const b of s.objects) {
      if (b.type === 'fountain') {
        const gain = distanceGain(Math.hypot(b.x - x, b.z - z, y), range)
        if (gain > fountain) {
          fountain = gain
          fp = pan(b.x, b.z)
        }
      } else if (goods[b.type].thrill && b.running && !['rocket', 'junior', 'custom'].includes(b.type)) {
        const gain = b.id === riding ? 1 : distanceGain(Math.hypot(b.x - x, b.z - z, y), range)
        if (gain > motor) {
          motor = gain
          mp = b.id === riding ? 0 : pan(b.x, b.z)
        }
      }
    }
    for (const r of view.trains) {
      const state = r.number ? r.b.extraTrains[r.number - 1] : r.b
      const aboard = r.b.id === riding && r.number === (view.trainIndex || 0)
      r.train[0].getWorldPosition(trainPosition)
      const p = trainPosition
      const gain = aboard ? 1 : distanceGain(Math.hypot(x - p.x, z - p.z, y - p.y), range)
      if (!gain) continue
      const family = familyOf(r.b)
      const slope = r.frames[Math.floor(r.u * (r.frames.length - 1))].t.y
      if (!state.running || state.held) continue
      const balance = aboard ? 0 : pan(p.x, p.z)
      if (family === 'flume') {
        if (gain > fountain) {
          fountain = gain
          fp = balance
        }
      } else if (gain > coaster) {
        coaster = gain
        cp = balance
        pitch = family === 'railway' ? 0.72 : 1.04 - slope * 0.47
      }
      if (running && slope < -0.39 && gain > 0.26 && family !== 'railway')
        this.play('cheer', gain * 0.65, 1, balance)
    }
    if (this.rolling && coaster === 0 && riding && running) this.play('brakes', 0.55)
    this.rolling = coaster === 1
    const far = ground ? 1 : 0.49
    const people = Math.min(1, s.guests / 100)
    this.bed('rain', rain * 0.65 * running)
    this.bed('birds', outside * (1 - rain) * far * (view.lighting === 2 ? 0.025 : 0.16) * running)
    this.bed('crowd', people * (riding ? 0.17 : ground ? 0.41 : 0.24) * outside * running)
    this.bed('motor', motor * 0.5 * far * running, mp)
    this.bed('fountain', fountain * 0.58 * far * running, fp)
    this.bed('coaster', coaster * 0.76 * far * running, cp, pitch)
    if (walk && !riding && !view.approach) {
      if (this.foot) {
        const step = Math.hypot(walk.x - this.foot.x, walk.z - this.foot.z)
        if (step < 1) this.distance += step
        if (this.distance > 0.84) {
          this.distance %= 0.84
          this.left = !this.left
          this.play(
            rain > 0.3 ? 'splash' : 'foot',
            rain > 0.3 ? 0.3 : 0.47,
            this.left ? 0.94 : 1.06,
            this.left ? -0.16 : 0.16,
          )
        }
      }
      this.foot = { x: walk.x, z: walk.z }
    } else this.foot = null
    if (!this.ride && riding) this.play('board')
    this.ride = riding
  }
}
