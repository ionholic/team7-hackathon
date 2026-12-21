import { parseVesselFeed, type VesselFeed, type Vessel } from './vesselFeed.ts'
import { offsetDate } from './operations.ts'
import { duty, groups, rosterMonths } from './roster.ts'

export const weatherEndpoint =
  'https://api.open-meteo.com/v1/forecast?latitude=34.91&longitude=127.68&current=temperature_2m,wind_speed_10m,precipitation&hourly=temperature_2m,wind_speed_10m,precipitation&wind_speed_unit=ms&timezone=Asia%2FSeoul&forecast_days=3'
export const site = 'https://info.kitl.com/jsp/T01/sunsuk.jsp?mainType=T01&subType=01'
export const display = (s?: string) =>
  s ? s.slice(5, 16).replace('T', ' ').replace('-', '/') : '미제공'
export const weatherKey = '2026-12-22T02:00'
export type WeatherPoint = { time: string; temp: number; wind: number; rain: number }
export type Conditions = { current: WeatherPoint; hours: WeatherPoint[] }
export function parseWeather(value: unknown): Conditions {
  const v = value as {
    timezone: string
    current_units: { temperature_2m: string; wind_speed_10m: string; precipitation: string }
    hourly_units: { temperature_2m: string; wind_speed_10m: string; precipitation: string }
    current: { time: string; temperature_2m: number; wind_speed_10m: number; precipitation: number }
    hourly: {
      time: string[]
      temperature_2m: number[]
      wind_speed_10m: number[]
      precipitation: number[]
    }
  }
  if (
    v?.timezone !== 'Asia/Seoul' ||
    [v.current_units, v.hourly_units].some(
      (u) => u?.wind_speed_10m !== 'm/s' || u?.temperature_2m !== '°C' || u?.precipitation !== 'mm',
    )
  )
    throw Error('기상 단위')
  const point = (time: string, temp: number, wind: number, rain: number) => {
    if (
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(time) ||
      !Number.isFinite(Date.parse(time + '+09:00')) ||
      ![temp, wind, rain].every(Number.isFinite) ||
      rain < 0 ||
      wind < 0
    )
      throw Error('기상 누락')
    return { time, temp, wind, rain }
  }
  const c = v.current,
    h = v.hourly
  if (!Array.isArray(h.time) || !h.time.length || h.time.length > 168) throw Error('시간 범위')
  return {
    current: point(c.time, c.temperature_2m, c.wind_speed_10m, c.precipitation),
    hours: h.time.map((t, i) => point(t, h.temperature_2m[i], h.wind_speed_10m[i], h.precipitation[i])),
  }
}
export function forecastAt(conditions: Conditions | null, time: string) {
  return conditions?.hours.find((h) => h.time === time.slice(0, 13) + ':00')
}
export function assignment(v: Vessel) {
  const hour = Number(v.eta.slice(11, 13))
  const type = hour >= 8 && hour < 20 ? 'D' : 'N'
  const date = hour < 8 ? offsetDate(v.eta.slice(0, 10), -1) : v.eta.slice(0, 10)
  const group = rosterMonths.includes(date.slice(0, 7))
    ? groups.find((g) => duty(date, g) === type)
    : null
  return { date, group, type }
}
export function sortBoard(feed: VesselFeed) {
  const t = Date.parse(feed.fetchedAt)
  return [...feed.vessels].sort(
    (a, b) =>
      Number(Date.parse(a.eta) < t) - Number(Date.parse(b.eta) < t) ||
      Date.parse(a.eta) - Date.parse(b.eta),
  )
}
export function freshBoard(data: unknown) {
  const list = parseVesselFeed(data)
  if (list.vessels.some((v) => v.etd && Date.parse(v.etd) <= Date.parse(v.eta)))
    throw Error('출항 시각 확인')
  if (!list.vessels.length || list.vessels.length > 1500) throw Error('조회 항차 없음')
  return list
}
export const sampleFeed: VesselFeed = {
  source: '가상 편성 예시',
  url: site,
  fetchedAt: '2026-12-21T20:00:00+09:00',
  vessels: [
    {
      id: 'demo4',
      berth: '1',
      name: '가상해운04호',
      eta: '2026-12-21T21:00:00+09:00',
      etd: '2026-12-22T06:00:00+09:00',
      cargo: '컨테이너',
    },
    {
      id: 'demo3',
      berth: '2',
      name: '가상해운03호',
      eta: '2026-12-21T22:00:00+09:00',
      etd: '2026-12-22T07:00:00+09:00',
      cargo: '벌크',
    },
  ],
}

// 접안 시점에 부두를 사용 중으로 예정된 항차만 센다. 출항 예정 미상은 분리한다.
export function berthOverlap(feed: VesselFeed, selected: Vessel) {
  const at = Date.parse(selected.eta)
  const current = feed.vessels.filter((x) => x.etd && Date.parse(x.eta) <= at && at < Date.parse(x.etd))
  const unknown = feed.vessels.filter((x) => !x.etd && Date.parse(x.eta) <= at).length
  const berths = new Set(current.map((x) => x.berth)).size
  return { calls: current.length, berths, unknown, conflict: berths < current.length }
}
