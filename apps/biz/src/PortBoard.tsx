import {groupOn} from './rotation.ts'
import { PortEvidence } from './PortEvidence.tsx'
import { useEffect, useState } from 'react'
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Eye,
  MoonStar,
  RefreshCw,
  Search,
  Sun,
  Wind,
  ExternalLink,
} from 'lucide-react'
import { useBiz } from './ui.tsx'
import { dayName, rosterMonths, workers } from './roster.ts'
import { initialBoard, rememberBoard, passWatch } from './boardState.ts'
import { overview } from './rosterSupport.ts'
import { openWatchRoster } from './RosterView.tsx'
import { offsetDate } from './operations.ts'
import { Port } from './Port.tsx'
import {
  clockAt,
  estimate,
  hr,
  kitURL,
  kmaURL,
  graphURL,
  countLabel,
  rateLabel,
  rangeLabel,
  watchInfo,
  meteoURL,
  parseHourly,
  parseSnapshot,
  stampLabel,
  workDate,
  type DutyKind,
  type Estimate,
  type Forecast,
  type Snapshot,
} from './portBoard.ts'
import './portBoard.css'

function readCache(): Snapshot | null {
  try {
    return parseSnapshot(JSON.parse(localStorage.getItem('kit.public.1') || 'null'))
  } catch {
    return null
  }
}
export function useBoard(weather = true) {
  const [revision, reload] = useState(0),
    [pending, busy] = useState(true)
  const [snapshot, save] = useState(readCache),
    [hours, forecast] = useState<Forecast[]>([])
  const [error, warn] = useState(''),
    [now, tick] = useState(Date.now)
  useEffect(() => {
    const job = new AbortController()
    const get = async (path: string) => {
      const r = await fetch(path, {
        cache: 'no-store',
        credentials: 'omit',
        signal: AbortSignal.any([job.signal, AbortSignal.timeout(12000)]),
      })
      if (!r.ok) throw Error(String(r.status))
      return r.json()
    }
    busy(true)
    warn('')
    const data = get('./port.json')
      .then(parseSnapshot)
      .then((next) => {
        if (job.signal.aborted) return
        save(next)
        try {
          localStorage.setItem('kit.public.1', JSON.stringify(next))
        } catch {
          /* optional */
        }
      })
      .catch(() => {
        if (!job.signal.aborted) warn('선석표를 갱신하지 못했습니다. 저장된 내역과 원문을 확인하세요.')
      })
    const wx =
      weather &&
      get(meteoURL)
        .then(parseHourly)
        .then((h) => {
          if (!job.signal.aborted) forecast(h)
        })
        .catch(() => {
          if (!job.signal.aborted) forecast([])
        })
    Promise.all([data, wx]).then(() => {
      if (!job.signal.aborted) {
        busy(false)
        tick(Date.now())
      }
    })
    const id = setInterval(() => reload((i) => i + 1), 15 * 60000)
    return () => {
      job.abort()
      clearInterval(id)
    }
  }, [revision, weather])
  return { pending, snapshot, hours, error, now, refresh: () => reload((x) => x + 1) }
}

