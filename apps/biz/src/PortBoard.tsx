// 선박·근무 연동 화면의 시각 요소. 입항·근무 시간표와 같은 한 시간축 위에 날씨·선박·근무를 놓는다.
import { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  CloudSun,
  Coffee,
  Flame,
  Hourglass,
  LoaderCircle,
  RefreshCw,
  Ship,
  HelpCircle,
} from 'lucide-react'
import { num, time } from './model.ts'
import {
  compact,
  deltaText,
  plannedLoad,
  standByWeight,
  type Scenario,
  type Simulation,
  type Weather,
  weather as skies,
} from './operations.ts'
import { chains, factors, normal, normalRun, offDuty, slices, skyMetric } from './fatigueFactors.ts'
import {
  fogLimit,
  loadForecast,
  peak,
  skyFrom,
  windLimit,
  rainLimit,
  type Forecast,
  type Hour,
} from './liveWeather.ts'
import './portBoard.css'
import { findTrial, fromSky, recovery } from './weatherLab.ts'

const from = 16 * 60,
  until = 34 * 60
const pos = (m: number) => (100 * (Math.min(Math.max(m, from), until) - from)) / (until - from)
const at = (m: number) => ({ left: pos(m) + '%' })
const span = (a: number, b: number) => ({ left: pos(a) + '%', width: pos(b) - pos(a) + '%' })
const ticks = [16, 19, 22, 24, 27, 30, 33]
const hotLine = 30 // 시간표 배경 표시용. 예보 판정 기준(heatLimit)과는 별도.

export function skyHours(s: Simulation, forecast: Forecast | null): Hour[] {
  if (forecast) return forecast.hours.filter((h) => h.at >= from && h.at < until)
  return Array.from({ length: (until - from) / 60 }, (_, i) => ({
    at: from + i * 60,
    wind: s.sky.speed,
    gust: s.sky.speed,
    rain: s.sky.rain,
    temp: s.sky.temp,
    visibility: s.sky.visibility,
  }))
}

