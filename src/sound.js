import { gameId, readSetting } from './identity.js'
import { rainfall } from './rain.js'
import { mechanicalLoops, musicChoices, RideMix } from './rideAudio.js'
import { goods } from './park.js'

// Hosted parks stream individual files. The offline build includes the same
// recordings in a data block, outside the JavaScript that runs on startup.
const files = import.meta.glob('./audio/*.mp3', { eager: true, query: '?no-inline', import: 'default' })
const embedded = document.getElementById('park-audio')
const clips = embedded
  ? JSON.parse(embedded.textContent)
  : Object.fromEntries(
      Object.entries(files).map(([path, url]) => [path.split('/').pop().split('.')[0], url]),
    )
const loops = ['birds', 'crowd', 'rain', 'fountain', ...mechanicalLoops]
const songs = musicChoices.slice(1).map(([id]) => id)
const clip = (n) => Math.max(-1, Math.min(1, n))
const storage = gameId + '-sound'
const musicStorage = gameId + '-ride-music'
const rideStorage = gameId + '-ride-effects'
const rideGain = 1.78
const musicGain = 1.7
const cooldown = {
  riders: 3.25,
  flyby: 1.45,
  swoop: 0.78,
  flume: 1.5,
  whistle: 4,
  brakes: 1.1,
  hiss: 0.8,
  creak: 1.2,
  release: 0.55,
}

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

