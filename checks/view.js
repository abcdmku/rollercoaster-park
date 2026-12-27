import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch({
  args: ['--enable-unsafe-swiftshader', '--allow-file-access-from-files'],
})
const page = await browser.newPage({
  viewport: { width: +process.argv[2] || 1440, height: +process.argv[3] || 900 },
})
page.on('console', (msg) => {
  if (msg.type() === 'error') console.log(msg.text().slice(0, 500))
})
page.on('pageerror', (err) => console.log(err))
await page.goto(pathToFileURL(process.cwd() + '/dist/Rollercoaster-Park.html').href)
await page.waitForTimeout(800)
await page.screenshot({ path: 'checks/view.png' })
console.log(
  await page.evaluate(() => ({
    html: document.body.innerText,
    canvas: document.querySelector('canvas').width,
  })),
)
await browser.close()
