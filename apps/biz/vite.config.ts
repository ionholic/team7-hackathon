import { defineConfig } from 'vite'
import { readFileSync, readdirSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

const licenses = readdirSync('licenses')
  .map((name) => name + '\n' + readFileSync('licenses/' + name, 'utf8'))
  .join('\n\n')

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    react(),
    viteSingleFile(),
    {
      name: 'bundled-licenses',
      transformIndexHtml(html) {
        return html.replace(
          '</body>',
          '<script type="text/plain" id="licenses">\n' + licenses + '\n</script>\n</body>',
        )
      },
    },
  ],
  build: {
    target: 'es2022',
    reportCompressedSize: false,
    ...(mode === 'simulator'
      ? { emptyOutDir: false, copyPublicDir: false, rollupOptions: { input: 'simulator.html' } }
      : {}),
  },
}))
