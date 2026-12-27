import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
const licenses = ['three', '@fontsource/jersey-10']
  .map((dep) => readFileSync('node_modules/' + dep + '/LICENSE', 'utf8'))
  .join('\n\n')
export default defineConfig({
  base: './',
  build: { assetsInlineLimit: 1000000, chunkSizeWarningLimit: 2100 },
  plugins: [
    {
      name: 'offline-copy',
      enforce: 'post',
      generateBundle(_, bundle) {
        let page = bundle['index.html']
        if (!page) return
        let html = page.source.replace(
          /<script[^>]+src="\.\/(.+?\.js)"[^>]*><\/script>/g,
          (_, src) =>
            '<script type="module">' +
            bundle[src].code.replaceAll('</script', '<\\/script') +
            '</script>',
        )
        html = html.replace(
          /<link[^>]+href="\.\/(.+?\.css)"[^>]*>/g,
          (_, src) => '<style>' + bundle[src].source + '</style>',
        )
        html = html.replace('</head>', '<!--\n' + licenses.replaceAll('--', '- -') + '\n-->\n</head>')
        this.emitFile({ type: 'asset', fileName: 'THIRD-PARTY.txt', source: licenses })
        this.emitFile({ type: 'asset', fileName: 'Rollercoaster-Park.html', source: html })
        // The chat frame needs a fixed height, independent of the surrounding viewport.
        const inline = html
          .replace('<body>', '<body data-start="pine" data-light="1" data-walk="0,9,0.19">')
          .replace(
            /(100dvh|70dvh|47dvh|9vh)(?=[;})\s,])/g,
            (unit) => Math.round(parseInt(unit) * 5.24) + 'px',
          )
          .replace(
            '</head>',
            '<style>html,body{background:transparent;padding:0;margin:0}body{position:relative}#park{height:524px;display:block}.hud,.walk-hud,.minimap,.panel,.pov,.toast,.tip,.invite.bank{position:absolute}</style></head>',
          )
        this.emitFile({ type: 'asset', fileName: 'Inline.html', source: inline })
      },
    },
  ],
})
