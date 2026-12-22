import { historyOf, type History } from './observations.ts'
import { parseVesselFeed, type Vessel, type VesselFeed } from './kitFeed.ts'

export const kitURL = 'https://info.kitl.com/jsp/T01/sunsuk.jsp?mainType=T01&subType=01'
export const graphURL = 'https://info.kitl.com/jsp/T03/bonsun.jsp?mainType=T03&subType=01'
export const kmaURL = 'https://www.weather.go.kr/w/obs-climate/land/city-obs.do'
export const meteoURL =
  'https://api.open-meteo.com/v1/forecast?latitude=34.91&longitude=127.68&hourly=temperature_2m,wind_speed_10m,precipitation,visibility&wind_speed_unit=ms&timezone=Asia%2FSeoul&past_days=1&forecast_days=6'
export const hr = 3600000
export const kst = (t: number) => new Date(t + 9 * hr).toISOString().slice(0, 16)
export const stampLabel = (s: string) => s.slice(5, 16).replace('-', '/').replace('T', ' ')
export const clockAt = (t: number) => kst(t).slice(11)
export const workDate = (t: number) => kst(t - 7 * hr).slice(0, 10)
export type Station = {
  time: string
  temp: number
  wind: number | null
  visibility: number | null
  dailyRain?: number
}
export type Snapshot = { feed: VesselFeed; station?: Station; history?: History }
export function parseSnapshot(data: unknown): Snapshot {
  const doc = data as Snapshot
  const feed = parseVesselFeed(doc.feed)
  if (!feed.vessels.length || feed.vessels.length > 500) throw Error('선박 일정 오류')
  const st = doc.station
  const valid =
    st &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d\+09:00$/.test(st.time) &&
    Number.isFinite(Date.parse(st.time)) &&
    Number.isFinite(st.temp) &&
    [st.wind, st.visibility].every((v) => v === null || (Number.isFinite(v) && v >= 0))
  return { feed, history: historyOf(doc.history), station: valid ? st : undefined }
}
export type Forecast = { at: number; temp: number; rain: number; wind: number; vis: number | null }
export function parseHourly(raw: unknown): Forecast[] {
  const v = raw as {
    timezone: string
    hourly_units: Record<string, string>
    hourly: {
      time: string[]
      temperature_2m: number[]
      wind_speed_10m: number[]
      precipitation: number[]
      visibility: (number | null)[]
    }
  }
  const h = v.hourly,
    u = v.hourly_units
  if (
    v.timezone !== 'Asia/Seoul' ||
    u.temperature_2m !== '°C' ||
    u.wind_speed_10m !== 'm/s' ||
    u.precipitation !== 'mm' ||
    u.visibility !== 'm' ||
    !Array.isArray(h.time) ||
    !h.time.length ||
    h.time.length > 192
  )
    throw Error('예보 단위 또는 범위 오류')
  return h.time.flatMap((time, i) => {
    const at = Date.parse(time + '+09:00'),
      temp = h.temperature_2m[i],
      wind = h.wind_speed_10m[i],
      rain = h.precipitation[i],
      vis = h.visibility[i]
    if (![at, temp, rain, wind].every(Number.isFinite) || wind < 0 || rain < 0 || kst(at) !== time)
      return []
    return [{ at, temp, rain, wind, vis: vis !== null && Number.isFinite(vis) && vis >= 0 ? vis : null }]
  })
}
export const weatherFlags = (p: Forecast) =>
  [
    p.rain >= 1 ? '비' : '',
    p.wind >= 10 ? '강풍' : '',
    p.vis !== null && p.vis < 1000 ? '저시정' : '',
    p.temp >= 33 ? '고온' : '',
  ].filter(Boolean)
