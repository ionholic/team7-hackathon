import { useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, RefreshCw, Ship } from 'lucide-react'
import { Head, useBiz } from './ui.tsx'
import { MonthlyTabs } from './Monthly.tsx'
import { useBoard } from './PortBoard.tsx'
import { initialBoard, rememberBoard } from './boardState.ts'
import { hr, stampLabel, clockAt, type DutyKind } from './portBoard.ts'
import { dayName, duties, dutyClock } from './roster.ts'
import { assignedPlan } from './monthOps.ts'
import { scheduleDates } from './kitSchedule.ts'
import './kitSchedule.css'

function useSchedule() {
  const { data } = useBiz()
  const board = useBoard(false)
  const [saved] = useState(() => initialBoard())
  const [choice, setChoice] = useState(saved.date)
  const [kind, setKind] = useState(saved.kind)
  const feed = board.snapshot?.feed
  const calls = feed?.vessels ?? []
  const dates = scheduleDates(calls)
  const date = dates.includes(choice)
    ? choice
    : (dates.find((d) => d >= choice) ?? dates.at(-1) ?? choice)
  const plan = assignedPlan(data, date, kind, calls)
  function choose(next: string, k: DutyKind) {
    setChoice(next)
    setKind(k)
    rememberBoard({ ...saved, date: next, kind: k, query: '', all: false })
  }
  return { ...board, ...plan, date, kind, dates, feed, choose }
}
type Schedule = ReturnType<typeof useSchedule>
function Source({ s }: { s: Schedule }) {
  const f = s.feed
  const age = f ? s.now - Date.parse(f.fetchedAt) : 0
  return (
    <div className="kitSource">
      {s.error && <p role="alert">{s.error}</p>}
      {f ? (
        <>
          <a href={f.url} target="_blank" rel="noreferrer">
            {f.source} ↗
          </a>
          <span>{stampLabel(f.fetchedAt)} 수집 · 한국시간</span>
          {(age > 6 * hr || age < -hr) && <b>이전 수집본 · 원문 확인 필요</b>}
        </>
      ) : s.pending ? (
        '선석표 조회 중'
      ) : (
        '표시할 선석표가 없습니다.'
      )}
    </div>
  )
}
export function KitPreview() {
  const s = useSchedule()
  const { go } = useBiz()
  return (
    <section className="card panel kitPreview">
      <div className="flex wrap">
        <h2>광양항 KIT · 입항·근무 시간표</h2>
        <button className="link" onClick={() => go('schedule')}>
          시간표 보기 <ArrowRight size={16} />
        </button>
      </div>
      {s.feed && (
        <>
          <strong>
            {dayName(s.date)} {duties[s.kind]} · {s.jobs.length}항차
          </strong>
          <div className="kitBrief">
            {s.jobs.slice(0, 3).map((j) => (
              <div key={j.v.id}>
                <small>
                  {j.v.berth}선석 · {windowLabel(j.start, j.end, s.date)}
                </small>
                <b>{j.v.name}</b>
                <span>
                  {j.task} · {j.v.boxes == null ? '물량 미제공' : j.v.boxes + '개'}
                </span>
              </div>
            ))}
          </div>
          {!s.jobs.length && <p>해당 근무 구간과 겹치는 공개 항차가 없습니다.</p>}
        </>
      )}
      <Source s={s} />
    </section>
  )
}
function bounds(start: number, end: number, base: number) {
  return {
    left: ((start - base) / (11 * hr)) * 100 + '%',
    width: ((end - start) / (11 * hr)) * 100 + '%',
  }
}
function windowLabel(start: number, end: number | null, date: string) {
  const midnight = Date.parse(date + 'T00:00+09:00') + 24 * hr
  const prefix = start >= midnight ? '익일 ' : ''
  return (
    prefix +
    clockAt(start) +
    '–' +
    (end ? (start < midnight && end >= midnight ? '익일 ' : '') + clockAt(end) : '미정')
  )
}
export function KitSchedule() {
  const s = useSchedule()
  const { go } = useBiz()
  const { date, kind, dates, feed, shift, jobs, crew } = s
  const [selected, pick] = useState('')
  const [only, filter] = useState(false)
  const index = dates.indexOf(date)
  const job = jobs.find((j) => j.v.id === selected) ?? jobs.find((j) => j.portions.length > 0) ?? jobs[0]
  const change = (date: string, kind: DutyKind) => {
    s.choose(date, kind)
    pick('')
  }
  const missing = jobs.filter((j) => !j.portions.length || j.portions.some((p) => !p.worker)).length
  const time = (a: number, b: number | null) => windowLabel(a, b, date)
  const labels = [0, 3, 6, 9, 11].map((i) => clockAt(shift.start + i * hr))
  const parts = (only && job ? [job] : jobs).flatMap((j) => j.portions.map((p) => ({ ...p, j })))
  return (
    <>
      <Head
        title="입항·근무 시간표"
        caption="광양항 KIT · 접안·출항 예정 기준 · 개인별 검수는 편성안입니다."
      >
        <button
          className="outline"
          onClick={() => {
            location.hash = 'plan?kit=' + date.slice(0, 7)
          }}
        >
          월간 일괄 배정
        </button>
        <button className="outline" onClick={() => go('port')}>
          <Ship />
          선박 현황
        </button>
        <button className="primary" disabled={s.pending} onClick={s.refresh}>
          <RefreshCw />
          {s.pending ? '조회 중' : '새로고침'}
        </button>
      </Head>
      <MonthlyTabs />
      <section className="card panel kitBoard">
        <Source s={s} />
        {feed && (
          <>
            <div className="flex wrap kitControls">
              <div className="row">
                <button
                  className="icon"
                  aria-label="이전 근무일"
                  disabled={index <= 0}
                  onClick={() => change(dates[index - 1], kind)}
                >
                  <ChevronLeft />
                </button>
                <select
                  aria-label="근무 시작일"
                  value={date}
                  onChange={(e) => change(e.target.value, kind)}
                >
                  {dates.map((d) => (
                    <option key={d} value={d}>
                      {d.slice(0, 4)}년 {dayName(d)}
                    </option>
                  ))}
                </select>
                <button
                  className="icon"
                  aria-label="다음 근무일"
                  disabled={index >= dates.length - 1}
                  onClick={() => change(dates[index + 1], kind)}
                >
                  <ChevronRight />
                </button>
              </div>
              <div className="kitKinds">
                {(['D', 'N'] as const).map((k) => (
                  <button key={k} aria-pressed={kind === k} onClick={() => change(date, k)}>
                    {duties[k]} {k === 'D' ? '07–18시' : '19–익일 06시'}
                  </button>
                ))}
              </div>
            </div>
            <div className="kitSummary">
              <div>
                <small>
                  {crew[0]?.worker.group}조 · {duties[kind]}
                </small>
                <b>{dutyClock(kind)}</b>
              </div>
              <div>
                <small>근무 중 접안 예정</small>
                <b>{jobs.length}항차</b>
              </div>
              <div>
                <small>검수 편성안</small>
                <b>
                  {jobs.length - missing}건 {missing > 0 && <em>· 확인 필요 {missing}건</em>}
                </b>
              </div>
              <div>
                <small>교대 업무량 추정</small>
                <b>{shift.grade}</b>
              </div>
            </div>
            {!job ? (
              <p role="status">
                이 근무 시간대와 겹치는 항차가 없습니다. 다른 근무일이나 교대를 선택하세요.
              </p>
            ) : (
              <>
                <div className="kitAxis" aria-hidden="true">
                  {labels.map((x) => (
                    <span key={x}>{x}</span>
                  ))}
                </div>
                <div role="group" aria-label="선박별 검수 예정 구간" className="kitRows">
                  {jobs.map((j) => (
                    <button
                      key={j.v.id}
                      className="kitJob"
                      aria-pressed={j === job}
                      onClick={() => pick(j.v.id)}
                    >
                      <span>
                        <b>{j.v.name}</b>
                        <small>
                          {j.v.voyage} · {j.v.berth}선석 · {j.v.status || '상태 미확인'}
                        </small>
                      </span>
                      <span className="kitTimeline">
                        <span>{time(j.start, j.end)}</span>
                        <span className="kitTrack">
                          {j.end ? (
                            <i style={bounds(j.start, j.end, shift.start)} />
                          ) : (
                            <i
                              className="kitPoint"
                              style={{ left: bounds(j.start, j.start, shift.start).left }}
                            />
                          )}
                        </span>
                      </span>
                      <span>
                        <b>
                          {j.task} · {j.state}
                        </b>
                        <small>
                          항차 총물량{' '}
                          {j.v.boxes == null ? '미제공' : j.v.boxes.toLocaleString('ko-KR') + '개'}
                        </small>
                      </span>
                    </button>
                  ))}
                </div>
                <article className="kitDetail" aria-live="polite">
                  <div>
                    <h3>
                      {job.v.name} · {job.v.voyage}
                    </h3>
                    <p>
                      접안 예정 {stampLabel(job.v.eta)}　출항 예정{' '}
                      {job.v.etd ? stampLabel(job.v.etd) : '미정'}
                    </p>
                    {job.v.inBoxes != null && (
                      <p>
                        IN {job.v.inBoxes}개 · OUT {job.v.outBoxes}개
                      </p>
                    )}
                  </div>
                  <div>
                    <b>
                      {job.task} · {job.v.berth}선석
                    </b>
                    {job.portions.length ? (
                      job.portions.map((p) => (
                        <p key={p.start}>
                          {time(p.start, p.end)}　{p.worker?.name ?? '담당자 미배정'}
                        </p>
                      ))
                    ) : (
                      <p>
                        {job.state === '재검토'
                          ? '일정·휴게 변경으로 기존 배정 확인 필요'
                          : '자료 확인 전까지 검수 배정 보류'}
                      </p>
                    )}
                  </div>
                </article>
                <div className="flex wrap">
                  <h2>{crew[0]?.worker.group}조 검수 담당 편성안</h2>
                  <label className="row">
                    <input type="checkbox" checked={only} onChange={(e) => filter(e.target.checked)} />
                    선택한 선박 배정만
                  </label>
                </div>
                <div className="kitAxis" aria-hidden="true">
                  {labels.map((x) => (
                    <span key={x}>{x}</span>
                  ))}
                </div>
                {crew.map(({ worker, pause }) => {
                  const assigned = parts.filter((p) => p.worker === worker)
                  if (!assigned.length) return null
                  return (
                    <div key={worker.id} className="kitStaff">
                      <b>
                        {worker.name}
                        {s.priorScores.has(worker.id) && (
                          <small> 전월 {s.priorScores.get(worker.id)}점</small>
                        )}
                      </b>
                      <div className="kitTrack">
                        <i className="kitPause" style={bounds(pause, pause + hr, shift.start)} />
                        {assigned.map((p) => (
                          <i
                            key={p.start}
                            style={bounds(p.start, p.end, shift.start)}
                            className={job === p.j ? 'chosen' : ''}
                          />
                        ))}
                      </div>
                      <small>휴게 {time(pause, pause + hr)}</small>
                      <div className="kitTasks">
                        {assigned.map((p) => (
                          <button key={p.start} className="link" onClick={() => pick(p.j.v.id)}>
                            {time(p.start, p.end)} · {p.j.v.name} · {p.j.task}
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                })}
                {!parts.some((p) => p.worker) && <p>표시할 검수 배정이 없습니다.</p>}
                <div className="kitKey">
                  <span>선택 항차</span>
                  <span>다른 항차</span>
                  <span>휴게</span>
                </div>
              </>
            )}
            <small>
              공개 물량은 항차 전체 기준입니다. 접안 예정 구간과 교대가 겹치는 시간에만 검수 담당 1명을
              제안하며, 휴게와 중복 배정을 제외합니다. 실제 작업 지시·투입 인원·작업 실적은 공개 자료에
              포함되지 않습니다.
            </small>
          </>
        )}
      </section>
    </>
  )
}
