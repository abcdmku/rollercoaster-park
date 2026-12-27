// GitHub Pages lets a browser reuse the page for ten minutes, and a phone can
// bring back a tab from days ago. Every build has its own script name, so ask
// the server which one it is serving now.
const script = /assets\/index-[\w-]+\.js/

export async function newerBuild(current, address, get = fetch) {
  const running = current?.match(script)?.[0]
  if (!running || !address.startsWith('http')) return null
  try {
    const response = await get(address.split('#')[0], { cache: 'no-cache' })
    const latest = response.ok && (await response.text()).match(script)?.[0]
    return latest && latest !== running ? latest : null
  } catch {
    // Offline, or the host is down. Keep playing the copy we have.
    return null
  }
}

// Reload once into a newer build while the park is still untouched. After
// that, only mention it: a reload would lose anything since the last save.
export function keepFresh({ page = window, untouched, notify, get }) {
  const { document, location, sessionStorage } = page
  const source = document.querySelector('script[type=module][src]')?.getAttribute('src')
  const key = 'rollercoaster-park-build'
  let hiddenAt = 0,
    told
  async function check(opening) {
    const latest = await newerBuild(source, location.href, get)
    if (!latest || latest === told) return
    let tried = true
    try {
      tried = sessionStorage.getItem(key) === latest
      sessionStorage.setItem(key, latest)
    } catch {
      // Without storage we can't rule out a reload loop. Tell the player instead.
    }
    if (opening && !tried && untouched()) return location.reload()
    told = latest
    notify()
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now()
    else if (hiddenAt && Date.now() - hiddenAt > 60000) check(false)
  })
  return check(true)
}
