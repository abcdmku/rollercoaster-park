import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
let b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  let p = await b.newPage({ viewport: { width: 690, height: 488 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(process.argv[2] || pathToFileURL(process.cwd() + '/dist/Rollercoaster-Park.html').href)
  await p.locator('[data-act=menu]').first().waitFor()
  for (let [i, name] of [
    'Sky Wheel',
    'Carousel',
    'Cloud Hopper',
    'Chair Swings',
    'Teacups',
    'Pirate Ship',
    'Firebolt',
  ].entries()) {
    await p.evaluate(async (name) => {
      const click = (a) => document.querySelector('[data-act="' + a + '"]').click()
      click('menu')
      click('attractions')
      Array.from(document.querySelectorAll('[data-act^="find:"]'))
        .find((el) => el.innerText.includes(name))
        .click()
      click('ride')
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      click('speed:0')
    }, name)
    await p.screenshot({ path: 'checks/ride' + i + '.png' })
    await p.keyboard.press('Escape')
  }
  if (errors.length) throw Error(errors.join(', ').slice(0, 300))
  console.log('All seven original ride views OK')
} finally {
  await b.close()
}