type Tone = 'ok' | 'warn' | 'alert'
// 요인 카드마다 입력을 붙여 조건을 바꾸면 바로 아래 시간표가 바뀌게 한다.
export function FactorControls({
  s,
  r,
  patch,
  forecast,
  setForecast,
  cover,
  toDispatch,
}: {
  s: Scenario
  r: Simulation
  patch: (v: Partial<Scenario>) => void
  forecast: Forecast | null
  setForecast: (f: Forecast | null) => void
  cover?: string
  toDispatch: () => void
}) {
  const p = forecast ? peak(forecast.hours, 1140, r.end) : null
  const two = r.calls[1]
  const trial = findTrial(s)
  const tone = (warn: boolean, alert = false): Tone => (alert ? 'alert' : warn ? 'warn' : 'ok')
  return (
    <section className="factorTiles" aria-label="오늘 밤 피로 요인과 현장 조건">
      <div className={'factorTile ' + tone(s.sky !== 'clear')}>
        <small>
          <CloudSun size={15} /> 날씨
        </small>
        <b>{p ? '예보 최대 ' + num(p.wind) + ' m/s' : skyMetric(r.sky)}</b>
        <select
          aria-label="날씨"
          value={s.sky}
          onChange={(e) => {
            setForecast(null)
            patch(fromSky(e.target.value as Weather))
          }}
        >
          <option value="clear">맑음</option>
          <option value="wind">강풍</option>
          <option value="rain">비</option>
          <option value="fog">안개</option>
          <option value="heat">고온</option>
        </select>
        <WeatherFeed
          forecast={forecast}
          apply={(f) => {
            setForecast(f)
            patch({ sky: skyFrom(f.hours, 1140, offDuty) })
          }}
          clear={() => setForecast(null)}
        />
        <span>
          {p
            ? p.wind >= windLimit
              ? '강풍 기준 ' + windLimit + ' m/s 넘음'
              : p.rain >= rainLimit
                ? '강수 ' + num(p.rain) + ' mm/h'
                : p.visibility < fogLimit
                  ? '시정 ' + num(p.visibility) + ' km'
                  : '작업 영향 낮음'
            : trial && s.sky !== 'clear'
              ? '예시 작업 변화: ' + trial.note
              : s.sky === 'clear'
                ? '작업 영향 낮음'
                : '작업 변화는 아래에서 직접 선택'}
          {s.sky !== 'clear' && <em>날씨 자체는 점수에 더하지 않습니다.</em>}
        </span>
      </div>
      <div className={'factorTile ' + tone(r.late > 0)}>
        <small>
          <Ship size={15} /> 입출항
        </small>
        <b>{s.slip ? '벌크선 +' + s.slip + '분' : '정시 입항'}</b>
        <input
          type="range"
          aria-label="벌크선 입항 지연(분)"
          min="0"
          max="180"
          step="15"
          value={s.slip}
          onChange={(e) => patch({ slip: +e.target.value })}
        />
        <div className="rangeScale">
          <small>정시</small>
          <small>+90분</small>
          <small>+180분</small>
        </div>
        <span>
          {r.late
            ? '검수 03:00 → ' + time(two.start)
            : s.slip
              ? '준비 여유 30분 안 · 03:00 검수'
              : '03:00 검수 시작'}
        </span>
      </div>
      <div className={'factorTile ' + tone(r.end > offDuty)}>
        <small>
          <Hourglass size={15} /> 실근무 시간
        </small>
        <b>검수 {compact(r.active)}</b>
        <label className="inlineSelect">
          첫 검수
          <select value={s.first} onChange={(e) => patch({ first: +e.target.value })}>
            {Array.from({ length: 9 }, (_, i) => 240 + i * 15).map((m) => (
              <option key={m} value={m}>
                {compact(m)}
              </option>
            ))}
          </select>
        </label>
        <span>
          현장 {compact(r.duty)}
          {r.end > offDuty ? ' · 06시 이후 +' + compact(r.end - offDuty) : ' · 06:00 퇴근'}
        </span>
      </div>
      <div className={'factorTile ' + tone(r.grade > normalRun.grade)}>
        <small>
          <Flame size={15} /> 고강도
        </small>
        <b>
          {r.grade}점 × {compact(s.first)}
        </b>
        <label className="checkLine">
          <input
            type="checkbox"
            checked={s.recheck}
            onChange={(e) => patch({ recheck: e.target.checked })}
          />
          <span>화물 표식 재확인</span>
        </label>
        <span>
          {s.recheck
            ? '첫 검수 ' + normalRun.grade + '→' + r.grade + '점'
            : '번호·봉인 대조 4점 · 4점 이상이 고강도'}
        </span>
      </div>
      <div className={'factorTile ' + tone(false, !r.scheduledRest)}>
        <small>
          <Coffee size={15} /> 휴게
        </small>
        <b>{r.scheduledRest ? compact(r.rest) + ' 확보' : '확보 못 함'}</b>
        <label className="checkLine">
          <input
            type="checkbox"
            checked={s.shortage}
            onChange={(e) => patch({ shortage: e.target.checked })}
          />
          <span>02시 교대 인원 부족</span>
        </label>
        <label className="checkLine">
          <input
            type="checkbox"
            checked={!!s.split}
            onChange={(e) => patch({ split: e.target.checked })}
          />
          <span>검수 중 30분 추가 휴식</span>
        </label>
        <span>
          {cover
            ? cover + ' 교대 · 02:00–03:00'
            : r.scheduledRest
              ? '02:00–03:00' + (r.extra ? ' · 21:30 30분 추가' : '')
              : '휴게 1시간이 대기로 · '}
          {!r.scheduledRest && (
            <button className="link" onClick={toDispatch}>
              지원자 배정 ↓
            </button>
          )}
        </span>
      </div>
    </section>
  )
}

function SkyLane({ hours }: { hours: Hour[] }) {
  return (
    <span className="pvLane skyLane">
      <i
        className="limitLine"
        style={{ bottom: (windLimit / 20) * 100 + '%' }}
        title={'강풍 기준 ' + windLimit + ' m/s'}
      />
      {hours.map(
        (h) =>
          (h.visibility < fogLimit || h.temp >= hotLine) && (
            <i
              key={'band' + h.at}
              className={'skyBand ' + (h.visibility < fogLimit ? 'haze' : 'heat')}
              style={span(h.at, h.at + 60)}
            />
          ),
      )}
      {hours.map((h) => (
        <i
          key={h.at}
          className={
            'skyBar' +
            (h.wind >= windLimit ? ' windy' : '') +
            (h.rain >= rainLimit ? ' wet' : '') +
            (h.visibility < fogLimit ? ' foggy' : '') +
            (h.temp >= hotLine ? ' hot' : '')
          }
          style={{ ...span(h.at, h.at + 60), height: Math.max(6, Math.min(1, h.wind / 20) * 100) + '%' }}
          title={
            time(h.at) +
            ' 풍속 ' +
            num(h.wind) +
            ' m/s · 순간 ' +
            num(h.gust) +
            ' · 강수 ' +
            num(h.rain) +
            ' mm' +
            (Number.isFinite(h.visibility) ? ' · 시정 ' + num(h.visibility) + ' km' : '') +
            (Number.isFinite(h.temp) ? ' · ' + num(h.temp) + '°C' : '')
          }
        />
      ))}
      <i className="offLine" style={at(offDuty)} />
    </span>
  )
}

