// Records the gameplay demo. Each shot runs in its own browser, several at once.
//
//   node scripts/record.mjs                     the finished video and cover
//   node scripts/record.mjs 3 9                 new takes of some shots, keeping the rest
//   node scripts/record.mjs --preview [3 9]     a contact sheet of some or all shots
//   node scripts/record.mjs --mix               the last take with a new sound mix
import { build } from 'vite'
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs'
import { writeFile, readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { gameName } from '../src/identity.js'

const preview = process.argv.includes('--preview')
const remix = process.argv.includes('--mix')
const wanted = process.argv
  .slice(2)
  .filter((a) => /^\d+$/.test(a))
  .map(Number)
const lanes = Number(process.env.LANES || 5)
const root = 'checks/demo'
const frames = root + (preview ? '/stills' : '/frames')
const output = root + '/gameplay.mp4'
const quiet = ['-nostdin', '-v', 'error', '-y']
const ffmpeg = (...args) =>
  execFileSync('ffmpeg', [...quiet, ...args], {
    stdio: ['ignore', 'inherit', 'inherit'],
  })
if (!remix && (preview || !wanted.length)) rmSync(frames, { recursive: true, force: true })
mkdirSync(frames, { recursive: true })
const result = await build({
  logLevel: 'error',
  build: { write: false },
  plugins: [
    {
      name: 'record-gameplay',
      enforce: 'pre',
      transform(src, id) {
        if (!id.endsWith('/src/main.js')) return
        // Drive the live renderer and simulation from the same 60 Hz clock
        // even when recording takes longer than real time.
        if (!src.includes('requestAnimationFrame(frame)') || !src.includes('new View(canvas, s, { net })'))
          throw Error('Game entry point changed. Check the recording hooks.')
        return (
          src
            .replace(
              'new View(canvas, s, { net })',
              'new View(canvas, s, { net, supersample: !matchMedia("(pointer: coarse)").matches })',
            )
            .replaceAll('requestAnimationFrame(frame)', 'void 0') +
          '\n' +
          readFileSync('scripts/director.js', 'utf8')
        )
      },
    },
  ],
})
const screen = resolve(root, 'screen.html')
writeFileSync(screen, result.output.find((o) => o.fileName === 'Rollercoaster-Park.html').source)

async function open(phone) {
  const browser = await chromium.launch({
    channel: 'chromium',
    args: ['--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
  })
  // At 1.5x, each pixel of the phone's map covers exactly 2 x 2 in the video.
  const page = await browser.newPage(
    phone
      ? { viewport: phone, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }
      : { viewport: { width: 1280, height: 720 } },
  )
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 1400))
  })
  // The same guests turn up in the same places on every take.
  await page.addInitScript(() => {
    let seed = 20261227
    Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  })
  await page.goto(pathToFileURL(screen).href)
  await page.waitForFunction(() => typeof window.prime === 'function')
  await page.evaluate(async () => {
    await document.fonts.load('40px "Jersey 10"')
    await document.fonts.ready
  })
  return { browser, page, errors }
}
const png = (url) => Buffer.from(url.split(',')[1], 'base64')
const data = async (file) => 'data:image/png;base64,' + (await readFile(file)).toString('base64')
const frame = (f) => frames + '/img' + String(f).padStart(4, '0') + '.png'
const reel = (j) => frames + '/take' + j + '.pcm'
const side = (kind, f) => frames + '/' + kind + String(f).padStart(4, '0') + '.png'