const label = (type: DutyKind) => (type === 'D' ? '주간' : '야간')
const display = (n: number | null | undefined, u: string) => (n == null ? '미제공' : n + u)
function ShiftCard({
  s,
  selected,
  max,
  select,
}: {
  s: Estimate
  selected: boolean
  max: number
  select: () => void
}) {
  const night = s.type === 'N',
    wx = s.forecast
  return (
    <button
      type="button"
      className={'pwShift ' + s.type}
      onClick={select}
      aria-pressed={selected}
      aria-label={label(s.type) + ' 근무 보기'}
    >
      <span className="pwBetween">
        <span className="pwLabel">
          {night ? <MoonStar /> : <Sun />} {label(s.type)}{' '}
          <small>{night ? '19:00 – 익일 06:00' : '07:00 – 18:00'}</small>
        </span>
        <span className="pwGrade" data-grade={s.grade}>
          {s.grade}
        </span>
      </span>
      <span className="pwNumbers">
        <strong>
          {s.calls.length}
          <em>척</em>
        </strong>
        <span>
          평균 동시 접안 <b>{s.grade === '확인 필요' ? '미확정' : countLabel(s.avg)}</b>
        </span>
        <span>{s.perHour === null ? '물량 미확정' : '시간당 약 ' + rateLabel(s.perHour)}</span>
      </span>
      <span className="pwBasis">{s.gradeBasis}</span>
      <span className="pwBars" aria-hidden="true">
        {s.grid.map((h) => (
          <span
            key={h.at}
            data-peak={s.peaks.some((p) => h.at >= p.start && h.at < p.end)}
            title={clockAt(h.at) + ' · 평균 ' + countLabel(h.value) + ' ' + h.flags.join(' ')}
          >
            <i style={{ height: h.value ? Math.max(4, (h.value / max) * 100) + '%' : '0%' }} />
            {!!h.flags.length && <u />}
          </span>
        ))}
      </span>
      <span className="pwTicks">
        {[0, 3, 6, 9, 11].map((h) => (
          <span key={h}>{clockAt(s.start + hr * h).slice(0, 2)}시</span>
        ))}
      </span>
      <span className="pwWx">
        {wx.length === 11 ? (
          <>
            <span>
              {Math.min(...wx.map((p) => p.temp))}~{Math.max(...wx.map((p) => p.temp))}°C
            </span>
            <span>
              <Wind size={15} /> 최대 {Math.max(...wx.map((p) => p.wind))} m/s
            </span>
            <span>
              <CloudRain size={15} /> {wx.reduce((n, p) => n + p.rain, 0).toFixed(1)} mm
            </span>
          </>
        ) : (
          <span>시간별 예보 {wx.length}/11시간 제공</span>
        )}
      </span>
    </button>
  )
}
export function PortBoard() {
  const { go, data } = useBiz()
  const { snapshot, pending, hours, refresh, error, now } = useBoard()
  const [saved] = useState(() => initialBoard())
  const [choice, choose] = useState(saved.date),
    [kind, pick] = useState<DutyKind>(saved.kind)
  const [query, search] = useState(saved.query),
    [all, showAll] = useState(saved.all),
    [hourly, expand] = useState(saved.hourly)
  const base = workDate(now)
  const latest = (snapshot?.feed.vessels ?? []).reduce(
    (last, v) => {
      const day = workDate(v.etd ? Date.parse(v.etd) - 1 : Date.parse(v.eta))
      return day > last && day <= offsetDate(base, 31) ? day : last
    },
    offsetDate(base, 4),
  )
  const date = choice >= offsetDate(base, -1) && (choice <= latest || pending) ? choice : base
  useEffect(() => {
    rememberBoard({ date, kind, query, all, hourly })
  }, [date, kind, query, all, hourly])
  const feed = snapshot?.feed,
    station = snapshot?.station
  const stale =
    !!feed && (now - Date.parse(feed.fetchedAt) > 6 * hr || Date.parse(feed.fetchedAt) > now + hr)
  const old = station && now - Date.parse(station.time) > 6 * hr
  const calls = feed?.vessels || []
  const day = estimate(calls, hours, date, 'D'),
    night = estimate(calls, hours, date, 'N'),
    s = kind === 'D' ? day : night
  const max = Math.max(3, ...day.grid.concat(night.grid).map((h) => h.value))
  const [state, filterState] = useState('전체')
  const matches = (all ? calls : s.calls).filter((v) =>
    [v.name, v.voyage, v.berth].some((x) => x?.toLowerCase().includes(query.trim().toLowerCase())),
  )
  const rows = matches.filter((v) => state === '전체' || (v.status || '미확인') === state)
  const person = rosterMonths.includes(date.slice(0, 7))
    ? workers.find((p) => p.group === groupOn(date,kind))
    : undefined
  const change = (d: string) => {
    choose(d || base)
    showAll(false)
    filterState('전체')
    search('')
  }
  const select = (t: DutyKind) => {
    pick(t)
    showAll(false)
    filterState('전체')
    search('')
  }
  const info = watchInfo(s, date, feed?.fetchedAt || '')
  const status = person ? overview(data.roster || {}, date, person.group, info) : null
  const open = () => {
    if (!person || !status) {
      go('guide')
      return
    }
    rememberBoard({ date, kind, query, all, hourly })
    passWatch(info)
    openWatchRoster(go, date, status.priority.p.id)
  }
  return (
    <div className="pw">
      <div className="pwBetween pwHeader">
        <div>
          <h1>선박 현황</h1>
          <small>광양항 KIT 컨테이너 터미널 · 접안·출항 예정 · 한국 시각</small>
        </div>
        <div className="row wrap">
          <button className="outline" onClick={() => go('schedule')}>
            입항·근무 시간표
          </button>
          <button className="outline" onClick={() => go('flow')}>
            제품부두 가상 근무
          </button>
          <button className="outline" onClick={() => go('guide')}>
            <BookOpen /> 관리자 매뉴얼
          </button>
          <button className="primary" onClick={refresh} disabled={pending}>
            <RefreshCw />
            {pending ? '조회 중' : '새로고침'}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="pwWarning">
          {error}
        </p>
      )}
      {stale && (
        <p className="pwWarning">
          선석표 수집 후 6시간이 지났거나 시각이 맞지 않습니다. 저장된 계획이므로{' '}
          <a href={kitURL} target="_blank" rel="noreferrer">
            터미널 원문
          </a>
          에서 변동을 확인하세요.
        </p>
      )}
      <section className="pwStation">
        <div className="pwStationName">
          <b>광양시 {old ? '이전 관측' : '기상 관측'}</b>
          <span>
            {station
              ? stampLabel(station.time) + ' · 기상청'
              : pending
                ? '관측 조회 중'
                : '관측 자료 미제공'}
          </span>
        </div>
        {station && (
          <>
            <strong>{station.temp}°C</strong>
            <span>
              <Wind /> 풍속 <b>{display(station.wind, ' m/s')}</b>
            </span>
            <span>
              <Eye /> 시정 <b>{display(station.visibility, ' km')}</b>
            </span>
          </>
        )}
        <Port sky={station?.visibility != null && station.visibility < 1 ? 'fog' : 'clear'} />
      </section>
      <div className="pwBetween pwPeriod">
        <h2>
          {all
            ? '전체 수집 기간'
            : label(kind) + (kind === 'D' ? ' 07:00 – 18:00' : ' 19:00 – 익일 06:00')}
        </h2>
        {all ? (
          <button className="outline" onClick={() => change('')}>
            오늘 근무일 보기
          </button>
        ) : (
          <div className="pwDate">
            <button
              aria-label="이전 근무일"
              disabled={date <= offsetDate(base, -1)}
              onClick={() => change(offsetDate(date, -1))}
            >
              <ChevronLeft />
            </button>
            <button title="현재 근무일로 이동" onClick={() => change('')}>
              {dayName(date)}
              {base === date ? ' · 당일' : ''}
            </button>
            <button
              aria-label="다음 근무일"
              disabled={date >= latest}
              onClick={() => change(offsetDate(date, 1))}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      <section className="pwList card">
        <div className="pwBetween">
          <div>
            <h2>
              입출항 일정 <span>{feed ? rows.length + '척' : '—'}</span>
            </h2>
            <small>
              {feed
                ? 'KIT 수집 ' + stampLabel(feed.fetchedAt) + ' · 접안·출항 예정 시각'
                : pending
                  ? '공개 일정 조회 중'
                  : '공개 일정 미수신'}
            </small>
          </div>
          <div className="row wrap">
            <div className="pwToggle">
              {(['D', 'N', 'all'] as const).map((t) => (
                <button
                  key={t}
                  aria-pressed={t === 'all' ? all : !all && t === kind}
                  onClick={() => {
                    if (t !== 'all') return select(t)
                    filterState('전체')
                    showAll(true)
                  }}
                >
                  {t === 'all' ? '전체 일정' : label(t)}
                </button>
              ))}
            </div>
            <label className="pwSearch">
              <Search size={16} />
              <input
                type="search"
                aria-label="선박명·항차·선석 검색"
                placeholder="선박명·항차·선석"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
          </div>
        </div>
        {!all && s.calls.length > 0 && (
          <div className="shiftBrief">
            <b>
              {label(kind)} 예상 강도 · {s.grade}
            </b>
            {s.peaks.length > 0 && (
              <span>
                접안 집중 {rangeLabel(s.peaks[0])}
                {s.peaks.length > 1 ? ' 외 ' + (s.peaks.length - 1) + '구간' : ''}
              </span>
            )}
          </div>
        )}
        <div className="pwStates" role="group" aria-label="수집 시 상태 필터">
          {['전체', '접안 중', '예정', '출항 완료', '미확인'].map((key) => {
            const count =
              key === '전체'
                ? matches.length
                : matches.filter((v) => (v.status || '미확인') === key).length
            if (key === '미확인' && !count && state !== key) return null
            return (
              <button key={key} aria-pressed={state === key} onClick={() => filterState(key)}>
                {key}
                <strong>{feed ? count : '—'}</strong>
              </button>
            )
          })}
        </div>
        <div className="pwRows" tabIndex={0} role="region" aria-label="입출항 일정 목록">
          <div className="pwLine pwLabels">
            <span>선박명 / 항차</span>
            <span>선석</span>
            <span>접안 예정</span>
            <span>출항 예정</span>
            <span>총물량</span>
            <span>수집 시 상태</span>
          </div>
          {rows.map((v) => (
            <div className="pwLine" key={v.id}>
              <span>
                <b>{v.name}</b>
                <small>{v.voyage}</small>
              </span>
              <span>
                <em>선석 </em>
                {v.berth}
              </span>
              <span>
                <em>접안 예정 </em>
                {stampLabel(v.eta)}
              </span>
              <span>
                <em>출항 예정 </em>
                {v.etd ? stampLabel(v.etd) : '미정'}
              </span>
              <span>
                <em>총물량 </em>
                {v.boxes ? v.boxes.toLocaleString() + '개' : '미확정'}
              </span>
              <span className="shipState">
                <b data-state={v.status || '미확인'}>{v.status || '미확인'}</b>
              </span>
            </div>
          ))}
        </div>
        {!rows.length && (
          <p className="pwEmpty">
            {pending
              ? '조회 중…'
              : !feed
                ? '공개 일정을 받지 못했습니다. 새로고침하거나 KIT 선석표를 확인하세요.'
                : query || state !== '전체'
                  ? '조건에 맞는 선박이 없습니다.'
                  : '이 구간의 공개 일정이 없습니다.'}
            <button
              className="link"
              onClick={() => {
                filterState('전체')
                search('')
                showAll(true)
              }}
            >
              전체 일정 보기
            </button>
          </p>
        )}
        <small>
          접안은 배가 부두에 닿는 시점입니다. 총물량은 항차 전체의 반입·반출 합계입니다. 상태는 터미널
          게시 기준이며 선박 위치를 실시간 추적하지 않습니다.
        </small>
      </section>
      <h2>{dayName(date)} · 주야간 예상 업무 강도</h2>
      <div className="pwPair">
        {[day, night].map((x) => (
          <ShiftCard
            key={x.type}
            s={x}
            max={max}
            selected={x.type === kind}
            select={() => select(x.type)}
          />
        ))}
      </div>
      <div className="pwBetween pwLegend">
        <small>
          막대는 시간당 평균 접안 척수 · 짙은 선은 집중 시간 · <i /> 기상 확인 구간 · 근무 중 예보
        </small>
        <details>
          <summary>추정 기준</summary>
          <p>
            KIT 공개 일정은 컨테이너 터미널의 계획입니다. 제품부두의 입항 기록과 별개이며, 근무표는
            가상입니다. 휴게 교대 확인 인원은 집중·기상 구간에 휴게가 예정된 검수원 중 지원자나 결과가
            기록되지 않은 인원입니다. 11시간 동안 선박별 접안 예정 시간이 겹친 만큼 더해 11로 나눕니다.
            평균 2척 이상은 높음, 1척 이상은 보통입니다. 모든 항차의 물량이 있으면 각 선박의 물량을 접안
            시간에 비례해 나눕니다. 시간당 90개 초과는 높음, 50개 초과는 최소 보통입니다. 물량 0은
            미확정으로 보고 시간만 사용합니다.
          </p>
          <p>
            선박이 없거나 출항 시각이 빠지면 확인 필요로 표시합니다. 접안 중 시간당 비 1mm 이상, 바람
            10m/s 이상, 기온 33°C 이상, 시정 1km 미만은 재확인 표시만 합니다. 모두 MVP 가정입니다. 개인
            피로와 작업 중지 여부는 판단하지 않습니다.
          </p>
        </details>
      </div>
      <section className="pwFocus pwBetween" aria-live="polite">
        <div>
          <h3>
            {label(kind)} ·{' '}
            {s.peaks.length
              ? '접안 집중 ' + s.peaks.map(rangeLabel).join(' / ')
              : '접안 일정을 확인하세요'}
          </h3>
          {s.peaks.length > 0 ? (
            <p>
              시간당 최대 평균 {countLabel(s.peak.value)} ·{' '}
              {s.peaks.length > 1 ? '긴 구간부터 표시 · ' : ''}휴게와 겹치면 호출 담당을 확인하세요.
            </p>
          ) : (
            <p>조회 가능한 접안 시간이 부족합니다. 터미널 원문을 확인하세요.</p>
          )}
          {!!s.weatherPeriods.length && (
            <p className="pwFlag">
              {s.weatherPeriods.map((x) => rangeLabel(x) + ' ' + x.label).join(' / ')} 예보 · 현장 재확인
            </p>
          )}
          {status && (
            <div className="pwStatus">
              <b>가상 {person?.group}조</b>
              <span>집중·기상 구간에 교대 확인 필요 {status.gaps.length}명</span>
              {!!(status.unconfirmed.length + status.waiting.length) && (
                <span>
                  수신 대기 {status.unconfirmed.length}명 · 인계 확인 {status.waiting.length}명
                </span>
              )}
              {!!status.done.length && (
                <span>
                  기록 {status.done.length}건 · 부족 {status.short.length}건
                  {status.short.length
                    ? ' / ' + status.short.reduce((sum, x) => sum + 60 - (x.minutes ?? 0), 0) + '분'
                    : ''}
                </span>
              )}
            </div>
          )}
          {!pending && s.forecast.length < 11 && (
            <small>일부 예보를 불러오지 못했습니다. 기상 확인 표시가 제한됩니다.</small>
          )}
        </div>
        <button className="outline" onClick={open}>
          {person ? person.group + '조 휴게 편성 보기 · 예시' : '교대 방법 보기'}
          <ArrowRight />
        </button>
      </section>
      <details className="pwHourly" open={hourly} onToggle={(e) => expand(e.currentTarget.open)}>
        <summary>{label(kind)} 시간별 접안·날씨 보기</summary>
        <div>
          {s.grid.map((h) => (
            <div key={h.at}>
              <b>{clockAt(h.at)}</b>
              <span>{countLabel(h.value)}</span>
              {h.wx ? (
                <>
                  <span>{h.wx.temp}°C</span>
                  <span>{h.wx.wind} m/s</span>
                  <span>{h.wx.rain} mm</span>
                  <span>시정 {h.wx.vis === null ? '미제공' : (h.wx.vis / 1000).toFixed(2) + ' km'}</span>
                  <b>{h.flags.join(' · ')}</b>
                </>
              ) : (
                <span>예보 미제공</span>
              )}
            </div>
          ))}
        </div>
      </details>
      <PortEvidence />
      <div className="pwSources">
        <span>선석·관측 수집 주기 약 2시간 · 예보는 조회 시 갱신</span>
        {[
          [kitURL, 'KIT 선석표'],
          [graphURL, '선박 상태'],
          [kmaURL, '기상청 광양시'],
          ['https://open-meteo.com/', 'Open-Meteo 예보 · CC BY 4.0'],
        ].map(([url, title]) => (
          <a key={url} href={url} rel="noreferrer" target="_blank">
            {title} <ExternalLink size={12} />
          </a>
        ))}
      </div>
    </div>
  )
}