export class ParkSound {
  constructor() {
    this.enabled = true
    this.musicEnabled = true
    this.rideVolume = 100
    this.mix = new RideMix((id, gain, rate, pan, sweep, hold) =>
      this.play(id, gain, rate, pan, sweep, true, hold),
    )
    this.requested = new Set()
    this.buffers = {}
    this.beds = {}
    this.last = {}
    this.levels = {}
    this.rideVoices = new Set()
    this.screams = 0
    this.yells = []
    this.duckUntil = -1
    this.lastMix = -1
    this.distance = 0
    this.clock = null
  }
  listen() {
    try {
      this.enabled = readSetting(storage) !== 'off'
      this.musicEnabled = readSetting(musicStorage) !== 'off'
      const volume = readSetting(rideStorage)
      if (volume !== null && Number.isFinite(+volume))
        this.rideVolume = Math.max(0, Math.min(150, +volume))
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
  toggleMusic() {
    this.musicEnabled = !this.musicEnabled
    try {
      localStorage.setItem(musicStorage, this.musicEnabled ? 'on' : 'off')
    } catch {}
    if (!this.musicEnabled && this.ctx) this.music('off', 0, 0)
  }
  adjustRideVolume(step) {
    this.rideVolume = Math.max(0, Math.min(150, this.rideVolume + step * 10))
    if (this.rideBus)
      this.rideBus.gain.setTargetAtTime((rideGain * this.rideVolume) / 100, this.now, 0.025)
    try {
      localStorage.setItem(rideStorage, String(this.rideVolume))
    } catch {}
  }
  get now() {
    return this.clock ?? this.ctx.currentTime
  }
  volume() {
    if (this.master)
      this.master.gain.setTargetAtTime(this.enabled && !document.hidden ? 0.8 : 0, this.now, 0.022)
  }
  async decodeOne(ctx, id) {
    try {
      const bytes = await (await fetch(clips[id])).arrayBuffer()
      return [id, await ctx.decodeAudioData(bytes)]
    } catch {
      // One unsupported clip shouldn't disable the rest of the park.
      return [id, null]
    }
  }
  decode(ctx) {
    // The deterministic video renderer needs all samples before frame zero.
    return Object.keys(clips)
      .filter((id) => this.clock !== null || !songs.includes(id))
      .map((id) => this.decodeOne(ctx, id))
  }
  async load(ctx, samples = this.decode(ctx)) {
    this.ctx = ctx
    const master = (this.master = ctx.createGain())
    this.rideBus = ctx.createGain()
    this.rideBus.gain.value = (rideGain * this.rideVolume) / 100
    this.rideBus.connect(master)
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -10
    limiter.ratio.value = 6
    master.gain.value = this.enabled && (!document.hidden || this.clock !== null) ? 0.8 : 0
    // The compressor can let short, simultaneous wheel impacts through.
    // Leave ordinary levels linear and round off peaks below full scale.
    const ceiling = ctx.createWaveShaper()
    ceiling.curve = Float32Array.from({ length: 4097 }, (_, i) => {
      const x = i / 2048 - 1
      const excess = Math.abs(x) - 0.64
      return excess <= 0 ? x : Math.sign(x) * (0.64 + 0.32 * Math.tanh(excess / 0.32))
    })
    master.connect(limiter).connect(ceiling).connect(ctx.destination)
    await Promise.all(
      samples.map(async (sample) => {
        const [id, buf] = await sample
        if (!buf) return
        this.buffers[id] = buf
        if (!loops.includes(id)) return
        const voice = this.voice(
          buf,
          0,
          1,
          0,
          true,
          mechanicalLoops.includes(id) ? this.rideBus : master,
        )
        this.beds[id] = voice
      }),
    )
  }
  voice(buffer, level, rate, pan, loop = false, output = this.master) {
    const c = this.ctx
    const start = this.now
    const src = c.createBufferSource(),
      gain = c.createGain(),
      stereo = c.createStereoPanner()
    src.buffer = buffer
    src.loop = loop
    src.playbackRate.value = rate
    // A decoded sample can begin away from zero. Ease in one-shots so
    // starting playback doesn't add an extra click to the recorded attack.
    gain.gain.value = 0
    if (level) gain.gain.setValueAtTime(0, start).linearRampToValueAtTime(level, start + 0.006)
    stereo.pan.value = clip(pan)
    src.connect(gain).connect(stereo).connect(output)
    src.start(start)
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
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(level, t + 0.004)
    env.gain.exponentialRampToValueAtTime(0.0001, t + decay)
    src.connect(env).connect(this.master)
    src.start(t)
    src.stop(t + decay)
  }
  play(id, gain = 0.48, rate = 1, pan = 0, sweep = 0, ride = false, hold = 0) {
    if (!this.ctx || !this.enabled) return
    const t = this.now
    const key = id === 'cheer' || id === 'plunge' ? 'riders' : id
    const accent = key === 'riders' || id === 'flyby' || id === 'swoop'
    // Coaster screams say how long their drop lasts and may overlap. Allow
    // three of similar loudness at once, each a little further back.
    if (hold) {
      this.yells = this.yells.filter((y) => y.until > t)
      const over = this.yells.filter((y) => y.gain > gain * 0.6).length
      if (over > 2) return
      this.yells.push({ gain, until: t + hold / rate })
      gain *= 1 - over * 0.2
    }
    // A distant ride shouldn't mask a close pass or a drop in our own car.
    if (
      !hold &&
      t - (this.last[key] ?? -20) < (cooldown[key] ?? 0.055) &&
      !(accent && gain > this.levels[key] * 1.65)
    )
      return
    // Two hills in quick succession should sound like different groups.
    if (!hold && id === 'plunge' && t - this.last.plunge < 5 && this.buffers.cheer) id = 'cheer'
    if (id === 'plunge') this.last.plunge = t
    this.last[key] = t
    this.levels[key] = gain
    if (id === 'click') return this.tick(1050, 0.047, 0.085, 'triangle')
    if (id === 'error') return this.tick(160, 0.19, 0.075, 'square')
    if (id === 'notice') return this.tick(1550, 0.32, 0.084)
    if (id === 'turnstile') return this.tick(430, 0.102, 0.09, 'square')
    if (id === 'foot' || id === 'splash') this.tick(124 * rate, 0.109, 0.065)
    if (!this.buffers[id]) return
    const voice = this.voice(
      this.buffers[id],
      gain,
      rate,
      pan - sweep,
      false,
      ride ? this.rideBus : this.master,
    )
    if (!ride) return
    this.rideVoices.add(voice)
    voice.src.onended = () => this.rideVoices.delete(voice)
    if (!accent) return
    // The group trails off into a single, very recognizable yell. Keep that
    // tail occasional and let shorter reactions give way to the wheel noise.
    if (id === 'plunge' || hold) {
      const fade = hold || [1.22, 1.67, 0.88, 2.15][this.screams++ % 4]
      voice.gain.setTargetAtTime(0, t + fade / rate, 0.23 / rate)
    }
    if (gain > 0.38) this.duckUntil = Math.max(this.duckUntil, t + (key === 'riders' ? 1.85 : 0.74))
    if (sweep)
      voice.pan
        .setValueAtTime(clip(pan - sweep), t)
        .linearRampToValueAtTime(clip(pan + sweep), t + (id === 'flyby' ? 1.35 : 0.72) / rate)
    if (id === 'flyby') {
      voice.src.playbackRate
        .setValueAtTime(rate * 1.07, t + 0.42 / rate)
        .linearRampToValueAtTime(rate * 0.87, t + 0.97 / rate)
    }
  }
  bed(name, level, pan = 0, rate = 1) {
    const b = this.beds[name]
    if (!b) return
    const t = this.now
    b.gain.setTargetAtTime(level, t, 0.12)
    b.pan.setTargetAtTime(clip(pan), t, 0.085)
    b.src.playbackRate.setTargetAtTime(rate, t, 0.135)
  }
  music(id, level, pan) {
    // Decode a tune only when in earshot. Wait for it to be ready before
    // starting a source, and retire the old source after a short crossfade.
    if (id !== 'off' && level > 0.004 && !this.buffers[id] && !this.requested.has(id)) {
      this.requested.add(id)
      this.decodeOne(this.ctx, id).then(([, buf]) => {
        if (buf) this.buffers[id] = buf
      })
    }
    const next = level > 0.004 && this.buffers[id] ? id : 'off'
    const t = this.now
    if (next !== this.song) {
      if (this.speaker) {
        this.speaker.gain.setTargetAtTime(0, t, 0.105)
        this.speaker.src.stop(t + 0.72)
      }
      this.song = next
      this.speaker = next === 'off' ? null : this.voice(this.buffers[next], 0, 1, pan, true)
    }
    if (this.speaker) {
      this.speaker.gain.setTargetAtTime(level, t, 0.145)
      this.speaker.pan.setTargetAtTime(clip(pan), t, 0.09)
    }
  }
  update(view, speed) {
    if (!this.ctx || !this.enabled || this.now - this.lastMix < 0.045) return
    this.lastMix = this.now
    const { s, walk, riding, camera } = view
    const ground = !!(walk || riding)
    const y = ground ? camera.position.y : 2
    const outside = y < -0.05 || (!ground && view.cut) ? 0.08 : 1
    const rain = rainfall(s) * outside
    const running = speed ? 1 : 0
    const far = ground ? 1 : 0.49
    const people = Math.min(1, s.guests / 100)
    this.bed('rain', rain * 0.65 * running)
    this.bed('birds', outside * (1 - rain) * far * (view.lighting === 2 ? 0.025 : 0.16) * running)
    this.bed('crowd', people * (riding ? 0.17 : ground ? 0.41 : 0.24) * outside * running)
    const mix = this.mix
    mix.update(view, running, this.musicEnabled)
    if (!running && this.rideVoices.size) {
      for (const voice of this.rideVoices) {
        voice.gain.cancelScheduledValues(this.now)
        voice.gain.setTargetAtTime(0, this.now, 0.018)
        voice.src.stop(this.now + 0.1)
      }
      this.rideVoices.clear()
      this.duckUntil = -1
    }
    const duck = this.rideVolume > 0 && this.now < this.duckUntil
    const fountain = mix.channels.fountain
    this.bed('fountain', fountain.level, fountain.pan, fountain.rate)
    for (const id of mechanicalLoops) {
      const channel = mix.channels[id]
      this.bed(id, channel.level, channel.pan, channel.rate)
    }
    this.music(mix.track, mix.level * musicGain * (duck ? 0.56 : 1), mix.pan)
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
