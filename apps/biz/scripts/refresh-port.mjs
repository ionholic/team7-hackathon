// 정적 Pages에서는 브라우저가 KIT와 기상청 HTML을 직접 읽지 못하므로 배포할 때 수집한다.
import { fetchVesselFeed } from './kit.mjs'
import { parseVesselFeed } from '../src/kitFeed.ts'
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
export const statusURL = 'https://info.kitl.com/jsp/T03/bonsun.jsp?mainType=T03&subType=01'
export const stationURL = 'https://www.weather.go.kr/w/obs-climate/land/city-obs.do'
const published = 'https://ionholic.github.io/team7-hackathon/port.json'

export function statuses(markup) {
  const map = new Map()
  for (const [, state, code] of markup.matchAll(
    /class="(departure|berthing|plan)\d* balloonDivs"[^>]*>\s*<a\b[^>]{0,460}?gotoBonsun\('T03','00','([A-Z0-9]+)'/gi,
  )) {
    map.set(code, { departure: '출항 완료', berthing: '접안 중', plan: '예정' }[state])
  }
  return map
}
export function observation(markup) {
  const stamp = markup.match(/기상실황표<\/strong>\s*(\d{4})\.(\d\d)\.(\d\d)\.(\d\d:\d\d)/)
  const row = markup.match(/<td[^>]*>\s*<a[^>]*stn=266[^>]*>광양시<\/a>[\s\S]*?<\/tr>/i)?.[0]
  if (!stamp || !row) throw Error('광양시 실황 누락')
  const fields = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((x) => x[1].trim())
  const num = (t) => (/^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null)
  const temp = num(fields[5]),
    visibility = num(fields[2]),
    wind = num(row.match(/writeWindSpeed\('([.\d]+)'/)?.[1])
  if (temp === null || temp < -60 || temp > 60 || fields.length < 12) throw Error('관측 항목 변경')
  return { time: stamp.slice(1, 4).join('-') + 'T' + stamp[4] + '+09:00', temp, wind, visibility }
}
async function read(url, encoding = 'utf8') {
  const r = await fetch(url, { signal: AbortSignal.timeout(14000), credentials: 'omit' })
  if (!r.ok) throw Error('공개 자료 오류 ' + r.status)
  return new TextDecoder(encoding).decode(await r.arrayBuffer())
}
async function update() {
  const [kit, graph, weather] = await Promise.allSettled([
    fetchVesselFeed(),
    read(statusURL, 'euc-kr').then(statuses),
    read(stationURL).then(observation),
  ])
  for (const x of [kit, graph, weather]) if (x.status === 'rejected') console.warn(x.reason.message)
  let stored = JSON.parse(await readFile('public/port.json', 'utf8').catch(() => '{}'))
  if (!kit.value || !weather.value) {
    try {
      const old = JSON.parse(await read(published))
      if (!stored.feed || old.feed.fetchedAt > stored.feed.fetchedAt)
        stored.feed = parseVesselFeed(old.feed)
      if (!stored.station || old.station?.time > stored.station.time) stored.station = old.station
    } catch {
      console.warn('최근 공개본 대신 초기 저장본 사용')
    }
  }
  const feed = kit.value || stored.feed,
    station = weather.value || stored.station
  if (!feed) throw Error('선석 자료 없음')
  if (kit.value && graph.value)
    for (const v of feed.vessels) {
      const status = graph.value.get(v.voyage)
      if (status) v.status = status
    }
  const snapshot = { feed: parseVesselFeed(feed), station }
  console.log(
    'KIT',
    feed.fetchedAt,
    feed.vessels.length,
    '항차 / 상태',
    feed.vessels.filter((v) => v.status).length,
    '/ 광양시 관측',
    station?.time,
  )
  if (process.env.GITHUB_EVENT_NAME === 'schedule' && !kit.value && !weather.value)
    throw Error('두 출처 모두 실패하여 기존 배포 유지')
  await writeFile('public/port.json', JSON.stringify(snapshot, null, 2) + '\n')
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) await update()
