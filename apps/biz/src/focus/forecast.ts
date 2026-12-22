import training from './trainingWeather.json' with { type: 'json' }
import { kst, hr } from '../portBoard.ts'

export const forecastUrl =
  'https://api.open-meteo.com/v1/forecast?latitude=34.9&longitude=127.6875&hourly=temperature_2m,wind_speed_10m,precipitation&wind_speed_unit=ms&timezone=Asia%2FSeoul&forecast_days=8'
export type Conditions = { temp: number; wind: number; rain: number }
export type Dawn = {
  shifts?: Partial<Record<'D' | 'N', Conditions[]>>
  date: string
  saved: boolean
  windows: (Conditions & { support: number })[]
}

// fit.py의 seen_early 가상 인원별 [기온, 풍속, 강수]만 사용한다. 같은 사람은 한 번만 센다.
export function support(w: Conditions) {
  return training.filter((rows) =>
    rows.some(
      ([t, v, r]) =>
        Math.abs(t - w.temp) <= 3 &&
        Math.abs(v - w.wind) <= 1.5 &&
        Math.abs(Math.log1p(r) - Math.log1p(w.rain)) <= 0.5,
    ),
  ).length
}
export function upcoming(now: number) {
  return Array.from({ length: 7 }, (_, i) => kst(now + (i + 1) * 24 * hr).slice(0, 10))
}
// 학습 시 사용한 소수 셋째 자리 짝수 반올림
function rounded(value: number) {
  const scaled = value * 1000
  const low = Math.floor(scaled)
  return (Math.abs(scaled - low - 0.5) < 1e-9 ? low + Math.abs(low % 2) : Math.round(scaled)) / 1000
}
export function dawns(raw: unknown, dates: string[], saved = false): Dawn[] {
  const {
    hourly: h,
    hourly_units: u,
    timezone,
  } = raw as {
    hourly: {
      time: string[]
      temperature_2m: number[]
      wind_speed_10m: number[]
      precipitation: number[]
    }
    hourly_units: Record<string, string>
    timezone: string
  }
  if (
    timezone !== 'Asia/Seoul' ||
    u.temperature_2m !== '°C' ||
    u.wind_speed_10m !== 'm/s' ||
    u.precipitation !== 'mm' ||
    !Array.isArray(h.time) ||
    new Set(h.time).size !== h.time.length
  )
    throw Error('예보 형식 오류')
  const read = (date: string, start: number, count: number) => {
    const midnight = Date.parse(date + 'T00:00:00Z')
    const idx = Array.from({ length: count + 1 }, (_, i) =>
      h.time.indexOf(new Date(midnight + (start + i) * hr).toISOString().slice(0, 16)),
    )
    if (idx.some((i) => i < 0)) return undefined
    // 시각 문자열은 한국 현지 시각. 강수는 다음 정시까지의 누적값이다.
    const rows = idx.slice(0, count).map((i, j) => ({
      temp: h.temperature_2m[i],
      wind: h.wind_speed_10m[i],
      rain: h.precipitation[idx[j + 1]],
    }))
    return rows.some((w) => !Object.values(w).every(Number.isFinite) || w.rain < 0 || w.wind < 0)
      ? undefined
      : rows
  }
  return dates.flatMap((date) => {
    const rows = read(date, 4, 4)
    if (!rows) return []
    const windows = rows.map((_, i) => {
      const mean = (key: keyof Conditions) =>
        rounded(rows.slice(0, i + 1).reduce((s, w) => s + w[key], 0) / (i + 1))
      const w = { temp: mean('temp'), wind: mean('wind'), rain: mean('rain') }
      return { ...w, support: support(w) }
    })
    return [{ date, saved, windows, shifts: { D: read(date, 7, 11), N: read(date, -5, 11) } }]
  })
}
