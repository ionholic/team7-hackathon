import { useEffect, useState } from 'react'
import { CloudRain, Wind, Sunrise, CalendarDays } from 'lucide-react'
import { dawns, forecastUrl, upcoming, type Dawn } from './forecast.ts'
import { points, readCase, endAt, type Case } from './compare.ts'
import archive from './savedForecast.json' with { type: 'json' }

export function useForecastDays() {
  const [days, setDays] = useState<Dawn[] | null>(null)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const job = new AbortController()
    let active = true
    const timer = setTimeout(() => job.abort(), 8000)
    async function load() {
      try {
        const res = await fetch(forecastUrl, { signal: job.signal, referrerPolicy: 'no-referrer' })
        if (!res.ok) throw Error()
        const list = dawns(await res.json(), upcoming(Date.now()))
        if (!list.length) throw Error()
        if (active) setDays(list)
      } catch {
        if (active) setDays(dawns(archive, ['2026-12-21', '2026-12-22', '2026-12-23'], true))
      } finally {
        clearTimeout(timer)
      }
    }
    void load()
    return () => {
      active = false
      clearTimeout(timer)
      job.abort()
    }
  }, [attempt])
  return {
    days,
    reload: () => {
      setDays(null)
      retry((v) => v + 1)
    },
  }
}
export function WeatherCalendar({
  now,
  choose,
  calendar,
}: {
  now: Case
  choose: (day: Dawn) => void
  calendar: ReturnType<typeof useForecastDays>
}) {
  const { days, reload } = calendar
  const a = now.duty
  const current = a.forecast?.windows[a.hours - 1]
  const saved = days?.[0]?.saved
  return (
    <section className="sc-week" aria-label="날씨 캘린더">
      <div className="sc-week-head">
        <strong>
          <CalendarDays size={18} /> 광양항 · 새벽 예보
        </strong>
        <span>
          04:00–{endAt(a.hours)} · {now.health ? '개인 예시' : '가상 집단'} 예상 피로 / 100점
        </span>
      </div>
      {!days ? (
        <span role="status">7일 예보를 불러오는 중…</span>
      ) : (
        <>
          {(saved || days.length < 7) && (
            <div className="sc-week-alert" role="status">
              {saved ? '예보 연결 실패 · 2026년 12월 저장 예시입니다.' : '일부 날짜의 예보가 없습니다.'}{' '}
              <button onClick={reload}>다시 조회</button>
            </div>
          )}
          <div className="sc-week-grid">
            {days.map((day) => {
              const w = day.windows[a.hours - 1]
              const Icon = w.rain > 0 ? CloudRain : w.wind >= 4 ? Wind : Sunrise
              const score = readCase({ ...now, duty: { ...a, forecast: day } })?.fatigue
              const label =
                day.date.slice(5).replace('-', '/') +
                ' (' +
                '일월화수목금토'[new Date(day.date).getUTCDay()] +
                ')'
              const info = points(w.temp) + '°C · 강수 ' + w.rain + ' mm/h · 풍속 ' + w.wind + ' m/s'
              return (
                <button
                  key={day.date}
                  title={info}
                  aria-label={
                    label +
                    ' ' +
                    info +
                    (score ? ' 예상 피로 ' + points(score.mean) + '점' : ' 표본 부족')
                  }
                  aria-pressed={a.forecast === day}
                  onClick={() => choose(day)}
                >
                  <span>{label}</span>
                  <span>
                    <Icon size={16} /> {points(w.temp)}°
                  </span>
                  <b>{score ? points(score.mean) + '점' : '표본 부족'}</b>
                </button>
              )
            })}
          </div>
          <div className="sc-week-foot">
            <span aria-live="polite">
              {current && a.forecast
                ? (a.forecast.saved ? '저장본 ' : '예보 ') +
                  a.forecast.date +
                  ' · ' +
                  points(current.temp) +
                  '°C · 강수 ' +
                  Number(current.rain.toFixed(2)) +
                  ' mm/h · 풍속 ' +
                  Number(current.wind.toFixed(2)) +
                  ' m/s'
                : '날짜를 선택하면 같은 근무 조건에 기온·강수·풍속을 반영합니다.'}
            </span>
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Open-Meteo · KST
            </a>
          </div>
        </>
      )}
    </section>
  )
}