function ShipLane({ c }: { c: Simulation['calls'][number] }) {
  const moved = c.start !== c.planned
  return (
    <span className="pvLane">
      <i className="transit" style={span(c.arrival, c.departure)} />
      {moved && <i className="planGhost" style={span(c.planned, c.plannedEnd)} title="예정 검수" />}
      <i className="inspection" style={span(c.start, c.finish)}>
        {time(c.start)}–{time(c.finish)}
      </i>
      {c.arrival !== c.eta && (
        <i className="etaMark" style={at(c.eta)} title={'예정 입항 ' + time(c.eta)} />
      )}
      <i className="arrivalMark" style={at(c.arrival)} title={'입항 ' + time(c.arrival)} />
      <i className="leaveMark" style={at(c.departure)} title={'출항 ' + time(c.departure)} />
      <i className="offLine" style={at(offDuty)} />
    </span>
  )
}

function WorkLane({ r, ghost }: { r: Simulation; ghost?: boolean }) {
  return (
    <span className={'pvLane' + (ghost ? ' ghost' : '')}>
      {!ghost && r.end > offDuty && <i className="overtime" style={span(offDuty, r.end)} />}
      {r.parts.map((p) => {
        const w = p.end - p.start
        const label =
          p.type === 'work'
            ? r.calls[0].code + ' · ' + r.grade + '점'
            : p.type === 'bulk'
              ? r.calls[1].code + ' · 3점'
              : w < 40
                ? ''
                : p.type === 'pause'
                  ? '휴게'
                  : p.title !== '입항 지연 대기'
                    ? '대기'
                    : w >= 80
                      ? '지연 대기'
                      : '지연'
        return (
          <i
            key={p.title}
            className={'part ' + p.type + (p.type === 'work' ? ' g' + r.grade : '')}
            style={span(p.start, p.end)}
            title={p.title + ' ' + time(p.start) + '–' + time(p.end)}
          >
            {label}
          </i>
        )
      })}
      {!ghost && !r.scheduledRest && (
        <i className="restGap" style={span(1560, 1620)} title="휴게 공백 02:00–03:00">
          휴게 공백
        </i>
      )}
      <i className="offLine" style={at(offDuty)} />
    </span>
  )
}

