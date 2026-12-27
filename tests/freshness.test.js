import test from 'node:test'
import assert from 'node:assert/strict'
import { keepFresh, newerBuild } from '../src/freshness.js'

const html = (id) => '<script type="module" src="./assets/index-' + id + '.js"></script>'
const serving = (id) => async () => ({ ok: true, text: async () => html(id) })
const site = 'https://example.test/park/?release=1.0.14#room'

test('a cached page notices a newer build and ignores the same one, files and outages', async () => {
  const running = './assets/index-old_1.js'
  assert.equal(await newerBuild(running, site, serving('new-2')), 'assets/index-new-2.js')
  assert.equal(await newerBuild(running, site, serving('old_1')), null)
  assert.equal(await newerBuild(running, 'file:///park.html', serving('new-2')), null)
  assert.equal(await newerBuild(undefined, site, serving('new-2')), null)
  assert.equal(await newerBuild(running, site, async () => ({ ok: false })), null)
  assert.equal(
    await newerBuild(running, site, async () => {
      throw Error('offline')
    }),
    null,
  )
})

function visit({ storage = new Map(), touched = false, latest = 'new' } = {}) {
  const seen = { reloads: 0, notices: 0, requests: [] }
  const page = {
    document: {
      querySelector: () => ({ getAttribute: () => './assets/index-old.js' }),
      addEventListener() {},
    },
    location: { href: site, reload: () => seen.reloads++ },
    sessionStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
  }
  const get = (url, options) => {
    seen.requests.push([url, options.cache])
    return serving(latest)()
  }
  const done = keepFresh({ page, get, untouched: () => !touched, notify: () => seen.notices++ })
  return done.then(() => seen)
}

test('an untouched park reloads once into the newer build and never loops', async () => {
  const storage = new Map()
  const first = await visit({ storage })
  assert.deepEqual([first.reloads, first.notices], [1, 0])
  assert.deepEqual(first.requests, [['https://example.test/park/?release=1.0.14', 'no-cache']])
  const again = await visit({ storage })
  assert.deepEqual([again.reloads, again.notices], [0, 1])
})

test('a park in play is never reloaded, and a current page is left alone', async () => {
  const playing = await visit({ touched: true })
  assert.deepEqual([playing.reloads, playing.notices], [0, 1])
  const current = await visit({ latest: 'old' })
  assert.deepEqual([current.reloads, current.notices], [0, 0])
})
