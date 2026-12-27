// Run node scripts/catalogue.mjs after changing the models or the catalogue order.
import { writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { build } from 'vite'

const [{ output }] = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    lib: { entry: 'scripts/renderCatalogue.js', name: 'catalogue', formats: ['iife'] },
  },
})
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.addScriptTag({ content: output.find((chunk) => chunk.type === 'chunk').code })
  const url = await page.evaluate(() => catalogue.renderCatalogue())
  await writeFile(
    new URL('../src/catalogue.png', import.meta.url),
    Buffer.from(url.split(',')[1], 'base64'),
  )
} finally {
  await browser.close()
}
