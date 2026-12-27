// A cached or self-contained game can reach WebGL setup before the browser
// paints the HTML. Yield only until the opening screen has been presented.
export function paintOpening() {
  const paint = 'first-contentful-paint'
  if (
    document.hidden ||
    !window.PerformanceObserver?.supportedEntryTypes?.includes('paint') ||
    performance.getEntriesByName(paint, 'paint').length
  )
    return

  return new Promise((resolve) => {
    function ready() {
      observer.disconnect()
      clearTimeout(fallback)
      resolve()
    }
    const observer = new PerformanceObserver((entries) => {
      if (entries.getEntriesByName(paint).length) ready()
    })
    observer.observe({ type: 'paint', buffered: true })
    // Browsers may withhold paint entries in embedded or background tabs.
    const fallback = setTimeout(ready, 150)
  })
}
