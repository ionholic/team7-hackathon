import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight, ChevronRight, ChevronLeft, CloudSun, Ship } from 'lucide-react'
import { teams, burden, num, pct, person, time, type Entry } from './model.ts'
import { compact, segments, type Call } from './operations.ts'
import {
  eased,
  escalated,
  gradeFlow,
  gradeName,
  gradeTasks,
  highActual,
  months,
  monthSummary,
  plannedTask,
  type Summary,
} from './monthly.ts'
import { Head, MonthSelect, Persona, Rule, useBiz } from './ui.tsx'

export function MonthlyTabs() {
  const { page, go } = useBiz()
  return (
    <div className="monthlyTabs" role="navigation" aria-label="대시보드 보기">
      {(
        [
          ['home', '월간 요약'],
          ['schedule', '입항·근무 시간표'],
          ['intensity', '작업 강도 근거'],
        ] as const
      ).map(([k, t]) => (
        <button key={k} aria-current={page === k ? 'page' : undefined} onClick={() => go(k)}>
          {t}
        </button>
      ))}
    </div>
  )
}
export function MonthlyNumbers() {
  const { month, data, changeMonth } = useBiz()
  const periods = months(data.edits)
  const specs = [
    {
      label: '검수 항차',
      v: (s: Summary) => s.calls,
      detail: (s: Summary) => '지연 ' + s.delayed + '건',
      unit: '건',
      color: 'teal',
    },
    {
      label: '야간 근무',
      v: (s: Summary) => s.r.size,
      detail: (s: Summary) => '실제 고강도 ' + s.flow.after + '건',
      unit: '건',
      color: 'violet',
    },
    {
      label: '피로 2점 이상 상승',
      v: (s: Summary) => (s.r.survey ? (100 * s.r.survey.up) / s.r.survey.pairs : undefined),
      detail: (s: Summary) => (s.r.survey ? s.r.survey.up + ' / ' + s.r.survey.pairs + '건' : '보류'),
      unit: '%',
      color: 'blue',
    },
    {
      label: '휴게 누락률',
      v: (s: Summary) => (100 * s.r.lost) / s.r.size,
      detail: (s: Summary) => s.r.lost + ' / ' + s.r.size + '건',
      unit: '%',
      color: 'orange',
    },
  ]
  return (
    <section className="metrics pairedKpis" aria-label="4월과 5월 비교">
      {specs.map(({ label, v, detail, unit, color }) => {
        const [a, b] = periods.map(v)
        const delta = a == null || b == null ? null : Number((b - a).toFixed(1))
        const max = unit === '%' ? 100 : Math.max(a || 0, b || 0, 1)
        return (
          <article key={label} className={'card monthKpi ' + color}>
            <div className="flex wrap">
              <b>{label}</b>
              {delta !== null && (
                <small
                  className={unit === '%' && delta < 0 ? 'improved' : ''}
                  title="5월과 4월의 차이 · 원자료에서 계산 후 반올림"
                >
                  {' '}
                  {delta > 0 ? '+' : ''}
                  {num(delta)}
                  {unit === '%' ? '%p' : unit}
                </small>
              )}
            </div>
            <div className="monthDuo">
              {periods.map((s) => (
                <button
                  key={s.month}
                  onClick={() => changeMonth(s.month)}
                  aria-label={
                    s.month +
                    '월 ' +
                    label +
                    ' ' +
                    (v(s) == null ? '보류' : num(v(s)!) + unit) +
                    ' ' +
                    detail(s)
                  }
                  aria-pressed={month === s.month}
                  className={month === s.month ? 'chosen' : ''}
                >
                  <small>{s.month}월</small>
                  <strong>
                    {v(s) == null ? '보류' : num(v(s)!)}
                    <em>{v(s) != null && unit}</em>
                  </strong>
                  <span>
                    <i style={{ width: (100 * (v(s) ?? 0)) / max + '%' }} />
                  </span>
                  <small>{detail(s)}</small>
                </button>
              ))}
            </div>
          </article>
        )
      })}
    </section>
  )
}

