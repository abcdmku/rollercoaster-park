import { build } from 'vite'
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { gameName } from '../src/identity.js'

const root = 'checks/demo'
const frames = root + '/frames'
const output = root + '/gameplay.mp4'
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'inherit' })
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
        if (
          !src.includes('requestAnimationFrame(frame)') ||
          !src.includes('new View(canvas, s, { net })')
        )
          throw Error('Game entry point changed. Check the recording hooks.')
        return (
          src
            .replace('new View(canvas, s, { net })', 'new View(canvas, s, { net, supersample: true })')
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
const browser = await chromium.launch({
  channel: 'chromium',
  args: ['--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 1400))
  })
  await page.goto(pathToFileURL(screen).href)
  await page.waitForFunction(() => typeof window.prime === 'function')
  await page.evaluate(async () => {
    await document.fonts.load('40px "Jersey 10"')
    await document.fonts.ready
    await window.prime()
  })
  for (let f = 0; f < 2160; f++) {
    const image = await page.evaluate((n) => window.capture(n), f / 2)
    if (errors.length) throw Error(errors.join('\n'))
    writeFileSync(
      frames + '/img' + String(f).padStart(4, '0') + '.png',
      Buffer.from(image.split(',')[1], 'base64'),
    )
    if (f % 120 === 0) console.log(f, 'of 2160')
  }
  const size = await page.evaluate(() => window.samples())
  const pcm = []
  for (let off = 0; off < size; off += 262144)
    pcm.push(Buffer.from(await page.evaluate((o) => window.soundPart(o, 262144), off), 'base64'))
  writeFileSync(root + '/mix.pcm', Buffer.concat(pcm))
} finally {
  await browser.close()
}

const mix =
  '[0:a]volume=2dB,afade=t=out:st=32.7:d=2.6[bed];[1:a]volume=1dB[music];[bed][music]amix=inputs=2:duration=first:normalize=0,volume=3dB,alimiter=limit=0.86:level=0:latency=1,afade=t=out:st=35.55:d=0.44[out]'
ffmpeg(
  '-f',
  's16le',
  '-ar',
  '48000',
  '-ac',
  '2',
  '-i',
  root + '/mix.pcm',
  '-i',
  'scripts/demo-theme.flac',
  '-filter_complex',
  mix,
  '-map',
  '[out]',
  root + '/final.wav',
)
ffmpeg(
  '-framerate',
  '60',
  '-i',
  frames + '/img%04d.png',
  '-i',
  root + '/final.wav',
  '-map',
  '0:v',
  '-map',
  '1:a',
  '-vf',
  'scale=out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p',
  '-c:v',
  'libx264',
  '-threads',
  '8',
  '-profile:v',
  'high',
  '-preset',
  'medium',
  '-crf',
  '16',
  // Keep high-frequency pixel art at a consistent quality across frames.
  '-bf',
  '0',
  '-x264-params',
  'aq-mode=3:qcomp=0.8:ipratio=1.1',
  '-maxrate',
  '46M',
  '-bufsize',
  '92M',
  '-colorspace',
  'bt709',
  '-color_trc',
  'bt709',
  '-color_primaries',
  'bt709',
  '-c:a',
  'aac',
  '-b:a',
  '192k',
  '-movflags',
  '+faststart',
  '-metadata',
  'title=' + gameName,
  '-metadata',
  'description=Gameplay recorded in ' + gameName,
  output,
)
ffmpeg('-xerror', '-i', output, '-f', 'null', '-')
copyFileSync(frames + '/img0120.png', 'media/Rollercoaster-Park.png')
copyFileSync(output, 'Rollercoaster-Park-Demo.mp4')