// Film one shot from a fresh park, then run on for the length of a dissolve.
async function film(j) {
  const { browser, page, errors } = await open()
  let hand
  try {
    const { cut, dissolve, size, phone } = await page.evaluate(() => ({
      cut: window.cuts,
      dissolve: window.dissolve,
      size: window.phoneSize,
      phone: window.phoneShot,
    }))
    if (j === phone) hand = await open(size)
    // The game being played makes the sound.
    const game = hand?.page || page
    if (!preview) await game.evaluate((j) => window.prime(j), j)
    async function shoot(n, draw, tail) {
      if (!hand)
        return tail
          ? [await page.evaluate(([n, j]) => window.overrun(n, j), [n, j])]
          : page.evaluate(([n, j, draw]) => window.capture(n, j, draw), [n, j, draw])
      const fingers = await hand.page.evaluate(([n, j, draw]) => window.play(n, j, draw), [n, j, draw])
      if (hand.errors.length) throw Error('Phone: ' + hand.errors.join('\n'))
      if (!draw) return
      const glass = 'data:image/png;base64,' + (await hand.page.screenshot()).toString('base64')
      return page.evaluate((args) => window.mount(...args), [n, j, glass, fingers, tail])
    }
    const from = cut[j] * 2,
      to = cut[j + 1] * 2
    // A preview still plays every step of the simulation, but only draws a few.
    const stills = [0.12, 0.38, 0.64, 0.88].map((v) => Math.round(from + (to - from) * v))
    const writes = []
    for (let f = from; f < to; f++) {
      const draw = !preview || f === from || f % 4 === 0 || stills.includes(f)
      const images = await shoot(f / 2, draw)
      if (errors.length) throw Error('Shot ' + j + ': ' + errors.join('\n'))
      if (preview) {
        const i = stills.indexOf(f)
        if (i >= 0)
          writes.push(
            writeFile(frames + '/s' + String(j * 4 + i).padStart(3, '0') + '.png', png(images[0])),
          )
        continue
      }
      if (images.length === 1) writes.push(writeFile(frame(f), png(images[0])))
      else
        writes.push(writeFile(side('scene', f), png(images[0])), writeFile(side('text', f), png(images[1])))
    }
    if (preview) return await Promise.all(writes)
    if (j < cut.length - 2)
      for (let f = to; f < to + dissolve; f++)
        writes.push(writeFile(side('tail', f), png((await shoot(f / 2, true, true))[0])))
    const bytes = await game.evaluate(() => window.samples())
    const pcm = []
    for (let off = 0; off < bytes; off += 262144)
      pcm.push(Buffer.from(await game.evaluate((o) => window.soundPart(o, 262144), off), 'base64'))
    await Promise.all(writes)
    const track = Buffer.concat(pcm)
    writeFileSync(reel(j), track)
    return { from, pcm: track }
  } finally {
    await Promise.all([browser.close(), hand?.browser.close()])
  }
}

const started = Date.now()
const probe = await open()
const { cut, dissolve, levels } = await probe.page.evaluate(() => ({
  cut: window.cuts,
  dissolve: window.dissolve,
  levels: window.levels,
}))
const shots = remix ? [] : [...cut.keys()].slice(0, -1).filter((j) => !wanted.length || wanted.includes(j))
// Longest first, so no lane is left finishing a long shot alone.
const queue = shots.toSorted((a, b) => cut[b + 1] - cut[b] - cut[a + 1] + cut[a])
const takes = []
await Promise.all(
  Array.from({ length: Math.min(lanes, queue.length) }, async () => {
    while (queue.length) {
      const j = queue.shift()
      takes[j] = await film(j)
      console.log('shot', j, 'at', Math.round((Date.now() - started) / 1000) + 's')
    }
  }),
)

if (preview) {
  await probe.browser.close()
  shots.forEach((j, row) => {
    for (let i = 0; i < 4; i++)
      copyFileSync(
        frames + '/s' + String(j * 4 + i).padStart(3, '0') + '.png',
        frames + '/t' + String(row * 4 + i).padStart(3, '0') + '.png',
      )
  })
  for (let page = 0; page * 6 < shots.length; page++) {
    const rows = Math.min(6, shots.length - page * 6)
    ffmpeg(
      ...['-start_number', String(page * 24), '-i', frames + '/t%03d.png', '-frames:v', '1', '-q:v', '3'],
      ...[
        '-vf',
        'scale=480:-1,tile=4x' + rows + ':nb_frames=' + rows * 4,
        root + '/preview' + page + '.jpg',
      ],
    )
  }
  process.exit(0)
}

// Join the shots now that both sides of every dissolve exist. A new take
// changes the dissolve on either side of it.
const all = [...cut.keys()].slice(0, -1)
for (const j of all) takes[j] ??= { from: cut[j] * 2, pcm: readFileSync(reel(j)) }
for (const j of remix ? [] : all.slice(1))
  for (let f = cut[j] * 2; f < cut[j] * 2 + dissolve; f++) {
    const layers = await Promise.all(['scene', 'text', 'tail'].map((kind) => data(side(kind, f))))
    const image = await probe.page.evaluate(
      ([layers, k]) => window.blend(...layers, k),
      [layers, f / 2 - cut[j]],
    )
    writeFileSync(frame(f), png(image))
  }
