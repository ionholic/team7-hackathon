import { historyOf } from '../src/observations.ts'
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
  return {
    time: stamp.slice(1, 4).join('-') + 'T' + stamp[4] + '+09:00',
    temp,
    wind,
    visibility,
    ...(num(fields[8]) === null ? {} : { dailyRain: num(fields[8]) }),
  }
}
const clean = (html) =>
  html
    .replace(/<[^>]*>|&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
const epoch = (time) => Date.parse(time.replaceAll('/', '-').replace(' ', 'T') + '+09:00')
export function berthings(html, now = Date.now()) {
  const calls = []
  for (const [, state, code, year, body] of html.matchAll(
    /class="(departure|berthing)\d* balloonDivs"[^>]*>\s*<a\b[^>]{0,460}?gotoBonsun\('T03','00','([A-Z0-9]+)','(\d{4})'([\s\S]*?)<\/table>/gi,
  )) {
    const text = clean(body)
    const name = text.match(/모선명 (.+?) 모선항차/)?.[1]
    const pair = text.match(
      /접안시간 (\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d) 출항시간 (\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d)/,
    )
    if (!pair || !name || !text.includes(') ' + code + ' /')) continue
    const berth = epoch(pair[1])
    const departed = epoch(pair[2])
    if (berth <= now)
      calls.push({
        name,
        voyage: code,
        year,
        berth,
        ...(state === 'departure' && departed <= now && departed > berth ? { departed } : {}),
      })
  }
  return calls
}

export function completedWork(html, c) {
  const text = clean(html)
  const m = text.match(
    /작업시작시간 (\d{4}\/\d\d\/\d\d \d\d:\d\d) 작업진척률 100(?:\.0+)? ?% 작업 종료\(예상\) 시간 (\d{4}\/\d\d\/\d\d \d\d:\d\d)/,
  )
  if (!m || !text.includes(c.voyage + ' 작업현황')) return c
  const started = epoch(m[1]),
    finished = epoch(m[2])
  return started >= c.berth && finished > started && finished <= c.departed
    ? { ...c, started, finished }
    : c
}

export function planned(feed) {
  return (feed?.vessels ?? [])
    .filter((v) => v.voyage && (!v.status || v.status === '예정'))
    .map((v) => ({
      voyage: v.voyage,
      name: v.name,
      eta: Date.parse(v.eta),
      published: Date.parse(feed.fetchedAt),
    }))
}
async function collectHistory(graph, previous, station, feed) {
  // In-progress berth timestamps can still be revised by KIT.
  const calls = berthings(graph).filter((c) => c.departed)
  let remaining = 10
  for (const c of calls) {
    if (
      !c.departed ||
      previous.calls.some((x) => x.voyage === c.voyage && x.berth === c.berth && x.finished) ||
      remaining-- <= 0
    )
      continue
    try {
      const url = 'https://info.kitl.com/jsp/T03/bonsundetail.jsp?bvvd=' + c.voyage + '&byear=' + c.year
      Object.assign(c, completedWork(await read(url, 'euc-kr'), c))
    } catch {
      console.warn('본선 상세 누락', c.voyage)
    }
  }
  return historyOf({
    plans: [...previous.plans, ...planned(feed)],
    calls: [...previous.calls, ...calls],
    hours: [...previous.hours, station],
  })
}

async function read(url, encoding = 'utf8') {
  const r = await fetch(url, { signal: AbortSignal.timeout(14000), credentials: 'omit' })
  if (!r.ok) throw Error('공개 자료 오류 ' + r.status)
  return new TextDecoder(encoding).decode(await r.arrayBuffer())
}
async function update() {
  const [kit, graph, weather] = await Promise.allSettled([
    fetchVesselFeed(),
    read(statusURL, 'euc-kr'),
    read(stationURL).then(observation),
  ])
  for (const x of [kit, graph, weather]) if (x.status === 'rejected') console.warn(x.reason.message)
  let stored = JSON.parse(await readFile('public/port.json', 'utf8').catch(() => '{}'))
  let previous = historyOf(stored.history)
  try {
    const old = JSON.parse(await read(published + '?history=' + Date.now()))
    const remote = historyOf(old.history)
    previous = historyOf({
      plans: [...previous.plans, ...planned(stored.feed), ...remote.plans, ...planned(old.feed)],
      calls: [...previous.calls, ...remote.calls],
      hours: [...previous.hours, stored.station, ...remote.hours, old.station],
    })
    if (!stored.feed || old.feed.fetchedAt > stored.feed.fetchedAt)
      stored.feed = parseVesselFeed(old.feed)
    if (!stored.station || old.station?.time > stored.station.time) stored.station = old.station
  } catch {
    if (process.env.GITHUB_ACTIONS && process.env.GITHUB_EVENT_NAME !== 'pull_request')
      throw Error('누적 관측을 보존하기 위해 배포 중단')
    console.warn('최근 공개본 대신 초기 저장본 사용')
  }
  const feed = kit.value || stored.feed,
    station = weather.value || stored.station
  if (!feed) throw Error('선석 자료 없음')
  const states = statuses(graph.value ?? '')
  if (kit.value && graph.value)
    for (const v of feed.vessels) {
      const status = states.get(v.voyage)
      if (status) v.status = status
    }
  const history = await collectHistory(graph.value ?? '', previous, station, feed)
  console.log(
    '누적 본선',
    history.calls.length,
    '작업 완료',
    history.calls.filter((c) => c.finished).length,
    '시간 관측',
    history.hours.length,
  )
  const snapshot = { feed: parseVesselFeed(feed), station, history }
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
