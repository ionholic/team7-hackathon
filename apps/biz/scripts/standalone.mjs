// npm run build 후 실행. 공개 선석과 기상 표본만 포함하고 개인 기록을 읽지 않는다.
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { freshBoard, parseWeather } from '../src/portFeed.ts'
const folder = process.argv[2]
if (!folder) throw Error('시연 자료 폴더 경로가 필요합니다.')
const focus = process.argv.includes('--focus')
const original = await readFile(
  new URL(focus ? '../dist/focus.html' : '../dist/index.html', import.meta.url),
  'utf8',
)
const feed = freshBoard(JSON.parse(await readFile(join(folder, '광양항_선석배정.json'), 'utf8')))
const weather = JSON.parse(await readFile(join(folder, '광양항_기상.json'), 'utf8'))
parseWeather(weather)
const embed = (id, value) =>
  '<script id="' +
  id +
  '" type="application/json">' +
  JSON.stringify(value).replaceAll('<', '\\u003c') +
  '</script>'
const scripts =
  embed('kit-data', feed) +
  embed('meteo-data', weather) +
  (focus ? '' : "<script>if(!location.hash)location.hash='watch'</script>")
await writeFile(
  join(folder, focus ? '쉼표.html' : '쉼표비즈.html'),
  original.replace('<head>', () => '<head>' + scripts),
)
console.log('공개 선석표', feed.vessels.length, '항차, 기상', weather.current.time, 'KST')
