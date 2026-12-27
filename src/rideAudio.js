import { Vector3 } from 'three'
import { familyOf } from './families.js'
import { flatAudio } from './flatAudio.js'
import { pace } from './operations.js'
import { active, goods, height } from './park.js'

export const musicChoices = [
  ['off', 'Off'],
  ['carousel', 'Carousel waltz'],
  ['ship', 'Sailor’s reel'],
  ['tea', 'Teacup swing'],
]

export function rideMusic(b) {
  return b.music ?? (b.type === 'carousel' || b.type === 'ship' || b.type === 'tea' ? b.type : 'off')
}

export const mechanicalLoops = ['motor', 'fountain', 'coaster', 'chain', 'rush', 'timber', 'steam']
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

// State belongs to the listener. A camera cut, a new train or unpausing
// should not replay a whistle, a set of brakes or a long-past splash.
export function trainAudio(r, train, last, gain, pan, emit, play) {
  const family = familyOf(r.b)
  const moving = !!train.running && !train.held
  const i = Math.floor(r.u * (r.frames.length - 1))
  const section = railSection(r, i)
  const slope = r.frames[i].t.y
  const speeds = r.profile.speeds
  const speed = speeds[Math.min(speeds.length - 1, Math.floor((train.progress || 0) * speeds.length))] * pace(r.b)
  const fast = clamp((speed - 1.5) / 5.5)
  const lift = section === 'chain'
  const brake = section === 'block' || section === 'brake'
  const dropping = slope < -0.35
  const departing = last.moving === false && moving
  const stopping = last.moving && !moving
  if (gain > 0.065) {
    if (family === 'railway' && departing && !last.held)
      play('whistle', gain * 0.46, 1, pan)
    if (family !== 'flume' && (stopping || (moving && brake && last.moving && !last.brake))) {
      play('brakes', gain * 0.76, family === 'railway' ? 0.82 : 1, pan)
      play('hiss', gain * (stopping ? 0.32 : 0.18), 0.97, pan)
    }
    if (moving && last.moving && family !== 'railway') {
      if (section === 'boost' && !last.boost) play('hiss', 0.42 * gain, 1.4, pan)
      if (dropping && !last.dropping && gain > 0.24) play('cheer', gain * 0.53, 1, pan)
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
  last.boost = section === 'boost'
  if (!moving) return
  if (lift) emit('chain', gain * 0.66, pan, 0.87 + 0.22 * pace(r.b))
  if (family === 'railway') {
    emit('steam', gain * 0.57, pan, 0.59 + speed * 0.19)
    emit('timber', gain * 0.22, pan, 0.68 * pace(r.b))
    return
  }
  const wind = lift || brake ? 0 : clamp(fast * 0.76 - slope * 0.46)
  if (wind) emit('rush', gain * 0.51 * wind, pan, 0.7 + wind * 0.64)
  if (family === 'flume') {
    emit('fountain', gain * (lift ? 0.16 : 0.58 + wind * 0.28), pan, 0.81 + wind * 0.48)
    return
  }
  const wheels = gain * (lift ? 0.22 : 0.33 + 0.41 * fast)
  const rate = lift ? 0.64 : 0.62 + fast * 0.72 - slope * 0.12
  emit(family === 'timber' ? 'timber' : 'coaster', wheels, pan, rate)
}

// One voice per mechanical layer, regardless of the number of attractions.
// Only one melody leads the mix. Keep that ride until a closer one takes over.
export class RideMix {
  constructor(play) {
    this.play = play
    this.history = new WeakMap()
    this.channels = Object.fromEntries(mechanicalLoops.map((id) => [id, { level: 0, pan: 0, rate: 1 }]))
    this.emit = (name, level, pan, rate = 1) => {
      const c = this.channels[name]
      if (level <= c.level) return
      c.level = level
      c.pan = pan
      c.rate = rate
    }
    this.tick = 0
  }

  update(view, running, music) {
    for (const id of mechanicalLoops) this.channels[id].level = 0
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
    const pan = (px, pz) => ((px - x) * right[0] + (pz - z) * right[8]) / (ground ? 5 : 18)
    const near = ground ? 2 : 8
    const range = ground ? 18 : 30
    const musicRange = ground ? 22 : 34
    const outside = ground ? y >= -0.05 : !view.cut
    const far = ground ? 1 : 0.8
    const nearby = (outside ? 1 : 0.14) * (riding ? 0.22 : far)
    let best = 0, selected
    for (const b of s.objects) {
      const fountain = b.type === 'fountain'
      if (!fountain && (!goods[b.type].thrill || !(active(b) || b.testing))) continue
      const aboard = b.id === riding
      const d = aboard ? 0 : Math.hypot(b.x - x, b.z - z, height(s, b.x, b.z) + 1 - y)
      if (d >= range) continue
      const gain = aboard ? 1 : distanceGain(d, near, range) * nearby
      const balance = aboard ? 0 : pan(b.x, b.z)
      if (fountain) {
        this.emit('fountain', gain * 0.58, balance)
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
      flatAudio(b, last.tick === this.tick - 1 ? last.elapsed : undefined, gain, balance, this.emit, this.play)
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
      const gain = aboard ? 1 : distanceGain(Math.hypot(x-p.x,y-p.y,z-p.z), near, range) *
        (sameSide ? 1 : 0.14) * (riding ? 0.24 : far)
      if (!gain) continue
      let last = this.history.get(r)
      if (last?.tick !== this.tick - 1) {
        last = {}
        this.history.set(r, last)
      }
      trainAudio(r, state, last, gain, aboard ? 0 : pan(p.x, p.z), this.emit, this.play)
      last.tick = this.tick
    }
  }
}
