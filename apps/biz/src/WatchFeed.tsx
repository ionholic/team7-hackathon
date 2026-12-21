import { useEffect, useState } from 'react'
import { CloudSun, ExternalLink, RefreshCw, Ship, Upload } from 'lucide-react'
import type { VesselFeed } from './vesselFeed.ts'
import {
  assignment,
  berthOverlap,
  display,
  forecastAt,
  freshBoard,
  parseWeather,
  sampleFeed,
  site,
  sortBoard,
  weatherEndpoint,
  weatherKey,
  type Conditions,
} from './portFeed.ts'
import { useBiz } from './ui.tsx'
import { focusRoster } from './RosterView.tsx'
import { members } from './roster.ts'
type PortState = {
  feed: VesselFeed
  mode: '공개표 조회' | '공개표 저장본' | '가져온 파일' | '가상 예시'
}
function initialFeed(): PortState {
  try {
    const raw = JSON.parse(document.getElementById('kit-data')?.textContent || 'null')
    return { feed: freshBoard(raw), mode: '공개표 저장본' }
  } catch {
    return { feed: sampleFeed, mode: '가상 예시' }
  }
}
let last: PortState | undefined
function initialWeather() {
  try {
    return parseWeather(JSON.parse(document.getElementById('meteo-data')?.textContent || 'null'))
  } catch {
    return null
  }
}
let cachedWeather: Conditions | null = initialWeather()
const remote = location.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(location.hostname)
export function WatchFeed({ onSignal }: { onSignal: (s: string) => void }) {
  const { go, notify } = useBiz()
  const [{ feed, mode }, setPort] = useState<PortState>(() => last ?? initialFeed())
  const [weather, setWeather] = useState<Conditions | null>(cachedWeather)
  const [busy, setBusy] = useState(false),
    [index, pick] = useState(0),
    [error, report] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [reload, update] = useState(0)
  function apply(port: PortState) {
    last = port
    setPort(port)
    pick(0)
  }
  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(11000)])
    const refresh = async () => {
      const issues: string[] = []
      setBusy(true)
      const get = (url: string) =>
        fetch(url, { signal, cache: 'no-store', referrerPolicy: 'no-referrer' }).then((v) => {
          if (!v.ok) throw Error()
          return v.json()
        })
      const ports =
        remote && (reload > 0 || last?.mode !== '가져온 파일')
          ? get('/api/vessels')
              .then((v) => {
                const next = freshBoard(v)
                if (!controller.signal.aborted) apply({ feed: next, mode: '공개표 조회' })
              })
              .catch(() => issues.push('선석표 갱신 실패 · 기존 자료 유지'))
          : null
      const forecast = get(weatherEndpoint)
        .then((v) => {
          const next = parseWeather(v)
          if (!controller.signal.aborted) {
            cachedWeather = next
            setWeather(next)
            setLoaded(true)
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setLoaded(false)
            issues.push('기상 갱신 실패')
          }
        })
      await Promise.all([ports, forecast])
      if (!controller.signal.aborted) {
        report(issues.join(' / '))
        setBusy(false)
      }
    }
    refresh()
    return () => controller.abort()
  }, [reload])
  const list = sortBoard(feed),
    v = list[index] ?? list[0],
    shift = assignment(v)
  const chosen = forecastAt(weather, v.eta)
  const data = forecastAt(weather, weatherKey)
  const ref = data ?? { temp: 3.5, wind: 6.2, rain: 0.4 }
  const traffic = berthOverlap(feed, v)
  useEffect(() => {
    onSignal(
      (data ? (loaded ? '02시 모델값' : '02시 저장 모델값') : '02시 가상') +
        ' · ' +
        ref.temp +
        '°C · ' +
        ref.wind +
        ' m/s · ' +
        ref.rain +
        ' mm',
    )
  }, [data, onSignal, loaded])
  return (
    <section className="card wBox wFeeds">
      <div className="flex wrap">
        <h2>
          <Ship /> 선석배정과 기상
        </h2>
        <button className="link" disabled={busy} onClick={() => update(reload + 1)}>
          <RefreshCw />
          {busy ? '조회 중' : remote ? '공개 자료 갱신' : '날씨 갱신'}
        </button>
      </div>
      <div className="wSplit">
        <div className="wSource">
          <div className="flex wrap">
            <b>
              {mode} · {list.length}항차
            </b>
            <small>
              {mode === '가상 예시' ? '시연 기준 ' : '조회 '}
              {display(feed.fetchedAt)} KST
            </small>
          </div>
          <select
            aria-label="접안 예정 선박"
            value={index}
            onChange={(e) => pick(Number(e.target.value))}
          >
            {list.map((x, i) => (
              <option key={x.id} value={i}>
                {display(x.eta)}　{x.name} · {x.berth}선석
              </option>
            ))}
          </select>
          <div className="wDates">
            <div>
              <small>접안 예정</small>
              <b>{display(v.eta)}</b>
            </div>
            <div>
              <small>출항 예정</small>
              <b>{display(v.etd)}</b>
            </div>
            <div>
              <small>접안 때 편성 예시</small>
              <b>
                {shift.group
                  ? shift.group + '조 ' + (shift.type === 'D' ? '주간' : '야간')
                  : '근무표 범위 밖'}
              </b>
            </div>
          </div>
          <small>
            {v.ata && '입항 기록 ' + display(v.ata) + ' · '}
            {v.voyage && '항차 ' + v.voyage + ' · '}
            {chosen
              ? '해당 시간대 ' +
                chosen.temp +
                '°C · 바람 ' +
                chosen.wind +
                ' m/s · 강수 ' +
                chosen.rain +
                ' mm'
              : '해당 시간대 기상 자료 없음'}
            <br />
            접안 예정 시각을 교대조와 대조합니다. 실제 입항·작업·배정은 별도 확인합니다.
          </small>
          <p className="wHint">
            <b>
              접안 시점에 {traffic.berths}개 선석 · {traffic.calls}항차 예정
            </b>
            <br />
            {traffic.conflict
              ? '같은 선석에 시간이 겹칩니다. 원문을 확인하세요.'
              : '교대 수요를 검토할 때 쓰는 일정 수입니다.'}{' '}
            {traffic.unknown > 0 ? '출항 예정 미상 ' + traffic.unknown + '건 제외. ' : ''}실제 작업
            시간이나 필요 인원으로 환산하지 않습니다.
          </p>
          <div className="wLinks">
            {shift.group && (
              <button
                className="link"
                onClick={() => {
                  focusRoster(shift.date, members(shift.group!)[0].id)
                  go('roster')
                }}
              >
                {shift.date.slice(5).replace('-', '/')} 근무표 보기
              </button>
            )}
            <label className="link">
              <Upload /> 선석표 JSON
              <input
                type="file"
                accept=".json"
                aria-label="선석표 JSON"
                disabled={busy}
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  try {
                    if (file.size > 1_000_000) throw Error()
                    apply({ feed: freshBoard(JSON.parse(await file.text())), mode: '가져온 파일' })
                    notify('공개표 파일로 일정을 대조합니다.')
                  } catch {
                    notify('파일 형식을 확인하세요. 기존 자료를 유지합니다.')
                  }
                }}
              />
            </label>
            <a href={site} target="_blank" rel="noreferrer">
              KIT 원문 <ExternalLink size={13} />
            </a>
          </div>
        </div>
        <div className="wSource">
          <div className="flex wrap">
            <b>
              <CloudSun /> 광양항 인근
            </b>
            <small>
              {weather
                ? (loaded ? 'API 모델값 ' : '저장 모델값 ') + display(weather.current.time)
                : '현재 자료 없음'}
            </small>
          </div>
          <div className="wWeather">
            {weather ? (
              <>
                <b>{weather.current.temp}°C</b>
                <span>
                  바람 {weather.current.wind} m/s
                  <br />
                  강수 {weather.current.rain} mm
                </span>
              </>
            ) : (
              <b>기상 확인 필요</b>
            )}
          </div>
          <p>
            <b>12/22 02시 · {data ? '시간별 모델값' : '가상 기상 예시'}</b>
            <br />
            {ref.temp}°C · {ref.wind} m/s · 강수 {ref.rain} mm
          </p>
          <small>
            {ref.rain > 0
              ? '강수 예보가 있어 교대 이동 경로를 확인하세요.'
              : '교대 전 부두의 바람과 이동 경로를 확인하세요.'}{' '}
            기상은 피로 점수에 합산하지 않습니다.
          </small>
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
            Open-Meteo · CC BY 4.0 <ExternalLink size={13} />
          </a>
        </div>
      </div>
      <small>
        {error && <strong role="alert">{error}　</strong>}
        {!remote
          ? '파일·정적 화면에서는 저장본 또는 가상 예시를 사용합니다. '
          : '로컬 실행기는 선석표를 최대 5분간 보관합니다. '}
        공개 선박명과 가상 근로자를 연결해 저장하지 않습니다.
      </small>
    </section>
  )
}
