import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

// Vite expands import.meta.glob at build time. The rules under test need no
// recordings, so give Node an empty list of files and a page without any.
registerHooks({
  load(url, context, next) {
    const result = next(url, context)
    if (url.endsWith('/src/sound.js'))
      result.source = String(result.source).replaceAll('import.meta.glob', '(() => ({}))')
    return result
  },
})
globalThis.document = { getElementById: () => null }
const { ParkSound } = await import('../src/sound.js')
delete globalThis.document

// Stand in for the browser's audio graph and record each voice that starts.
function player() {
  const sound = new ParkSound()
  const voices = []
  sound.ctx = {}
  sound.clock = 0
  sound.buffers = { plunge: 'plunge', cheer: 'cheer' }
  sound.voice = (buffer, level, rate) => {
    const voice = { buffer, level, rate, src: {}, gain: { setTargetAtTime: (_, at) => (voice.fade = at) } }
    voices.push(voice)
    return voice
  }
  return { sound, voices }
}
const scream = (sound, gain, hold) => sound.play('plunge', gain, 1, 0, 0, true, hold)

test('trains dropping together overlap up to three screams, each further back', () => {
  const { sound, voices } = player()
  for (let i = 0; i < 5; i++) scream(sound, 1, 2)
  assert.deepEqual(
    voices.map((v) => [v.buffer, +v.level.toFixed(2)]),
    [['plunge', 1], ['plunge', 0.8], ['plunge', 0.6]],
  )
  sound.clock = 2.1
  scream(sound, 1, 2)
  assert.equal(voices.length, 4)
  assert.equal(voices[3].level, 1)
})

test('a coaster scream lasts as long as its drop', () => {
  const { sound, voices } = player()
  scream(sound, 1, 0.9)
  scream(sound, 1, 2.6)
  assert.deepEqual(voices.map((v) => v.fade), [0.9, 2.6])
})

test('flat rides still share one rider reaction at a time', () => {
  const { sound, voices } = player()
  scream(sound, 1)
  sound.clock = 1
  scream(sound, 1)
  assert.equal(voices.length, 1)
  sound.clock = 4
  scream(sound, 1)
  assert.deepEqual(voices.map((v) => v.buffer), ['plunge', 'cheer'])
})