export function DateChart({
  summary,
  choose,
  selected,
}: {
  summary: Summary
  choose: (d: number) => void
  selected?: number
}) {
  const { days, month } = summary
  const rail = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = rail.current
    const el = root?.querySelector<HTMLButtonElement>('button[aria-pressed=true]')
    if (root && el) root.scrollLeft = el.offsetLeft - root.clientWidth / 2 + el.offsetWidth / 2
  }, [month, selected])
  return (
    <div className="dateChart">
      <div className="chartKey">
        <b>입항 지연</b>
        <small>항차 수</small>
        <b>실제 고강도</b>
        <small>근무 수</small>
      </div>
      <div className="dateCells" ref={rail}>
        {days.map((d) => {
          const label =
            month +
            '월 ' +
            d.day +
            '일 · 입항 지연 ' +
            d.late +
            '/' +
            d.voyages.length +
            '항차 · 실제 고강도 ' +
            d.high +
            '/' +
            d.shifts.length +
            '건'
          return (
            <button
              key={d.day}
              title={label}
              aria-label={label}
              aria-pressed={d.day === selected}
              onClick={() => choose(d.day)}
            >
              <span>
                <i style={{ height: (100 * d.late) / 3 + '%' }} />
                {d.late}
              </span>
              <span>
                <i style={{ height: (100 * d.high) / 6 + '%' }} />
                {d.high}
              </span>
              <b>{d.day}</b>
            </button>
          )
        })}
      </div>
    </div>
  )
}
export function DayPreview() {
  const { logs, month, data, go, setNight, night } = useBiz()
  const summary = monthSummary(month, data.edits)
  const { minutes } = summary
  function choose(day: number) {
    setNight(day)
    go('sample-schedule')
  }
  return (
    <section className="card panel dailyPreview">
      <div className="flex wrap">
        <h2>{month}월 입항과 작업 강도</h2>
        <button className="link" onClick={() => choose(night)}>
          시간표 보기 <ChevronRight />
        </button>
      </div>
      <div className="miniStats">
        <span>
          지연{' '}
          <b>
            {summary.delayed} / {summary.calls}항차
          </b>
        </span>
        <span>
          실제 강도 4–5점{' '}
          <b>
            {summary.flow.after} / {logs.length}건
          </b>
        </span>
        <span>
          06시 이후 퇴근 <b>{summary.extended}건</b>
        </span>
        <span>
          근무당 실작업 <b>{compact(Math.round(minutes.active / logs.length))}</b>
        </span>
      </div>
      <DateChart summary={summary} choose={choose} />
      <div className="flex wrap chartNote">
        <small>근무 시작일 기준 · 날짜를 선택하면 선박과 검수원 배정이 열립니다.</small>
        <button className="link" onClick={() => go('intensity')}>
          예상 {summary.flow.before}건 → 실제 {summary.flow.after}건 근거 <ArrowRight />
        </button>
      </div>
    </section>
  )
}
const from = 16 * 60,
  until = 32 * 60