export function NightBoard({
  s,
  r,
  forecast,
  cover,
  bare,
}: {
  s: Scenario
  r: Simulation
  forecast: Forecast | null
  cover?: string
  bare?: boolean
}) {
  const hours = skyHours(r, forecast)
  const duty = peak(hours, 1140, r.end)
  const sky = forecast ? skyFrom(hours, 1140, r.end) : s.sky
  const p = forecast ? peak(forecast.hours, 1140, r.end) : null
  const weather = p ? '예보 최대 ' + num(p.wind) + ' m/s' : undefined
  const rail = useRef<HTMLDivElement>(null)
  // 좁은 화면에서는 저녁 빈 구간을 건너뛰고 21시부터 보여 준다.
  useLayoutEffect(() => {
    const el = rail.current,
      lane = el?.querySelector<HTMLElement>('.pvScale .pvLane')
    if (el && lane && window.innerWidth < 700 && el.scrollWidth > el.clientWidth + 40)
      el.scrollLeft = (lane.clientWidth * pos(23 * 60)) / 100
  }, [])
  return (
    <section className={'panel card nightBoard' + (bare ? ' bare' : '')}>
      {!bare && (
        <div className="flex wrap">
          <h2>오늘 밤 근무 한눈에</h2>
          <small>
            근무 {compact(r.duty)} · 익일 {time(r.end)} 퇴근
          </small>
        </div>
      )}
      <div className="causeChains" aria-live="polite">
        {(bare ? [] : chains(s, r, { weather, cover })).map((c) => (
          <p key={c.join()}>
            {c.map((step, i) => (
              <span key={step}>
                {i > 0 && <ArrowRight size={14} aria-hidden />}
                {i === c.length - 1 ? <b>{step}</b> : step}
              </span>
            ))}
          </p>
        ))}
      </div>
      <div className="pvKey">
        <span>● 입항　○ 출항</span>
        <span>┊ 예정 입항</span>
        <span className="k planned">예정 검수</span>
        <span className="k g5">고강도 5점</span>
        <span className="k g4">4점</span>
        <span className="k bulk">3점</span>
        <span className="k wait">호출 대기</span>
        <span className="k pause">휴게</span>
        <span className="k late">06시 이후</span>
        <span className="k limit">강풍 기준 {windLimit} m/s</span>
        {hours.some((h) => h.rain >= rainLimit) && (
          <span className="k rain">비 {rainLimit} mm/h 이상</span>
        )}
        {hours.some((h) => h.visibility < fogLimit) && (
          <span className="k haze">시정 {fogLimit} km 미만</span>
        )}
        {hours.some((h) => h.temp >= hotLine) && <span className="k heat">기온 {hotLine}°C 이상</span>}
        <small className="slideHint">좌우로 이동 ↔</small>
      </div>
      <div
        ref={rail}
        className="opScroll"
        tabIndex={0}
        aria-label="날씨, 선박, 근무를 같은 시간축에 놓은 타임라인"
      >
        <div className="pvGrid">
          <div className="pvLine pvScale">
            <b>구분</b>
            <span className="pvLane">
              {ticks.map((t) => (
                <i key={t} style={at(t * 60)} className={t * 60 === offDuty ? 'offTick' : ''}>
                  {time(t * 60)}
                  {t * 60 === offDuty ? ' 퇴근' : ''}
                </i>
              ))}
            </span>
            <b>결과</b>
          </div>
          <div className="pvLine">
            <span className="pvWho">
              <b>
                <CloudSun size={15} /> 날씨
              </b>
              <small>
                {forecast
                  ? '실제 예보 · ' + forecast.date.slice(5).replace('-', '/')
                  : '가상 · 근무 내내'}
              </small>
            </span>
            <SkyLane hours={hours} />
            <span className="pvEnd">
              <b className={sky !== 'clear' ? 'warn' : ''}>
                {sky === 'rain'
                  ? '비 ' + num(duty.rain) + ' mm/h'
                  : sky === 'fog'
                    ? '시정 ' + num(duty.visibility) + ' km'
                    : sky === 'heat'
                      ? num(duty.temp) + '°C'
                      : '최대 ' + num(duty.wind) + ' m/s'}
              </b>
              <small>
                {skies[sky].name}
                {sky === 'clear' || sky === 'wind'
                  ? ' · 비 ' + num(duty.rain) + ' mm'
                  : ' · 풍속 ' + num(duty.wind) + ' m/s'}
              </small>
            </span>
          </div>
          {r.calls.map((c) => (
            <div className="pvLine" key={c.id}>
              <span className="pvWho">
                <b>{c.ship}</b>
                <small>
                  {c.code} · {c.kind} · {c.berthName}
                </small>
              </span>
              <ShipLane c={c} />
              <span className="pvEnd">
                {c.arrival > c.eta ? (
                  <b className="warn">+{c.arrival - c.eta}분 입항</b>
                ) : (
                  <b>정시 입항</b>
                )}
                <small>
                  {c.start !== c.planned ? '검수 +' + compact(c.start - c.planned) : '검수 예정대로'}
                </small>
              </span>
            </div>
          ))}
          <div className="pvGap" />
          <div className="pvLine">
            <span className="pvWho muted">
              <b>김민수 · 예정</b>
              <small>정상 입항 계획</small>
            </span>
            <WorkLane r={normalRun} ghost />
            <span className="pvEnd">
              <b>{time(normalRun.end)} 퇴근</b>
              <small>현장 {compact(normalRun.duty)}</small>
            </span>
          </div>
          <div className="pvLine isNow">
            <span className="pvWho">
              <b>김민수 · 이번 조건</b>
              <small>실작업 {compact(r.active)}</small>
            </span>
            <WorkLane r={r} />
            <span className="pvEnd">
              <b className={r.end > offDuty ? 'warn' : ''}>{time(r.end)} 퇴근</b>
              <small className={!r.scheduledRest ? 'warn' : ''}>
                {r.end > offDuty ? '+' + compact(r.end - offDuty) + ' · ' : ''}
                {r.scheduledRest ? '휴게 ' + compact(r.rest) : '휴게 없음'}
              </small>
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}

export function StackRows({ s, r }: { s: Scenario; r: Simulation }) {
  const scale = Math.max(45, Math.ceil(r.load / 5) * 5)
  const rows = [
    ['정상 기준', slices(normal, normalRun), normalRun.load],
    ['이번 조건', slices(s, r), r.load],
  ] as const
  return (
    <div className="stackRows">
      {rows.map(([name, parts, total]) => (
        <div className="stackRow" key={name}>
          <b>{name}</b>
          <span className="stackBar">
            {parts.map((x) => (
              <i
                key={x.key}
                className={x.key + (x.key === 'first' ? ' g' + x.rate : '')}
                style={{ width: (100 * x.value) / scale + '%' }}
                title={x.label + ' ' + num(x.hours) + '시간 × ' + x.rate + ' = ' + num(x.value)}
              >
                {x.value >= 3 ? num(x.value) : ''}
              </i>
            ))}
          </span>
          <strong>
            {num(total)}
            {total !== normalRun.load && (
              <small> {deltaText(Math.round((total / plannedLoad - 1) * 100))}%</small>
            )}
          </strong>
        </div>
      ))}
      <div className="stackKey">
        <span className="first g5">고강도 5점</span>
        <span className="first">4점</span>
        <span className="bulk">3점</span>
        <span className="wait">호출 대기 × {standByWeight}</span>
        <span className="plain">각 칸 = 시간 × 강도</span>
      </div>
    </div>
  )
}

export function LoadBreakdown({
  s,
  r,
  cover,
  explain,
}: {
  s: Scenario
  r: Simulation
  cover?: string
  explain: () => void
}) {
  const list = factors(s, r)
  const sleep = recovery(s, cover)
  const most = Math.max(1, ...list.map((f) => Math.abs(f.value)))
  return (
    <section className="panel card loadBreak">
      <div className="flex wrap">
        <h2>업무 부담 구성</h2>
        <button className="link" onClick={explain}>
          <HelpCircle /> 계산 기준
        </button>
      </div>
      <small className="loadLead">
        검수 시간 × 강도 + 호출 대기 × {standByWeight} · 단위 점·시간 · 시연용 가설
      </small>
      <StackRows s={s} r={r} />
      <h3 className="factorTitle">무엇이 얼마나 바꿨나요?</h3>
      <ul className="factorList">
        {list.map((f) => (
          <li key={f.key} className={f.value ? '' : 'zero'}>
            <span>
              <b>{f.label}</b>
              <small>{f.note}</small>
            </span>
            <span className="diverge">
              <i
                className={f.value < 0 ? 'minus' : 'plus'}
                style={{ width: (50 * Math.abs(f.value)) / most + '%' }}
              />
            </span>
            <strong>{f.value ? deltaText(f.value) : '0'}</strong>
          </li>
        ))}
      </ul>
      <p className={'stayNote' + (r.end > offDuty ? ' warn' : '')}>
        {r.duty === normalRun.duty ? (
          <>현장 체류 {compact(r.duty)} · 06:00 정시 퇴근. </>
        ) : (
          <>
            현장 체류 {compact(normalRun.duty)} → <b>{compact(r.duty)}</b>
            {r.end > offDuty ? ' · 06시 이후 ' + compact(r.end - offDuty) : ''}.{' '}
          </>
        )}
        근무 길이는 점·시간에 따로 더하지 않으니 위 시간표와 함께 보세요.
      </p>
      <p className={'stayNote' + (sleep.delta > 0 ? ' warn' : '')}>
        퇴근 후 다음 출근 준비 전 수면 가능 <b>{sleep.usable}</b> · {sleep.label}
        {sleep.delta > 0 ? ' · 정시 퇴근보다 ' + compact(sleep.delta) + ' 줄어듦' : ''}. 귀가·출근 준비
        각 90분 가정, 실제 수면 기록과는 구분합니다.
      </p>
    </section>
  )
}

export function WeatherFeed({
  forecast,
  apply,
  clear,
}: {
  forecast: Forecast | null
  apply: (f: Forecast) => void
  clear: () => void
}) {
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  async function load() {
    setState('loading')
    try {
      apply(await loadForecast())
      setState('idle')
    } catch {
      setState('error')
    }
  }
  if (forecast) {
    const p = peak(forecast.hours, 1140, offDuty)
    return (
      <div className="weatherFeed loaded">
        <span>
          {forecast.date.slice(5).replace('-', '/')} 밤 실제 예보 · 순간 {num(p.gust)} m/s · 비{' '}
          {num(p.rain)} mm
        </span>
        <span className="row">
          <button className="link" onClick={clear}>
            가상 날씨로
          </button>
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
            Open-Meteo ↗
          </a>
        </span>
      </div>
    )
  }
  return (
    <div className="weatherFeed">
      <button
        className="link"
        onClick={load}
        disabled={state === 'loading'}
        title="누를 때만 Open-Meteo에 광양항 좌표를 조회합니다. 인증키와 개인 정보는 보내지 않습니다."
      >
        {state === 'loading' ? <LoaderCircle className="spin" size={14} /> : <RefreshCw size={14} />}
        {state === 'error' ? '불러오지 못함 · 다시 시도' : '오늘 밤 실제 예보 불러오기'}
      </button>
    </div>
  )
}