if (probe.errors.length) throw Error(probe.errors.join('\n'))
await probe.browser.close()

const rate = 48000
const total = cut.at(-1) * 2
const fade = (dissolve / 60) * rate
const track = new Float32Array((total / 60) * rate * 2)
takes.forEach(({ from, pcm }, j) => {
  const x = new Float32Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength))
  // Keep this a whole number. A typed array ignores writes to a fractional
  // index, and 8.7 seconds times 48,000 isn't quite an integer.
  const start = Math.round((from * rate) / 60),
    length = x.length / 2
  for (let i = 0; i < length && start + i < track.length / 2; i++) {
    const rise = j ? Math.min(1, i / fade) : 1
    const fall = j < takes.length - 1 ? Math.min(1, (length - i) / fade) : 1
    const gain = Math.sin((Math.min(rise, fall) * Math.PI) / 2)
    for (let c = 0; c < 2; c++) track[(start + i) * 2 + c] += x[i * 2 + c] * gain
  }
})
// Birds and the crowd never stop, so half a second of true silence is a fault.
for (let i = 0; i < track.length; i += rate)
  if (!track.subarray(i, i + rate).some((v) => Math.abs(v) > 1e-4))
    throw Error('The soundtrack is silent at ' + i / rate / 2 + ' seconds')
if (!remix)
  ffmpeg(
    ...['-framerate', '60', '-i', frames + '/img%04d.png'],
    ...['-vf', 'scale=out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p'],
    ...['-c:v', 'libx264', '-threads', '12', '-profile:v', 'high', '-preset', 'medium', '-crf', '16'],
    // Keep high-frequency pixel art at a consistent quality across frames.
    ...[
      '-bf',
      '0',
      '-x264-params',
      'aq-mode=3:qcomp=0.8:ipratio=1.1',
      '-maxrate',
      '46M',
      '-bufsize',
      '92M',
    ],
    ...['-colorspace', 'bt709', '-color_trc', 'bt709', '-color_primaries', 'bt709', root + '/picture.mp4'],
  )

// Set the ride volume of each shot, moving between two over the dissolve.
const rides = track
for (let i = 0, j = 0; i < rides.length / 2; i++) {
  if (j < levels.length - 1 && i >= (cut[j + 1] / 30) * rate) j++
  const v = j ? Math.min(1, (i - (cut[j] / 30) * rate) / fade) : 1
  const gain = 10 ** ((levels[j] * v + (levels[j - 1] ?? 0) * (1 - v)) / 20)
  rides[i * 2] *= gain
  rides[i * 2 + 1] *= gain
}
writeFileSync(root + '/mix.pcm', Buffer.from(rides.buffer))

// The theme gives way to the rides, so screams and splashes come through.
const mix =
  '[0:a]afade=t=out:st=33.2:d=2.4,asplit[bed][key];[1:a]volume=5dB[theme];' +
  '[theme][key]sidechaincompress=threshold=0.14:ratio=3:attack=25:release=420[music];' +
  '[bed][music]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.86:level=0:latency=1,afade=t=out:st=35.55:d=0.44[out]'
ffmpeg(
  ...['-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', root + '/mix.pcm', '-i', 'scripts/demo-theme.flac'],
  ...['-filter_complex', mix, '-map', '[out]', root + '/final.wav'],
)
ffmpeg(
  ...['-i', root + '/picture.mp4', '-i', root + '/final.wav', '-map', '0:v', '-map', '1:a', '-c:v', 'copy'],
  ...['-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-metadata', 'title=' + gameName],
  ...['-metadata', 'description=Gameplay recorded in ' + gameName, output],
)
ffmpeg('-xerror', '-i', output, '-f', 'null', '-')
if (!remix) copyFileSync(frames + '/img0120.png', 'media/Rollercoaster-Park.png')
copyFileSync(output, 'Rollercoaster-Park-Demo.mp4')
console.log('Finished', total, 'frames in', Math.round((Date.now() - started) / 1000) + 's')
