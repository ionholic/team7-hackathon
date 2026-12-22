// 한 프로세스에서 각 앱의 정적 자원과 같은 출처의 API를 제공한다.
import { createServer } from 'node:http'
import { readFile, realpath } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createDesk } from './shift-change.mjs'

const here = fileURLToPath(new URL('..', import.meta.url))
const desk = createDesk()
const mime = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.jpg': 'image/jpeg',
}
for (const [app, port, dir] of [
  ['manager', 8291, 'dist'],
  ['worker', 8292, process.argv[2] || '../../../worker-adjustment'],
]) {
  const root = await realpath(resolve(here, dir))
  const host = '127.0.0.1:' + port
  createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    try {
      if (req.headers.host !== host) return res.writeHead(403).end()
      const path = decodeURIComponent(new URL(req.url, 'http://' + host).pathname)
      if (path === '/api/shift-change') {
        if (
          req.method !== 'POST' ||
          req.headers.origin !== 'http://' + host ||
          req.headers['content-type'] !== 'application/json'
        )
          return res.writeHead(403).end()
        let raw = ''
        for await (const data of req) {
          raw += data
          if (raw.length > 2048) return res.writeHead(413).end()
        }
        const body = JSON.parse(raw)
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(desk(app, body)))
        return
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end()
      if (app === 'worker' && path !== '/' && path !== '/index.html' && !path.startsWith('/src/'))
        return res.writeHead(404).end()
      const file = await realpath(resolve(root, '.' + (path === '/' ? '/index.html' : path)))
      if (!file.startsWith(root + sep) || file.slice(root.length).includes('/.'))
        return res.writeHead(404).end()
      const content = await readFile(file)
      res.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream')
      res.end(content)
    } catch {
      res.writeHead(404).end()
    }
  }).listen(port, '127.0.0.1', () => console.log(app, 'http://' + host + '/#shift-change'))
}
