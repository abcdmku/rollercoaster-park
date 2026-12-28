import { Vector3 } from 'three'
import { pitch } from './blocks.js'
import { familyOf } from './families.js'
import { flatAudio } from './flatAudio.js'
import { pace, patrons } from './operations.js'
import { active, goods, height } from './park.js'
import { trackDrops } from './thrill.js'

export const musicChoices = [
  ['off', 'Off'],
  ['carousel', 'Carousel waltz'],
  ['ship', 'Sailor’s reel'],
  ['tea', 'Teacup swing'],
]

export function rideMusic(b) {
  return b.music ?? (b.type === 'carousel' || b.type === 'ship' || b.type === 'tea' ? b.type : 'off')
}

export const mechanicalLoops = [
  'motor',
  'gears',
  'rotor',
  'winch',
  'coaster',
  'chain',
  'rush',
  'timber',
  'steam',
  'channel',
]
const layers = ['fountain', ...mechanicalLoops]
const position = new Vector3()
// Full volume close by, then an even fade. Squaring this made everything but
// the nearest ride inaudible on ordinary speakers.
const distanceGain = (d, near, range) => clamp((range - d) / (range - near))
const clamp = (x) => Math.max(0, Math.min(1, x))

// The art for the two fixed layouts has lift teeth on the first 45 and 22
// segments. Constructed rides carry the actual piece type on every sample.
function railSection(r, i) {
  if ((r.b.type === 'rocket' && i < 45) || (r.b.type === 'junior' && i < 22)) return 'chain'
  return r.frames[i].id
}

// The furthest back row with someone in it, or -1 for an empty train. Seated
// guests and multiplayer visitors are looked up only as a reaction is due.
function rearRow(s, { b, number }) {
  let row = -1
  for (const p of patrons(s))
    if (p.seated && p.target === b.id && (p.train || 0) === number)
      row = Math.max(row, Math.floor((p.seatIndex || 0) / 2))
  return row
}

// State belongs to the listener. A camera cut, a new train or unpausing
// should not replay a whistle, a set of brakes or a long-past splash.
export function trainAudio(r, train, last, gain, pan, emit, play, s) {
  const family = familyOf(r.b)
  const moving = !!train.running && !train.held
  const i = Math.floor(r.u * (r.frames.length - 1))
  const section = railSection(r, i)
  const slope = r.frames[i].t.y
  const speeds = r.profile.speeds
  const listed = speeds[Math.min(speeds.length - 1, Math.floor((train.progress || 0) * speeds.length))]
  const speed = (train.velocity ?? listed) * pace(r.b)
  const fast = clamp((speed - 1.5) / 5.5)
  const lift = section === 'chain'
  const brake = section === 'block' || section === 'brake'
  const dropping = slope < -0.35
  const loop = section === 'loop'
  const departing = last.moving === false && moving
  const stopping = last.moving && !moving
  if (gain > 0.065) {
    if (departing && family !== 'railway') play('release', gain * 0.68, last.held ? 1.15 : 0.92, pan)
    if (family === 'railway' && departing && !last.held) play('whistle', gain * 0.46, 1, pan)
    if (family !== 'flume' && (stopping || (moving && brake && last.moving && !last.brake))) {
      play('brakes', gain * 0.76, family === 'railway' ? 0.82 : 1, pan)
      play('hiss', gain * (stopping ? 0.32 : 0.18), 0.97, pan)
    }
    if (moving && last.moving && family !== 'railway') {
      const launch = section === 'boost' && !last.boost
      const dive = dropping && !last.dropping && !loop
      if (launch) play('hiss', 0.53 * gain, 1.4, pan)
      if (launch || dive || (loop && !last.loop))
        play('swoop', gain * (0.83 + fast * 0.25), 0.86 + fast * 0.31, pan)
      if (launch && !r.b.testing && rearRow(s, r) >= 0) play('cheer', gain * 0.87, 1, pan)
      if (family === 'flume' && last.dropping && !dropping) {
        play('flume', gain * 0.8, 1, pan)
        play('hiss', gain * 0.41, 0.75, pan)
      }
    }
  }
  last.moving = moving
  last.held = train.held
  last.brake = brake
  last.dropping = dropping
  last.loop = loop
  last.boost = section === 'boost'
  if (!moving) return
  if (lift) emit('chain', gain * 0.66, pan, 0.87 + 0.22 * pace(r.b))
  if (family === 'railway') {
    emit('steam', gain * 0.57, pan, 0.59 + speed * 0.19)
    emit('timber', gain * 0.22, pan, 0.68 * pace(r.b))
    return
  }
  const wind = lift || brake ? 0 : clamp(fast * 0.76 - slope * 0.46)
  if (wind) emit('rush', gain * 0.63 * wind, pan, 0.7 + wind * 0.64)
  if (family === 'flume') {
    emit('channel', gain * (lift ? 0.16 : 0.58 + wind * 0.28), pan, 0.81 + wind * 0.48)
    return
  }
  const wheels = gain * (lift ? 0.22 : 0.33 + 0.41 * fast)
  const rate = lift ? 0.64 : 0.62 + fast * 0.72 - slope * 0.12
  emit(family === 'timber' ? 'timber' : 'coaster', wheels, pan, rate)
  return speed
}

