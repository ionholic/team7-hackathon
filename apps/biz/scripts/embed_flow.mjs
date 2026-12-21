import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
const path = 'public/쉼표.html'
const original = readFileSync(path, 'utf8')
const result = await build({
  entryPoints: ['src/flow/panel.ts'],
  target: 'es2022',
  bundle: true,
  minify: true,
  write: false,
  format: 'iife',
  plugins: [
    {
      name: 'css-as-text',
      setup(b) {
        b.onLoad({ filter: /panel\.css$/ }, ({ path }) => ({
          contents: readFileSync(path, 'utf8'),
          loader: 'text',
        }))
      },
    },
  ],
})
const block = '<script id="shift-flow">' + result.outputFiles[0].text.trim() + '</script>'
const after = original.replace(/<script id="shift-flow">[\s\S]*?<\/script>/, () => block)
if (!after.includes(block)) throw Error('개인용 HTML에 shift-flow 스크립트 위치가 없습니다.')
if (process.argv.includes('--check')) {
  if (original !== after) throw Error('개인 앱을 업데이트하세요. npm run flow:embed')
} else writeFileSync(path, after)
