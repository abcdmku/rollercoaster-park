// How rides get up to speed and come to rest. Everything here is a function of
// a ride's saved clock, so pausing, loading and multiplayer always agree.
const clamp = (x) => Math.max(0, Math.min(1, x))
const smooth = (x) => x * x * (3 - 2 * x)

// These rides return to where they started, so their clock restarts on each
// run. The others keep turning from wherever they last stopped.
const returning = new Set(['ship', 'orbit', 'drop', 'lookout'])
export const returns = (b) => returning.has(b.type)

export const runLength = (b, time) => time * (b.laps || 1)
// Seconds into the current run at normal pace. A test counts laps by distance.
export const runClock = (b, time) =>
  ((b.testing ? Math.floor((b.travel || 0) + 1e-9) : b.turn || 0) + (b.progress || 0)) * time

// Power from 0 at rest to 1 at full speed, `ramp` seconds from either end.
export const power = (t, total, ramp = 3) => smooth(clamp(t / ramp)) * smooth(clamp((total - t) / ramp))

// The share of a run's turning done by time t, matching the ramps in power().
export function turned(t, total, ramp = 3) {
  const eased = (x) => ramp * (x ** 3 - x ** 4 / 2)
  const done =
    t < ramp
      ? eased(clamp(t / ramp))
      : t > total - ramp
        ? total - ramp - eased(clamp((total - t) / ramp))
        : t - ramp / 2
  return done / (total - ramp)
}

// A pendulum is pushed a little higher on each swing, then left to settle.
export const swingRamp = 4
export const swing = (t, total, rate) => power(t, total, swingRamp) * Math.sin(t * rate)

// One trip up the tower: an eased climb, a pause at the top, free fall, then
// magnetic brakes that bring the seats down to the platform without a bump.
export const tower = { cycle: 13, top: 7, release: 9, brake: 9.75, rest: 10.45 }
const gather = 1.1
const climbSpeed = 1 / (tower.top - gather)
const gravity = 2.2
const caught = 1 - (gravity / 2) * (tower.brake - tower.release) ** 2
export function towerHeight(clock) {
  const t = clock % tower.cycle
  if (t < tower.top) {
    if (t < gather) return (climbSpeed * t * t) / (2 * gather)
    if (t > tower.top - gather) return 1 - (climbSpeed * (tower.top - t) ** 2) / (2 * gather)
    return climbSpeed * (t - gather / 2)
  }
  if (t < tower.release) return 1
  if (t < tower.brake) return 1 - (gravity / 2) * (t - tower.release) ** 2
  if (t >= tower.rest) return 0
  // Leave the fall at the speed it reached and arrive at a standstill.
  const span = tower.rest - tower.brake
  const x = (t - tower.brake) / span
  const speed = -gravity * (tower.brake - tower.release) * span
  return caught * (1 - x) ** 2 * (1 + 2 * x) + speed * x * (1 - x) ** 2
}

// Trains leave a platform or a red signal gently and brake to a stop at one.
export const departure = 4.5
export const braking = 5
export const creep = 0.12
// Firm brakes that let go over the last few inches, so nobody is thrown forward.
export const approachSpeed = (distance, limit = creep) =>
  Math.min(
    Math.sqrt(limit * limit + 2 * braking * Math.max(0, distance)),
    limit + 4 * Math.max(0, distance),
  )

// Seconds lost to one start and one stop, against passing at full speed.
export function stopCost(leaving, arriving) {
  let seconds = leaving / (2 * departure)
  const step = 0.002
  for (let d = step / 2, v; (v = approachSpeed(d)) < arriving; d += step)
    seconds += step / v - step / arriving
  return seconds
}

// Ease a speed for each stretch of track into one a train can follow. Momentum
// carries it onto a lift or out of a launch, and brakes bite before the block.
export function easeSpeeds(speeds, ids, step, limit) {
  const n = speeds.length
  if (n < 3) return speeds
  const v = [...speeds]
  const slow = (id) => id === 'station' || id === 'brake' || id === 'block'
  const at = (i) => ((i % n) + n) % n
  for (let i = 0; i < 2 * n; i++)
    if (!slow(ids[at(i)]))
      v[at(i)] = Math.max(v[at(i)], Math.sqrt(Math.max(0, v[at(i - 1)] ** 2 - 2 * limit * step)))
  for (let i = 2 * n; i > 0; i--)
    v[at(i)] = Math.min(v[at(i)], Math.sqrt(v[at(i + 1)] ** 2 + 2 * limit * step))
  for (let i = 0; i < 2 * n; i++) {
    const push = ids[at(i)] === 'boost' ? 2 * limit : limit
    v[at(i)] = Math.min(v[at(i)], Math.sqrt(v[at(i - 1)] ** 2 + 2 * push * step))
  }
  return v
}