const left = (m: number) => (100 * (m - from)) / (until - from) + '%'
const rangeStyle = (a: number, b: number) => ({
  left: left(a),
  width: (100 * (b - a)) / (until - from) + '%',
})
type Voyage = Call & { count: number }
function VoyageLine({ v, selected, choose }: { v: Voyage; selected: boolean; choose: () => void }) {
  const slip = v.arrival - v.eta
  return (
    <button className="opLine opShip" aria-pressed={selected} onClick={choose}>
      <span className="opWho">
        <b>{v.ship}</b>
        <small>
          {v.code} · {v.berthName} · {v.kind}
        </small>
      </span>
      <span className="opLane">
        <i className="transit" style={rangeStyle(v.arrival, v.departure)} />
        <i className="inspection" style={rangeStyle(v.start, v.finish)}>
          {time(v.start)}–{time(v.finish)}
        </i>
        {slip !== 0 && (
          <i className="etaMark" title={'예정 입항 ' + time(v.eta)} style={{ left: left(v.eta) }} />
        )}
        <i className="arrivalMark" style={{ left: left(v.arrival) }} title={'입항 ' + time(v.arrival)} />
        <i
          className="leaveMark"
          style={{ left: left(v.departure) }}
          title={'출항 ' + time(v.departure)}
        />
      </span>
      <span className="opEnd">
        <b className={slip > 0 ? 'warn' : ''}>
          {slip === 0 ? '정시' : Math.abs(slip) + (slip > 0 ? '분 지연' : '분 조기')}
        </b>
        <small>{v.count}명 배정</small>
      </span>
    </button>
  )
}
function VoyageDetail({ v }: { v: Voyage }) {
  return (
    <div className="selectedVoyage">
      <div>
        <b>
          <Ship size={16} /> {v.ship}
        </b>
        <small>
          {v.id} · {v.count}명 검수
        </small>
      </div>
      {(
        [
          ['입항', v.eta, v.arrival],
          ['접안', v.plannedBerth, v.berth],
          ['검수 시작', v.planned, v.start],
          ['검수 종료', v.plannedEnd, v.finish],
          ['출항', v.etd, v.departure],
        ] as const
      ).map(([k, plan, t]) => (
        <div key={k}>
          <small>
            {k}
            {t >= 1440 ? ' ⁺¹' : ''}
          </small>
          <b className={t > plan ? 'warn' : ''}>{time(t)}</b>
          <small>{t === plan ? '예정대로' : '예정 ' + time(plan)}</small>
        </div>
      ))}
    </div>
  )
}
function HoursComparison() {
  const { data } = useBiz()
  const pair = months(data.edits)
  const max = Math.max(
    ...pair.map((s) => Object.values(s.minutes).reduce((a, b) => a + b, 0) / s.r.size),
  )
  return (
    <section className="card panel monthlyHours">
      <div className="flex wrap">
        <h2>근무 1건당 시간 구성</h2>
        <small>야간 근무 평균 · 분 단위 반올림</small>
      </div>
      {pair.map((s) => {
        const parts = [
          ['실작업', s.minutes.active],
          ['대기', s.minutes.wait],
          ['휴게', s.minutes.rest],
        ] as const
        return (
          <div key={s.month} className="hoursCompare">
            <b>{s.month}월</b>
            <div>
              <div className="hoursBands">
                {parts.map(([k, n]) => (
                  <span key={k} style={{ width: (100 * n) / s.r.size / max + '%' }} />
                ))}
              </div>
              <div className="hoursCaption">
                {parts.map(([k, n]) => (
                  <span key={k}>
                    {k} <b>{compact(Math.round(n / s.r.size))}</b>
                  </span>
                ))}
              </div>
            </div>
            <div>
              <b>
                06시 이후 퇴근 {s.extended} / {s.r.size}건
              </b>
              <small>총 추가 대기 {compact(s.extra)} · 인원 합산</small>
            </div>
          </div>
        )
      })}
      <Rule>
        선박이 예정 시각을 넘긴 경우를 입항 지연으로 셉니다. 두 번째 배가 30분 넘게 늦으면 초과분만큼 각
        검수원의 대기가 늘어납니다.
      </Rule>
    </section>
  )
}
export function SampleScheduleBoard() {
  const { month, data, night, setNight, show, go } = useBiz()
  const summary = monthSummary(month, data.edits)
  const { days } = summary
  const d = days[night - 1] ?? days[0]
  const [picked, select] = useState('')
  const v =
    d.voyages.find((v) => v.id === picked) ??
    d.voyages.find((v) => v.start > v.planned) ??
    d.voyages.find((v) => v.arrival > v.eta) ??
    d.voyages[0]
  const [only, filter] = useState(false)
  const [expanded, expand] = useState(false)
  const { sky } = d.shifts[0]
  const isOn = (s: (typeof d.shifts)[number]) => s.first === v.id || s.last === v.id
  const onDuty = d.shifts.filter((s) => !only || isOn(s))
  const loss = onDuty.filter((s) => !s.rest).length
  const day = (n: number) => {
    setNight(n)
    select('')
  }
  return (
    <>
      <Head
        title="가상 데이터 · 월간 시간표"
        caption="야간 근무 시작일 기준 · 한국시간 · ⁺¹은 다음 날입니다."
      >
        <MonthSelect />
        <button className="outline" onClick={() => go('data')}>
          항차 원본
        </button>
      </Head>
      <MonthlyTabs />
      <section className="card panel scheduleBoard">
        {expanded && (
          <>
            <div className="flex wrap">
              <h2>{month}월 항차와 야간 근무</h2>
              <small>
                지연 {summary.delayed}/{summary.calls}항차 · 검수원 {summary.r.workers}명
              </small>
            </div>
            <DateChart summary={summary} selected={d.day} choose={day} />
          </>
        )}
        <div className="flex wrap dayStepper">
          <div className="row">
            <button
              className="icon"
              aria-label="전날"
              disabled={d.day === 1}
              onClick={() => day(d.day - 1)}
            >
              <ChevronLeft />
            </button>
            <select aria-label="야간 근무일" value={d.day} onChange={(e) => day(+e.target.value)}>
              {days.map((a) => (
                <option key={a.day} value={a.day}>
                  {month}월 {a.day}일 · {person(a.shifts[0].e.staff).team}조
                </option>
              ))}
            </select>
            <button
              className="icon"
              aria-label="다음 날"
              disabled={d.day === days.length}
              onClick={() => day(d.day + 1)}
            >
              <ChevronRight />
            </button>
          </div>
          <button className="link" aria-expanded={expanded} onClick={() => expand(!expanded)}>
            {expanded ? '월간 분포 닫기' : '월간 분포 보기'}
          </button>
          <small className="row">
            <CloudSun size={17} /> {sky.name}　{sky.temp}°C · 시정 {sky.visibility} km · 풍속 {sky.speed}{' '}
            m/s · 강수 {sky.rain} mm/h
          </small>
        </div>
        <div className="delayFinding">
          <b>
            {d.voyages.length}항차 · {d.shifts.length}명
          </b>
          {d.shifts[0].end > 1800 ? (
            <span>
              두 번째 선박 입항 {d.shifts[0].end - 1800 + 30}분 지연 → 여유 30분 사용 →{' '}
              <b>
                대기 {d.shifts[0].end - 1800}분 추가 · {time(d.shifts[0].end)} 퇴근
              </b>
            </span>
          ) : (
            <span>준비 여유 안에 검수 시작 · 익일 06:00 퇴근</span>
          )}
          <button
            className="link"
            onClick={() =>
              day(d.shifts[0].end > 1800 ? 2 : (days.find((t) => t.shifts[0].end > 1800)?.day ?? 2))
            }
          >
            {d.shifts[0].end > 1800 ? '정시 퇴근 예시' : '퇴근이 늦어진 날'} <ArrowRight size={15} />
          </button>
        </div>
        <div className="flowKey">
          <span>● 입항　○ 출항</span>
          <span>┊ 예정 입항</span>
          <span>검수</span>
          <span>호출 대기</span>
          <span>휴게</span>
          <small className="slideHint">좌우로 이동 ↔</small>
        </div>
        <div className="opScroll" tabIndex={0} aria-label="선박 및 개인별 근무 타임라인">
          <div className="opGrid">
            <div className="opLine opScale">
              <b>선박 / 검수원</b>
              <div className="opLane">
                {[16, 19, 22, 24, 26, 28, 30, 32].map((t) => (
                  <i key={t} style={{ left: left(t * 60) }}>
                    {time(t * 60)}
                  </i>
                ))}
              </div>
              <b>입항 / 강도</b>
            </div>
            {d.voyages.map((s) => (
              <VoyageLine key={s.id} v={s} selected={s === v} choose={() => select(s.id)} />
            ))}
            <div className="opGap" />
            {onDuty.map((s) => {
              const p = person(s.e.staff)
              return (
                <button
                  key={s.e.id}
                  className={'opLine opStaff ' + (isOn(s) ? 'isOn' : '')}
                  onClick={() => show({ kind: 'log', id: s.e.id })}
                  aria-label={
                    p.name + ' 근무 기록 · 강도 ' + s.e.actual + '점 · 휴게 ' + compact(s.rest)
                  }
                >
                  <span className="opWho">
                    <b>
                      {p.name}
                      <em className="tinyGrade"> · {s.e.actual}점</em>
                    </b>
                    <small>{s.rest ? '실작업 ' + compact(s.e.first + s.e.last) : '휴게 누락'}</small>
                  </span>
                  <span className="opLane">
                    {segments(s.e.first, s.end - s.e.last, s.rest).map((part, i) => (
                      <i
                        key={i}
                        className={'part ' + part.type}
                        title={part.title + ' ' + time(part.start) + '–' + time(part.end)}
                        style={rangeStyle(part.start, part.end)}
                      >
                        {['work', 'bulk'].includes(part.type)
                          ? (part.type === 'work' ? s.first : s.last).slice(0, 4)
                          : part.type === 'pause' || part.end - part.start < 70
                            ? ''
                            : s.rest
                              ? '대기'
                              : '휴게 누락'}
                      </i>
                    ))}
                  </span>
                  <span className="opEnd">
                    <b className={highActual(s.e) ? 'strongJob' : ''}>
                      {s.e.expected} → {s.e.actual}점
                    </b>
                    <small className={!s.rest ? 'warn' : ''}>
                      {!s.rest ? '휴게 누락' : '휴게 ' + compact(s.rest)}
                    </small>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
        <div className="flex wrap laneEnd">
          <b>
            표시 {onDuty.length}명 · 휴게 누락 {loss}건
          </b>
          <label className="row">
            <input type="checkbox" checked={only} onChange={(ev) => filter(ev.target.checked)} />
            선택한 선박 배정만
          </label>
        </div>
        <VoyageDetail v={v} />
        <Rule>
          선박은 마지막 검수원의 작업이 끝날 때까지 표시합니다. 이름을 선택하면 예상 → 실제 강도와 작업
          기록을 확인할 수 있습니다.
        </Rule>
        <div className="flex wrap boardNote">
          <small>
            {v.arrival > v.eta ? '예정보다 ' + (v.arrival - v.eta) + '분 늦게 들어왔습니다. ' : ''}
            {v.start === v.planned
              ? '준비 여유 안에 접안과 준비를 마쳐 검수를 제시간에 시작했습니다.'
              : '검수 시작 시각이 바뀌었습니다.'}
          </small>
          <button className="link" onClick={() => go('lab')}>
            4월 2일 지연 실험 <ArrowUpRight />
          </button>
        </div>
      </section>
      <HoursComparison />
    </>
  )
}

export function WorkEvidence({ e }: { e: Entry }) {
  return (
    <div className="jobEvidence">
      <div className="flex wrap">
        <b>
          대표 작업 · {gradeName(e.actual)} {e.actual}점
        </b>
        <small>
          예상 {e.expected} → 실제 {e.actual}점
        </small>
      </div>
      <p>
        {plannedTask(e)} · {compact(e.first)} × {e.actual}점 + 다음 검수 {compact(e.last)} × 3점 ={' '}
        <b>{num(burden(e))}점·시간</b>
      </p>
      <small>현장 기록　{e.memo}</small>
    </div>
  )
}
export function Intensity() {
  const { month, logs, go, show } = useBiz()
  const [selection, pick] = useState('added')
  const [team, pickTeam] = useState('')
  const [page, turn] = useState(0)
  const sample = logs.filter((e) => !team || person(e.staff).team === team)
  const f = gradeFlow(sample)
  const buckets = [
    { key: 'before', name: '예상 고강도', value: f.before, fn: (e: Entry) => e.expected >= 4 },
    { key: 'added', name: '보통 → 고강도', value: f.added, fn: escalated },
    { key: 'removed', name: '고강도 → 3점 이하', value: f.removed, fn: eased },
    { key: 'after', name: '실제 고강도', value: f.after, fn: highActual },
  ]
  const chosen = buckets.find((x) => x.key === selection)!
  const list = sample.filter(chosen.fn)
  const start = Math.min(page, Math.max(0, Math.ceil(list.length / 8) - 1)) * 8
  return (
    <>
      <Head
        title="작업 강도 근거"
        caption="첫 검수가 가장 긴 작업입니다. 이 작업의 강도 4~5점을 고강도로 분류합니다."
      >
        <select
          aria-label="강도별 근무조"
          value={team}
          onChange={(e) => {
            pickTeam(e.target.value)
            turn(0)
          }}
        >
          <option value="">전체 근무조</option>
          {teams.map((t) => (
            <option value={t} key={t}>
              {t}조
            </option>
          ))}
        </select>
        <MonthSelect />
      </Head>
      <MonthlyTabs />
      <div className="split evidenceSplit">
        <section className="card panel">
          <div className="flex wrap">
            <h2>{month}월 고강도 근무</h2>
            <small>
              실제 고강도 · 야간 {sample.length}건 중 {pct(f.after, sample.length)}%
            </small>
          </div>
          <div className="gradeWaterfall">
            {buckets.map(({ key, name, value }, i) => (
              <button
                key={key}
                aria-pressed={selection === key}
                onClick={() => {
                  pick(key)
                  turn(0)
                }}
              >
                <span>{name}</span>
                <strong>
                  {['', '+', '−', '= '][i]}
                  {value}
                  <em>건</em>
                </strong>
              </button>
            ))}
          </div>
          <h3 className="distTitle">실제 강도 분포</h3>
          <div className="gradeStack">
            {[5, 4, 3, 2, 1].map((n) => {
              const count = sample.filter((e) => e.actual === n).length
              return (
                <div key={n}>
                  <b>{n}점</b>
                  <div>
                    <span style={{ width: pct(count, sample.length) + '%' }} />
                  </div>
                  <span>{count}건</span>
                  <small>{pct(count, sample.length)}%</small>
                </div>
              )
            })}
          </div>
          <Rule>
            월간 피로 통계는 배정 당시의 예상 강도별로 집계합니다. 정정된 시간과 강도는 실제 근무 기록과
            업무 부담에 반영합니다.
          </Rule>
        </section>
        <section className="card panel gradeNotes">
          <h2>
            첫 검수 강도 기준 <small>가상 기준</small>
          </h2>
          {[5, 4, 3, 2, 1].map((n) => (
            <div key={n}>
              <b>{n}점</b>
              <span>{gradeTasks[n]}</span>
            </div>
          ))}
          <p>
            기본 3점에 개별 번호·봉인 대조 +1점, 반복 확인 +1점입니다. 물량 감소로 작업 범위가 줄면 1점을
            뺍니다. 날씨와 반복 횟수를 따로 더하지 않습니다.
          </p>
          <a href="https://pasc.co.kr/02m04" target="_blank" rel="noreferrer">
            실제 컨테이너 검수 항목 참고 <ArrowUpRight size={14} />
          </a>
        </section>
      </div>
      <section className="card panel">
        <div className="flex wrap">
          <h2>
            {chosen.name} · {list.length}건
          </h2>
          <button className="link" onClick={() => go('staff', team)}>
            검수원별 보기 <ArrowRight />
          </button>
        </div>
        <div className="evidenceList">
          {list.slice(start, start + 8).map((e) => (
            <button key={e.id} onClick={() => show({ kind: 'log', id: e.id })}>
              <Persona {...person(e.staff)} />
              <span>
                <b>
                  {month}월 {e.day}일 · {plannedTask(e)}
                </b>
                <small>{e.memo}</small>
              </span>
              <span className={'gradeBadge ' + (e.actual >= 4 ? 'high' : '')}>
                {e.expected} → {e.actual}점
              </span>
              <span>
                첫 검수 {compact(e.first)}
                <small>{num(burden(e))}점·시간 / 근무</small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
        {!list.length && <p className="empty">선택한 조건에 해당하는 근무가 없습니다.</p>}
        <div className="flex wrap historyPages">
          <small>
            {list.length ? start + 1 : 0}–{Math.min(list.length, start + 8)} / {list.length}건
          </small>
          <div className="row">
            <button className="outline" disabled={!start} onClick={() => turn(start / 8 - 1)}>
              이전
            </button>
            <button
              className="outline"
              disabled={start + 8 >= list.length}
              onClick={() => turn(start / 8 + 1)}
            >
              다음
            </button>
          </div>
        </div>
      </section>
    </>
  )
}
