import { pace } from './operations.js'
import { goods } from './park.js'
import { power, returns, runClock, runLength, swingRamp, tower } from './rideMotion.js'

// Use the animation clock from rides.js and fairground.js. It already includes
// the operator's pace. Only the playback pitch needs a separate correction.
export function flatAudio(b, previous, gain, pan, emit, play, across = 1) {
  if (gain <= 0) return
  const speed = pace(b)
  // The drive winds up and down with the ride. Its clock is all we need for a
  // ride that returns to rest, and the others carry their place in the run.
  const { time } = goods[b.type]
  const t = b.elapsed ?? (returns(b) ? runClock(b, time) : 0)
  const moving = previous < t && t - previous < 1
  const total = runLength(b, time)
  const effort = returns(b)
    ? power(t, total, swingRamp)
    : b.progress === undefined
      ? 1
      : power(runClock(b, time), total)
  const revs = 0.72 + 0.28 * effort
  // Check for crossing a cue, even if a frame skipped past it at 4x speed.
  const crosses = (period, at) =>
    moving && Math.floor((t - at) / period) > Math.floor((previous - at) / period)
  const riders = !b.testing && gain > 0.2
  let drive = 'motor',
    motor,
    pitch,
    wind = 0,
    sweep = 0
  switch (b.type) {
    case 'wheel':
      drive = 'gears'
      // A gentle pulse as each of the sixteen cabins passes the drive.
      motor = 0.31 + 0.041 * Math.cos(t * 0.143 * 16)
      pitch = 0.67
      break
    case 'carousel':
      drive = 'gears'
      motor = 0.29 + 0.045 * Math.cos(t * 0.625 * 12)
      pitch = 0.88
      break
    case 'tea':
      motor = 0.32 + 0.062 * Math.cos(t * 0.92 * 6)
      pitch = 1.21
      if (crosses(Math.PI / 0.92, 1.4)) play('swoop', 0.36 * gain, 1.46, pan, 0.21 * across)
      break
    case 'swing':
      drive = 'rotor'
      motor = 0.31
      pitch = 1.04
      wind = 0.15 + 0.043 * Math.cos(t * 0.69 * 16)
      sweep = Math.sin(t * 0.69)
      if (crosses(Math.PI / 0.69, 2)) play('swoop', 0.53 * gain, 1.13, pan, 0.42 * across)
      break
    case 'planes':
      drive = 'rotor'
      motor = 0.35 + 0.04 * Math.cos(t * 0.761 * 8)
      pitch = 1.43 + 0.075 * Math.cos(t * 1.62)
      wind = 0.105
      sweep = Math.sin(t * 0.761)
      if (crosses(Math.PI / 0.761, 1.7)) play('swoop', 0.48 * gain, 1.33, pan, 0.38 * across)
      break
    case 'lookout': {
      drive = 'winch'
      const lift = Math.sin((t * Math.PI) / 11)
      motor = 0.15 + 0.21 * Math.abs(lift)
      pitch = 0.79 + 0.12 * lift
      break
    }
    case 'orbit':
    case 'ship': {
      const ship = b.type === 'ship'
      const frequency = ship ? 1.27 : Math.PI / 2
      const angle = t * frequency
      const velocity = Math.abs(Math.cos(angle))
      sweep = Math.sin(angle)
      motor = (ship ? 0.14 : 0.22) + 0.26 * velocity * effort
      pitch = (ship ? 0.72 : 0.95) + 0.22 * velocity
      wind = (ship ? 0.22 : 0.32) * velocity ** 2 * effort
      const half = Math.PI / frequency
      if (ship && effort > 0.3 && crosses(half, half / 2)) play('creak', 0.52 * gain, 1 + 0.08 * sweep, pan)
      // Riders tip over the crest. The rush peaks as the hull passes the pivot.
      if (riders && effort > 0.6 && crosses(half * 2, half / 2 + 0.18)) {
        const turn = Math.floor(t / (half * 2))
        const scream = ship ? turn % 3 === 1 : turn % 3 !== 1
        play(scream ? 'plunge' : 'cheer', gain * (ship ? 0.76 : 1), 0.96 + (turn % 4) * 0.04, pan)
      }
      if (effort > 0.3 && crosses(half, half - 0.32)) {
        const direction = Math.sign(Math.cos(angle))
        play(
          'swoop',
          gain * (ship ? 0.85 : 1.02) * effort,
          (ship ? 0.91 : 1.09) * speed,
          pan,
          direction * across * 0.55,
        )
      }
      break
    }
    case 'drop': {
      const { cycle, top, release, brake } = tower
      const phase = t % cycle
      // A powered ascent, two seconds of silence, then free fall.
      if (crosses(cycle, release - 0.1)) play('release', 0.83 * gain, 0.86, pan)
      if (riders && crosses(cycle, release))
        play('plunge', 1.13 * gain, 0.95 + (Math.floor(t / cycle) % 3) * 0.055, pan)
      if (crosses(cycle, release + 0.4)) play('swoop', 1.1 * gain, speed, pan)
      if (crosses(cycle, brake)) {
        play('brakes', 0.78 * gain, 1.22, pan)
        play('hiss', 0.46 * gain, 1, pan)
      }
      if (phase < top) emit('winch', 0.44 * gain, pan, speed * (0.88 + phase * 0.034))
      else if (phase >= release && phase < brake) {
        const fall = (phase - release) / (brake - release)
        emit('rush', 0.68 * gain * fall, pan, 0.86 + 0.5 * fall)
      }
      return
    }
    default:
      return
  }
  emit(drive, gain * motor * revs, pan, pitch * speed * revs)
  if (wind)
    emit(
      'rush',
      gain * wind,
      pan + 0.13 * across * sweep * Math.max(0, 1 - Math.abs(pan)),
      0.82 + wind * speed,
    )
}
