import { pace } from './operations.js'

// Use the animation clock from rides.js and fairground.js. It already includes
// the operator's pace. Only the playback pitch needs a separate correction.
export function flatAudio(b, previous, gain, pan, emit, play) {
  if (gain <= 0) return
  const t = b.elapsed ?? 0
  const moving = previous < t && t - previous < 1
  const speed = pace(b)
  let motor,
    pitch,
    wind = 0,
    sweep = 0
  switch (b.type) {
    case 'wheel':
      // A gentle pulse as each of the sixteen cabins passes the drive.
      motor = 0.31 + 0.041 * Math.cos(t * 0.143 * 16)
      pitch = 0.67
      break
    case 'carousel':
      motor = 0.19 + 0.022 * Math.cos(t * 0.625 * 12)
      pitch = 0.88
      break
    case 'tea':
      motor = 0.24 + 0.038 * Math.cos(t * 0.92 * 6)
      pitch = 1.21
      break
    case 'swing':
      motor = 0.29
      pitch = 1.04
      wind = 0.15 + 0.043 * Math.cos(t * 0.69 * 16)
      sweep = Math.sin(t * 0.69)
      break
    case 'planes':
      motor = 0.35 + 0.04 * Math.cos(t * 0.761 * 8)
      pitch = 1.43 + 0.075 * Math.cos(t * 1.62)
      wind = 0.105
      sweep = Math.sin(t * 0.761)
      break
    case 'lookout': {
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
      motor = (ship ? 0.13 : 0.24) + 0.15 * velocity
      pitch = (ship ? 0.72 : 0.95) + 0.22 * velocity
      wind = (ship ? 0.22 : 0.32) * velocity ** 2
      // The timber hull loads the hinge at either end of the swing.
      if (
        ship &&
        moving &&
        Math.floor(angle / Math.PI + 0.5) > Math.floor((previous * frequency) / Math.PI + 0.5)
      )
        play('creak', 0.24 * gain, 1 + 0.08 * sweep, pan)
      break
    }
    case 'drop': {
      const phase = t % 11
      // Six seconds of powered ascent, two seconds of silence, then free fall.
      const brake = t - phase + 8.95
      if (moving && previous < brake && t >= brake) play('hiss', 0.46 * gain, 1, pan)
      if (phase < 6) emit('motor', 0.44 * gain, pan, speed * (0.88 + phase * 0.034))
      else if (phase >= 8 && phase < 8.95) {
        const fall = (phase - 8) / 0.95
        emit('rush', 0.32 * gain * fall, pan, 0.86 + 0.5 * fall)
      }
      return
    }
    default:
      return
  }
  emit('motor', gain * motor, pan, pitch * speed)
  if (wind) emit('rush', gain * wind, pan + 0.13 * sweep * (1 - Math.abs(pan)), 0.82 + wind * speed)
}