// Project the head car's travel towards the listener, independent of camera
// motion. Arm on approach, then latch until it recedes or starts a new run.
function passBy(last, p, speed, x, y, z, right, gain, pan, ground, play) {
  const dx = p.x - last.x,
    dy = p.y - last.y,
    dz = p.z - last.z
  const step = Math.hypot(dx, dy, dz)
  if (!(step > 0.001 && step < 4)) return
  const along = ((x - p.x) * dx + (y - p.y) * dy + (z - p.z) * dz) / step
  const lead = speed * 0.6
  if (along < -step || along > lead + 1) last.passing = false
  if (last.passing || along > lead || along < -step) return
  const miss = Math.sqrt(Math.max(0, (x - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2 - along ** 2))
  const proximity = distanceGain(miss, 1.5, ground ? 8 : 13)
  if (proximity < 0.1) return
  last.passing = true
  const across = (dx * right[0] + dz * right[2]) / step
  const center = pan + (across * along) / (ground ? 5 : 18)
  play(
    'flyby',
    gain * proximity * 1.19,
    0.86 + 0.28 * clamp(speed / 9),
    center,
    across * proximity * 0.83,
  )
}

// Whether a train moving forward from one track position to another passed `at`.
const passed = (from, to, at) => {
  const ahead = (at - from + 1) % 1
  return ahead > 0 && ahead <= (to - from + 1) % 1
}

// One voice per mechanical layer, regardless of the number of attractions.
// Only one melody leads the mix. Keep that ride until a closer one takes over.
export class RideMix {
  constructor(play) {
    this.play = play
    this.history = new WeakMap()
    this.channels = Object.fromEntries(layers.map((id) => [id, { level: 0, pan: 0, rate: 1 }]))
    this.emit = (name, level, pan, rate = 1) => {
      const c = this.channels[name]
      if (level <= c.level) return
      c.level = level
      c.pan = pan
      c.rate = rate
    }
    this.tick = 0
    this.reactions = 0
  }

  // One scream per drop, as the head car tips over the crest and its riders'
  // hands go up. On a tall drop the back of the train joins in on its own way
  // over. Only a crossing counts, so arriving partway down stays quiet.
  scream(r, s, last, level, pan) {
    const from = last.u
    last.u = r.u
    if (from === undefined || r.b.testing) return
    const step = ((r.u - from + 1) % 1) * r.length
    if (!(step > 0 && step < 5)) return
    if (last.back && passed(from, r.u, last.back.at)) {
      const { rate, seconds } = last.back
      last.back = undefined
      this.play('cheer', level * 0.8, rate, pan, 0, seconds)
    }
    for (const { crest, height, seconds } of trackDrops(r)) {
      if (!passed(from, r.u, crest)) continue
      const row = rearRow(s, r)
      if (row < 0) return
      // Seven pitches share no factor with the drops on a typical circuit, so
      // each hill sounds different on the next lap.
      const rate = 0.92 + ((this.reactions++ * 3) % 7) * 0.035
      const hold = Math.max(0.9, seconds / pace(r.b))
      this.play('plunge', level * (0.95 + 0.3 * clamp((height - 1.5) / 3)), rate, pan, 0, hold)
      if (height >= 3 && row >= 2)
        last.back = { at: (crest + (row * pitch(r.b)) / r.length) % 1, rate: 2.06 - rate, seconds: hold }
    }
  }

  update(view, running, music) {
    for (const id of layers) this.channels[id].level = 0
    this.track = 'off'
    this.level = 0
    this.tick++
    if (!running) return
    const { s, walk, riding, camera } = view
    const ground = !!(walk || riding)
    const x = ground ? camera.position.x : view.cx
    const z = ground ? camera.position.z : view.cz
    const y = ground ? camera.position.y : 2
    const right = camera.matrixWorld.elements
    const pan = (px, pz) => ((px - x) * right[0] + (pz - z) * right[2]) / (ground ? 5 : 18)
    const near = ground ? 2 : 8
    const range = ground ? 18 : 30
    const musicRange = ground ? 22 : 34
    const outside = ground ? y >= -0.05 : !view.cut
    const far = ground ? 1 : 0.8
    const nearby = (outside ? 1 : 0.14) * (riding ? 0.22 : far)
    let best = 0,
      selected
    for (const b of s.objects) {
      const fountain = b.type === 'fountain'
      if (!fountain && (!goods[b.type].thrill || !(active(b) || b.testing))) continue
      const aboard = b.id === riding
      const d = aboard ? 0 : Math.hypot(b.x - x, b.z - z, height(s, b.x, b.z) + 1 - y)
      if (d >= range) continue
      const gain = aboard ? 1 : distanceGain(d, near, range) * nearby
      const balance = aboard ? 0 : pan(b.x, b.z)
      if (fountain) {
        this.emit('fountain', gain * (ground ? 0.33 : 0.19), balance)
        continue
      }
      const track = music ? rideMusic(b) : 'off'
      if (track !== 'off') {
        const level = aboard ? 0.8 : nearby * distanceGain(d, near, musicRange)
        // Neighbours can both be at full volume, so rank them by distance.
        const score = (aboard ? 2 : nearby * clamp(1 - d / musicRange)) * (b === this.source ? 1.18 : 1)
        if (score > best) {
          best = score
          this.level = level
          this.track = track
          this.pan = balance
          selected = b
        }
      }
      if (!b.running || b.type === 'rocket' || b.type === 'junior' || b.type === 'custom') continue
      const last = this.history.get(b) || {}
      const angle = ((b.rot || 0) * Math.PI) / 2
      const across = aboard ? 0 : Math.cos(angle) * right[0] - Math.sin(angle) * right[2]
      flatAudio(
        b,
        last.tick === this.tick - 1 ? last.elapsed : undefined,
        gain,
        balance,
        this.emit,
        this.play,
        across,
      )
      last.elapsed = b.elapsed || 0
      last.tick = this.tick
      this.history.set(b, last)
    }
    this.source = selected
    for (const r of view.trains) {
      if (!active(r.b) && !r.b.testing) continue
      const state = r.number ? r.b.extraTrains[r.number - 1] : r.b
      const aboard = r.b.id === riding && r.number === (view.trainIndex || 0)
      const p = r.train[0].getWorldPosition(position)
      const sameSide = outside === (p.y >= -0.05)
      const d = aboard ? 0 : Math.hypot(x - p.x, y - p.y, z - p.z)
      const clear = aboard ? 1 : (sameSide ? 1 : 0.14) * (riding ? 0.24 : 1)
      const gain = aboard ? 1 : distanceGain(d, near, range) * clear * far
      // Screams carry across the park, well beyond the sound of the wheels.
      const voices = distanceGain(d, near, range * 1.5) * clear
      if (!voices) continue
      let last = this.history.get(r)
      if (last?.tick !== this.tick - 1) {
        last = {}
        this.history.set(r, last)
      }
      const balance = aboard ? 0 : pan(p.x, p.z)
      const speed = trainAudio(r, state, last, gain, balance, this.emit, this.play, s)
      this.scream(r, s, last, voices, balance)
      if (speed > 3.3 && !aboard && !last.aboard && gain > 0.2 && last.x !== undefined)
        passBy(last, p, speed, x, y, z, right, gain, balance, ground, this.play)
      else last.passing = false
      last.x = p.x
      last.y = p.y
      last.z = p.z
      last.aboard = aboard
      last.tick = this.tick
    }
  }
}
