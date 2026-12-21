// 개발용 로컬 실행기. 브라우저에 근무자 원본을 요구하지 않는다.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fetchVesselFeed } from './vessel-feed.mjs'
let cached,
  until = 0
const getBoard = () => {
  if (!cached || Date.now() >= until) {
    until = Date.now() + 300_000
    cached = fetchVesselFeed().catch((e) => {
      cached = undefined
      throw e
    })
  }
  return cached
}
const field = process.argv.includes('--focus')
const app = await readFile(new URL(field ? '../dist/focus.html' : '../dist/index.html', import.meta.url))
const guide = field && (await readFile(new URL('../dist/field-demo.html', import.meta.url)))
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (req.method !== 'GET') {
    res.writeHead(405).end()
    return
  }
  const page = req.url?.split('?')[0]
  if (guide && page === '/field-demo.html') {
    res.writeHead(200, { 'Content-Type': 'text/html;charset=UTF-8' }).end(guide)
  } else if (page === '/' || page === '/index.html' || (field && page === '/focus.html')) {
    res.writeHead(200, { 'Content-Type': 'text/html;charset=UTF-8' }).end(app)
  } else if (req.url === '/api/vessels') {
    res.setHeader('Content-Type', 'application/json;charset=UTF-8')
    try {
      res.end(JSON.stringify(await getBoard()))
    } catch {
      res.writeHead(503).end('{"error":"선석표 수신 실패"}')
    }
  } else res.writeHead(404).end()
})
server.listen(Number(process.env.PORT || 5185), '127.0.0.1', () => {
  if (field) console.log('시연 가이드 http://127.0.0.1:' + server.address().port + '/field-demo.html')
  console.log('쉼표 비즈 http://127.0.0.1:' + server.address().port + (field ? '/#manager' : '/#watch'))
})
