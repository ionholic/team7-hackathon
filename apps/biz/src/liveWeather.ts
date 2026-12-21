// 광양항 부두 인근 격자의 시간별 예보. 인증키가 필요 없고 브라우저에서 바로 조회할 수 있다.
// 출처: Open-Meteo (CC BY 4.0). 모델 예보이므로 현장 관측값이나 터미널 작업중지 판단을 대신하지 않는다.
import type { Weather } from './operations.ts'

export const spot = { latitude: 34.91, longitude: 127.69 }
export const windLimit = 10 // 시연 가정. 터미널 하역 중지 기준으로 바꿔 넣는다.
export const rainLimit = 1
export const fogLimit = 1 // 시정 km 미만
export const heatLimit = 33 // 기상청 폭염 특보의 체감온도 기준을 기온에 단순 적용한 시연값
// visibility는 km. 값이 없으면 Infinity, 기온이 없으면 NaN으로 둔다.
export type Hour = {
  at: number
  wind: number
  gust: number
  rain: number
  temp: number
  visibility: number
}
export type Forecast = { date: string; fetchedAt: string; hours: Hour[] }

const kst = (ms: number) => new Date(ms + 9 * 3600000)
const nextDay = (d: string) => new Date(Date.parse(d) + 86400000).toISOString().slice(0, 10)

// 오전 9시 전이면 전날 시작한 야간 근무를 본다.
export function nightOf(now = Date.now()) {
  const k = kst(now)
  if (k.getUTCHours() < 9) k.setUTCDate(k.getUTCDate() - 1)
  return k.toISOString().slice(0, 10)
}

export function forecastUrl(date: string) {
  const q = new URLSearchParams({
    latitude: String(spot.latitude),
    longitude: String(spot.longitude),
    hourly: 'wind_speed_10m,wind_gusts_10m,precipitation,temperature_2m,visibility',
    wind_speed_unit: 'ms',
    timezone: 'Asia/Seoul',
    start_hour: date + 'T16:00',
    end_hour: nextDay(date) + 'T10:00',
  })
  return 'https://api.open-meteo.com/v1/forecast?' + q
}

// 근무 시작일 00:00 기준 분으로 바꾼다. 단위나 시각이 어긋나면 화면에 쓰지 않는다.
export function parseForecast(value: unknown, date: string): Hour[] {
  const v = value as {
    timezone?: string
    hourly_units?: Record<string, string>
    hourly?: {
      time: string[]
      wind_speed_10m: number[]
      wind_gusts_10m: number[]
      precipitation: number[]
      temperature_2m?: (number | null)[]
      visibility?: (number | null)[]
    }
  }
  const u = v?.hourly_units
  if (v?.timezone !== 'Asia/Seoul' || u?.wind_speed_10m !== 'm/s' || u?.precipitation !== 'mm')
    throw Error('예보 단위를 확인할 수 없습니다.')
  const h = v.hourly
  if (!h || !Array.isArray(h.time) || !h.time.length) throw Error('예보 시간이 비어 있습니다.')
  const base = Date.parse(date + 'T00:00:00Z')
  const hours = h.time.map((t, i) => {
    const at = (Date.parse(t + ':00Z') - base) / 60000
    const wind = h.wind_speed_10m[i],
      rain = h.precipitation[i]
    if (!Number.isFinite(at) || !Number.isFinite(wind) || !Number.isFinite(rain) || wind < 0 || rain < 0)
      throw Error('예보 값이 누락됐습니다.')
    // 모델에 따라 순간풍속이 평균보다 낮게 나오는 시간이 있어 평균풍속을 하한으로 둔다.
    const gust = Math.max(wind, Number.isFinite(h.wind_gusts_10m?.[i]) ? h.wind_gusts_10m[i] : wind)
    const temp = Number.isFinite(h.temperature_2m?.[i]) ? Number(h.temperature_2m![i]) : NaN
    const meters = h.visibility?.[i]
    const visibility =
      Number.isFinite(meters) && u?.visibility === 'm' ? Number(meters) / 1000 : Infinity
    return { at, wind, gust, rain, temp, visibility }
  })
  if (hours.some((x) => x.at < 0 || x.at > 2 * 1440)) throw Error('예보 날짜가 다릅니다.')
  return hours
}

export function peak(hours: Hour[], from: number, to: number) {
  const span = hours.filter((h) => h.at >= from && h.at < to)
  return {
    wind: Math.max(0, ...span.map((h) => h.wind)),
    gust: Math.max(0, ...span.map((h) => h.gust)),
    rain: Math.max(0, ...span.map((h) => h.rain)),
    temp: Math.max(-Infinity, ...span.map((h) => h.temp).filter(Number.isFinite)),
    visibility: Math.min(Infinity, ...span.map((h) => h.visibility)),
    windy: span.filter((h) => h.wind >= windLimit).length,
  }
}

// 근무 시간대 최댓값으로 시뮬레이션의 날씨 선택지를 고른다.
export function skyFrom(hours: Hour[], from: number, to: number): Weather {
  const p = peak(hours, from, to)
  if (p.wind >= windLimit) return 'wind'
  if (p.rain >= rainLimit) return 'rain'
  if (p.visibility < fogLimit) return 'fog'
  if (p.temp >= heatLimit) return 'heat'
  return 'clear'
}

export async function loadForecast(date = nightOf(), signal?: AbortSignal): Promise<Forecast> {
  const res = await fetch(forecastUrl(date), { signal })
  if (!res.ok) throw Error('예보 서버 응답 ' + res.status)
  return { date, fetchedAt: new Date().toISOString(), hours: parseForecast(await res.json(), date) }
}