export type DutyKind = 'D' | 'N'
export function overlap(v: Vessel, from: number, to: number) {
  return v.etd ? Math.max(0, Math.min(to, Date.parse(v.etd)) - Math.max(from, Date.parse(v.eta))) : 0
}
// 업무량의 대리 지표. 인원수나 실제 검수시간을 알 수 없으므로 개인별 강도와 분리한다.
export function estimate(vessels: Vessel[], hours: Forecast[], date: string, type: DutyKind) {
  const start = Date.parse(date + (type === 'D' ? 'T07:00' : 'T19:00') + '+09:00'),
    end = start + 11 * hr
  const calls = vessels.filter((v) =>
    v.etd ? overlap(v, start, end) > 0 : Date.parse(v.eta) >= start && Date.parse(v.eta) < end,
  )
  const known = calls.filter((v) => v.etd)
  const grid = Array.from({ length: 11 }, (_, i) => {
    const at = start + i * hr
    const value = known.reduce((s, v) => s + overlap(v, at, at + hr) / hr, 0)
    // Open-Meteo precipitation is accumulated over the preceding hour.
    const p = hours.find((p) => p.at === at),
      next = hours.find((p) => p.at === at + hr)
    const wx = p && next ? { ...p, rain: next.rain } : null
    return { at, value, wx, flags: value && wx ? weatherFlags(wx) : [] }
  })
  // 합산은 정수 밀리초로 처리해 정확히 한 척인 경우 경계에서 뒤집히지 않게 한다.
  const avg = known.reduce((sum, v) => sum + overlap(v, start, end), 0) / (11 * hr)
  const peak = grid.reduce((a, h) => (a.value >= h.value ? a : h))
  const periods =
    peak.value > 0
      ? mergePeriods(grid, (h) => (Math.abs(h.value - peak.value) < 1e-8 ? '접안 집중' : '')).sort(
          (a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start,
        )
      : []
  const weatherPeriods = mergePeriods(grid, (h) => h.flags.join('·'))
  const complete = known.length > 0 && calls.length === known.length && known.every((v) => !!v.boxes)
  const boxes = complete
    ? known.reduce(
        (n, v) => n + (v.boxes! * overlap(v, start, end)) / (Date.parse(v.etd!) - Date.parse(v.eta)),
        0,
      )
    : null
  const perHour = boxes === null ? null : Math.round((boxes / 11) * 1e8) / 1e8
  const grade =
    !known.length || calls.length !== known.length
      ? '확인 필요'
      : avg >= 2 || (perHour !== null && perHour > 90)
        ? '높음'
        : avg >= 1 || (perHour !== null && perHour > 50)
          ? '보통'
          : '낮음'
  const forecast = grid.flatMap((h) => (h.wx ? [h.wx] : []))
  const attention = grid.filter((h) => h.flags.length)
  const flags = [...new Set(attention.flatMap((h) => h.flags))]
  const valid = grade !== '확인 필요'
  const gradeBasis = !valid
    ? calls.length
      ? '출항 미정 · 등급 보류'
      : '해당 구간 일정 없음'
    : [
        avg >= 2 ? '2척 이상' : avg >= 1 ? '1척 이상 2척 미만' : '1척 미만',
        perHour === null
          ? '시간만 적용'
          : perHour > 90
            ? '90개 초과'
            : perHour > 50
              ? '50개 초과'
              : '50개 이하',
      ].join(' · ')
  return {
    type,
    start,
    end,
    grid,
    calls,
    avg,
    peak,
    peaks: valid ? periods : [],
    weatherPeriods,
    perHour,
    grade,
    gradeBasis,
    forecast,
    flags,
    attention,
  }
}
export type Estimate = ReturnType<typeof estimate>

export type Period = { start: number; end: number; label: string }
function mergePeriods<T extends { at: number }>(grid: T[], labelOf: (item: T) => string) {
  const result: Period[] = []
  for (const h of grid) {
    const label = labelOf(h)
    if (!label) continue
    const last = result.at(-1)
    if (last && last.end === h.at && last.label === label) last.end += hr
    else result.push({ start: h.at, end: h.at + hr, label })
  }
  return result
}
export const rangeLabel = (p: Period) => clockAt(p.start) + '–' + clockAt(p.end)
export function countLabel(x: number) {
  // 작은 차이라도 반올림으로 1·2척의 분류 경계를 넘지 않게 한다.
  for (const limit of [1, 2]) if (x < limit && Number(x.toFixed(2)) === limit) return limit + '척 미만'
  return Number(x.toFixed(2)) + '척'
}
export function rateLabel(x: number) {
  for (const limit of [50, 90]) if (x > limit && Number(x.toFixed(1)) === limit) return limit + '개 초과'
  return Number(x.toFixed(1)) + '개'
}
export function watchInfo(s: Estimate, date: string, fetchedAt: string) {
  return {
    date,
    type: s.type,
    fetchedAt,
    grade: s.grade,
    peaks: s.peaks,
    weather: s.weatherPeriods,
    coverage: s.forecast.length,
    slots: s.grid.map((h, i) => ({
      i,
      peak: s.peaks.some((p) => h.at >= p.start && h.at < p.end),
      flags: h.flags,
    })),
  }
}
export type WatchInfo = ReturnType<typeof watchInfo>
