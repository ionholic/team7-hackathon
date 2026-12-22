import { priorMonth, duration as taskMinutes, taskFor } from './monthOps.ts'
import { MonthOps } from './MonthOps.tsx'
import './planner.css'
import { gradeTasks } from './monthly.ts'
import { SendDuty } from './SendDuty.tsx'
import { waiting, sameShift } from './exchange.ts'
import { useRef, useState } from 'react'
import {
  ArrowRight,
  CalendarCheck2,
  Check,
  ChevronRight,
  Coffee,
  FileUp,
  Plus,
  Ship,
  UserRoundCheck,
} from 'lucide-react'
import {
  candidates,
  coverOptions,
  dayNum,
  groupAt,
  iso,
  keyOf,
  monthDays,
  num,
  person,
  records,
  relief,
  report,
  staffingGap,
  trainingPlan,
  suggested,
  type Sailing,
} from './model.ts'
import { Dialog, Head, MonthSelect, Persona, Rule, SheetActions, Status, useBiz } from './ui.tsx'

const weekdays = '일월화수목금토'.split('')
const span = (s: Sailing) => s.start + ' – ' + (s.end < s.start ? '익일 ' : '') + s.end
export function Planner() {
  const { month, next, day, setDay, data, show, go } = useBiz()
  const [kit, setKit] = useState(location.hash.startsWith('#plan?kit='))
  const calendar = useRef<HTMLButtonElement>(null)
  const detail = useRef<HTMLElement>(null)
  function chooseDay(value: number, fromList = false) {
    setDay(value)
    if (fromList || window.matchMedia('(max-width: 900px)').matches) {
      detail.current?.focus({ preventScroll: true })
      detail.current?.scrollIntoView({ block: 'start' })
    }
  }
  const jobs = data.plans[next],
    actions = data.actions[next]
  const shift = jobs.filter((s) => dayNum(s.date) === day)
  const needed = shift.filter((s) => !s.confirmed).reduce((n, s) => n + s.need, 0)
  const first = new Date(2026, next - 1, 1).getDay()
  const confirmed = jobs.filter((s) => s.confirmed).length
  return (
    <>
      <Head
        title={kit ? '근무 편성 · 광양항 KIT' : next + '월 근무 편성'}
        caption={
          kit
            ? '수집 선석표 기준 · 주간과 야간 검수 편성'
            : month + '월 업무 기록을 참고해 야간 검수 인원과 휴게 지원을 배정합니다.'
        }
      >
        {!kit && <MonthSelectPlan />}
        <button className="outline" onClick={() => go('roster')}>
          <CalendarCheck2 />
          3조 2교대 근무표
        </button>
        {!kit && (
          <button className="primary" onClick={() => show({ kind: 'import' })}>
            <FileUp />
            편성용 일정 등록
          </button>
        )}
      </Head>

      <MonthOps
        key={next}
        kit={kit}
        onMode={(v) => {
          setKit(v)
          history.replaceState(null, '', v ? '#plan?kit=' : '#plan')
        }}
      />
      {!kit && (
        <>
          <div className="planGrid">
            <section className="card panel">
              <div className="flex wrap">
                <h2>2026년 {next}월</h2>
                <small>
                  배정 확정 {confirmed} / {jobs.length}건
                </small>
              </div>
              <div className="planProgress">
                <progress aria-label="월간 배정 확정률" max={jobs.length || 1} value={confirmed} />
                <b>미확정 {jobs.length - confirmed}건</b>
              </div>
              <button ref={calendar} className="selectedDay" onClick={() => chooseDay(day)}>
                <b>
                  {next}월 {day}일
                </b>
                {shift.length === 0
                  ? '일정 없음'
                  : needed
                    ? '검수 ' + needed + '명 배정 필요'
                    : '배정 완료'}
                <ChevronRight />
              </button>
              <div className="calendar">
                {weekdays.map((n) => (
                  <small key={n}>{n}</small>
                ))}
                {Array.from({ length: first }, (_, i) => (
                  <div key={'pad' + i} />
                ))}
                {Array.from({ length: monthDays(next) }, (_, i) => {
                  const date = iso(next, i + 1),
                    list = jobs.filter((j) => j.date === date)
                  const fixed = list.length > 0 && list.every((x) => x.confirmed)
                  const teams = [...new Set(list.map((x) => x.team))].join('·')
                  return (
                    <button
                      key={i}
                      aria-pressed={i + 1 === day}
                      aria-label={next + '월 ' + (i + 1) + '일'}
                      aria-description={
                        teams ? teams + '조 ' + (fixed ? '확정' : '미확정') : '일정 없음'
                      }
                      onClick={() => chooseDay(i + 1)}
                    >
                      <span>{i + 1}</span>
                      <span>{teams ? teams + '조' : '—'}</span>
                      {!!list.length && <i className={fixed ? 'fixed' : ''} />}
                      {actions.some((a) => a.date === date) && <Coffee size={13} />}
                    </button>
                  )
                })}
              </div>
              <div className="row daykey wrap">
                <i />
                미확정
                <i className="fixed" />
                확정
                <Coffee />
                휴게 지원 배정
              </div>
            </section>
            <section ref={detail} tabIndex={-1} aria-label="선택일 근무" className="card panel planDay">
              <div className="flex">
                <h2>
                  {next}월 {day}일 ({weekdays[new Date(2026, next - 1, day).getDay()]})
                </h2>
                <span className="tag blue">근무 {shift.length}건</span>
                <button
                  className="link backCalendar"
                  onClick={() => {
                    calendar.current?.focus({ preventScroll: true })
                    calendar.current?.scrollIntoView({ block: 'center' })
                  }}
                >
                  달력 보기
                </button>
              </div>
              {!shift.length && <p className="planEmpty">이날은 편성할 근무가 없습니다.</p>}
              {shift.map((s) => {
                const change = waiting(data).find((x) => sameShift(x, s))
                const a = actions.find((a) => a.key === keyOf(s))
                const gap = staffingGap(s, data)
                return (
                  <article className="job" key={keyOf(s)}>
                    <div className="flex">
                      <h3>
                        <UserRoundCheck />
                        {s.team}조 · {span(s)}
                      </h3>
                      <Status kind={s.confirmed ? '확정' : '미확정'} />
                    </div>
                    <div className="planCrew">
                      <span>검수 인원</span>
                      <strong>
                        {s.crew.length} / {s.need}명
                      </strong>
                      <span>{s.crew.map((id) => person(id).name).join(' · ') || '배정 대기'}</span>
                    </div>
                    <small>
                      {s.vessel} · {s.code} · {s.voyage}항차 · {s.berth} · {s.cargo}
                    </small>
                    <dl>
                      <dt>예상 강도</dt>
                      <dd>
                        {s.grade} / 5 · {gradeTasks[s.grade]}
                      </dd>
                    </dl>
                    {change && (
                      <button
                        className="switchNotice"
                        onClick={() => show({ kind: 'exchange', id: change.id })}
                      >
                        {person(change.staff).name} · 교체 요청 검토 <ArrowRight size={15} />
                      </button>
                    )}
                    {gap && (
                      <div className="shipShortage">
                        <b>
                          {gap.at} {s.team}조 {gap.required - gap.capacity}명 부족
                        </b>
                        검수와 확정된 휴게 지원에 동시에 {gap.required}명이 필요합니다. 조원{' '}
                        {gap.capacity}
                        명의 배정을 검토하세요.
                      </div>
                    )}
                    {a && (
                      <div className="cover">
                        <Coffee />
                        {person(a.cover).name} · 익일 02:00 – 03:00 지원
                      </div>
                    )}
                    <button
                      className={s.confirmed ? 'outline' : 'primary'}
                      onClick={() => show({ kind: 'assign', id: keyOf(s) })}
                    >
                      <UserRoundCheck />
                      {s.confirmed ? '배정 수정' : '검수 ' + s.need + '명 배정'}
                    </button>
                    {s.start >= '18:00' && s.end < s.start && s.end >= '03:00' && (
                      <button
                        className={s.confirmed && !a ? 'primary' : 'outline'}
                        onClick={() => show({ kind: 'action', id: keyOf(s) })}
                      >
                        <Coffee />
                        {a
                          ? '휴게 지원 수정'
                          : s.confirmed
                            ? '휴게 지원 편성'
                            : '검수와 휴게 지원 함께 편성'}
                      </button>
                    )}
                  </article>
                )
              })}
            </section>
          </div>
          <SendDuty month={iso(next, 1).slice(0, 7)} />
          <section className="card panel">
            <div className="flex wrap">
              <h2>이달의 고강도 야간 배정</h2>
              <button className="link" onClick={() => go('record')}>
                개선 기록 {actions.length}건<ChevronRight />
              </button>
            </div>
            <div className="scroll listScroll heavyJobs">
              <table>
                <thead>
                  <tr>
                    {[
                      '근무일',
                      '근무조 / 시간',
                      '배정 / 필요',
                      '선박 / 화물',
                      '편성',
                      '휴게 지원',
                      '',
                    ].map((t) => (
                      <th key={t}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {jobs
                    .filter((s) => s.grade >= 4)
                    .map((s) => {
                      const support = actions.find((a) => a.key === keyOf(s))
                      return (
                        <tr key={keyOf(s)}>
                          <td>
                            {next}월 {dayNum(s.date)}일
                          </td>
                          <td>
                            {s.team}조 · {span(s)}
                          </td>
                          <td data-label="배정 / 필요">
                            {s.crew.length} / {s.need}명
                          </td>
                          <td>
                            {s.vessel} · {s.cargo}
                          </td>

                          <td>
                            <Status kind={s.confirmed ? '확정' : '미확정'} />
                          </td>
                          <td data-label="휴게 지원">
                            {support ? person(support.cover).name : '미배정'}
                          </td>
                          <td>
                            <button
                              className="link"
                              onClick={() => {
                                chooseDay(dayNum(s.date), true)
                              }}
                            >
                              해당일 보기
                              <ChevronRight />
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>
          </section>
          <Rule>
            별도 편성 시나리오입니다. 확정된 월간 비교 표본은 다시 쓰지 않습니다. 배정과 인수는 실제
            현장에 전송되지 않습니다.
          </Rule>
        </>
      )}
    </>
  )
}
function MonthSelectPlan() {
  const { month, changeMonth } = useBiz()
  return (
    <select
      aria-label="편성 월"
      value={month}
      onChange={(e) => changeMonth(e.target.value === '4' ? 4 : 5)}
    >
      <option value={4}>2026년 5월</option>
      <option value={5}>2026년 6월</option>
    </select>
  )
}
export function Assign({ id, support }: { id: string; support: boolean }) {
  const { next, data } = useBiz()
  const job = data.plans[next].find((s) => keyOf(s) === id)
  if (!job)
    return (
      <Dialog title="선박 일정 확인">
        <div className="body">항차를 찾을 수 없습니다. 근무 편성에서 일정을 다시 선택하세요.</div>
      </Dialog>
    )
  return <AssignmentForm job={job} support={support} />
}
function AssignmentForm({ job, support }: { job: Sailing; support: boolean }) {
  const { logs, next, data, month, save, go, page } = useBiz()
  const id = keyOf(job),
    list = data.plans[next],
    actions = data.actions[next]
  const prior = actions.find((a) => a.key === id)
  const allJobs = Object.values(data.plans).flat()
  const allActions = Object.values(data.actions).flat()
  const options = candidates(job, logs, allJobs, allActions)
  const carry = priorMonth(data, 'plan/' + job.date.slice(0, 7))
  if (carry.rows.length) {
    for (const s of list.filter((s) => s.confirmed && s !== job))
      for (const id of s.crew)
        carry.loads[id] = (carry.loads[id] ?? 0) + taskMinutes(taskFor(s)) * s.grade
    options.sort((a, b) => (carry.loads[a.id] ?? 0) - (carry.loads[b.id] ?? 0))
  }
  const [grade, setGrade] = useState(job.grade)
  const [crew, setCrew] = useState(
    job.confirmed
      ? job.crew
      : options
          .filter((p) => !p.blocked)
          .slice(0, job.need)
          .map((p) => p.id),
  )
  const [need, setNeed] = useState(job.need)
  const eligible = coverOptions({ ...job, crew }, logs, allJobs, allActions)
  const [selected, setSelected] = useState(
    eligible.find((p) => p.id === prior?.cover)?.id || eligible[0]?.id || '',
  )
  const checkDate = relief(job.date).date
  const lastCheckDate = relief(iso(next, monthDays(next))).date
  const [due, setDue] = useState(prior?.due && prior.due >= checkDate ? prior.due : checkDate)
  const [owner, setOwner] = useState(prior?.owner || '야간조 반장')
  const [note, setNote] = useState(prior?.note || '새벽 2시 인수 시각과 실제 휴게 시작을 확인합니다.')
  const recommended = suggested(job.cargo)
  const valid = crew.length === need && crew.every((x) => options.some((p) => p.id === x && !p.blocked))
  function submit() {
    const changes = support
      ? [
          ...actions.filter((a) => a.key !== id),
          { key: id, date: job.date, cover: selected, note: note.trim(), owner, due, done: false },
        ]
      : actions
    const plans = list.map((j) => (j === job ? { ...job, grade, crew, need, confirmed: true } : j))
    save(
      {
        ...data,
        demo:
          id === trainingPlan && data.demo
            ? {
                ...data.demo,
                priorPlan:
                  data.demo.priorPlan ??
                  (page === 'demo' && support ? { job, action: prior } : undefined),
              }
            : data.demo,
        plans: { ...data.plans, [next]: plans },
        actions: { ...data.actions, [next]: changes },
      },
      support ? '배정과 개선 기록을 함께 저장했습니다.' : '검수 인원 배정을 확정했습니다.',
    )
    if (support && page !== 'demo') go('record')
  }
  return (
    <Dialog title={support ? '휴게 지원 편성' : '검수 인원 편성'} wide>
      <div className="body">
        <div className="heroLine">
          <Ship />
          <div>
            <h3>
              {next}월 {dayNum(job.date)}일 · {job.vessel} · {job.team}조
            </h3>
            <p>
              {span(job)} · {job.berth} · {job.cargo}
            </p>
          </div>
        </div>
        {support ? (
          <>
            <h3>새벽 2시 교대 인원</h3>
            <p className="muted">
              익일 02:00 – 03:00 · 검수 배정자와 동시간대 다른 배정은 제외했습니다.
            </p>
            <div className="coverGrid">
              {eligible.map((p) => (
                <button key={p.id} aria-pressed={p.id === selected} onClick={() => setSelected(p.id)}>
                  <Persona {...p} />
                  <small>
                    편성 {p.shifts}회 · {month}월 {num(p.actual)}점·시간
                  </small>
                  {selected === p.id && <Check size={17} />}
                </button>
              ))}
            </div>
            {!eligible.length && (
              <p className="error">
                현재 조에 배정 가능한 인원이 없습니다. 검수 인원을 먼저 조정하세요.
              </p>
            )}
            <div className="notice">
              <b>
                {job.confirmed ? '확정 인원' : '함께 확정할 인원'} {crew.length}명
              </b>
              <p>{crew.map((i) => person(i).name).join(' · ')}</p>
              {!job.confirmed && (
                <small>
                  이미 편성한 횟수와 고강도 건수, {month}월 누적 부담이 적은 순서입니다. 인원 변경은 검수
                  인원 편성에서 가능합니다.
                </small>
              )}
            </div>
            <div className="formGrid">
              <label>
                조치 담당
                <select value={owner} onChange={(e) => setOwner(e.target.value)}>
                  {['야간조 반장', '배치 담당자', '검수 책임자'].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                확인 예정일
                <input
                  type="date"
                  min={checkDate}
                  max={lastCheckDate}
                  value={due}
                  onChange={(e) => setDue(e.target.value)}
                />
              </label>
            </div>
            <label>
              개선 조치
              <input value={note} maxLength={96} onChange={(e) => setNote(e.target.value)} />
            </label>
          </>
        ) : (
          <>
            <div className="formGrid">
              <label>
                필요 인원
                <select value={need} onChange={(e) => setNeed(+e.target.value)}>
                  {Array.from({ length: 10 }, (_, i) => (
                    <option value={i + 1} key={i}>
                      {i + 1}명
                    </option>
                  ))}
                </select>
              </label>
              <label>
                예상 강도
                <select value={grade} onChange={(e) => setGrade(+e.target.value)}>
                  {[1, 2, 3, 4, 5].map((x) => (
                    <option key={x} value={x}>
                      {x} / 5
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <small>
              예상 {grade}점 · {gradeTasks[grade]} (가상 기준)
            </small>
            <div className="flex wrap">
              <h3>
                선택 {crew.length} / {need}명
              </h3>
              <button
                className="link"
                onClick={() =>
                  setCrew(
                    options
                      .filter((p) => !p.blocked)
                      .slice(0, need)
                      .map((p) => p.id),
                  )
                }
              >
                편성 이력으로 채우기
              </button>
            </div>
            <p className="muted">
              {recommended ? `유사 작업 예시 기준 ${recommended}명 제안 · ` : '유사 이력 없음 · '}
              {next}월 편성 횟수, 고강도 횟수, {month}월 누적 부담 순
            </p>
            {options.some((p) => crew.includes(p.id) && p.heavy >= 2 && grade >= 4) && (
              <p className="warn">고강도 배정이 3회 이상인 검수원이 있습니다. 대체 후보를 검토하세요.</p>
            )}
            <div className="picker">
              {options.map((p) => (
                <label key={p.id} className={p.blocked ? 'disabled' : ''}>
                  <input
                    type="checkbox"
                    checked={crew.includes(p.id)}
                    disabled={!!p.blocked && !crew.includes(p.id)}
                    onChange={(e) =>
                      setCrew(e.target.checked ? [...crew, p.id] : crew.filter((x) => x !== p.id))
                    }
                  />
                  <b>{p.name}</b>
                  <small>{p.blocked || `편성 ${p.shifts}회 · 고강도 ${p.heavy}회`}</small>
                  <span>
                    {num(p.actual)}점·시간
                    {carry.scores.has(p.id) && <small>전월 {carry.scores.get(p.id)}점</small>}
                  </span>
                </label>
              ))}
            </div>
          </>
        )}
        {!valid && (
          <p role="alert" className="error">
            필요 인원과 배정 인원을 맞춰 주세요.
          </p>
        )}
        <Rule>근무 기록 기반의 배정 초안입니다. 자격과 현장 요건은 관리자가 확인합니다.</Rule>
      </div>
      <SheetActions>
        <button
          className="primary"
          disabled={
            !valid ||
            (support &&
              (!eligible.some((p) => p.id === selected) ||
                !note.trim() ||
                due < checkDate ||
                due > lastCheckDate))
          }
          onClick={submit}
        >
          {support
            ? job.confirmed
              ? '휴게 지원 및 조치 저장'
              : '검수 ' + crew.length + '명과 휴게 지원 확정'
            : '배정 확정'}
        </button>
      </SheetActions>
    </Dialog>
  )
}
export function Actions() {
  const { month, next, data, go, show, save, setDay } = useBiz()
  const actions = data.actions[next]
  const comparison = ([4, 5] as const).map((m) => ({
    month: m,
    ...report(m, records(m, data.edits)).groups[0],
  }))
  const delta = comparison[1].rate - comparison[0].rate
  const plan = () => {
    setDay(7)
    go('plan')
  }
  return (
    <>
      <Head
        title="개선 기록"
        caption={`${month}월 통계에서 결정한 ${next}월 휴게 지원과 후속 점검입니다.`}
      >
        <MonthSelect />
        <button className="primary" onClick={plan}>
          <Plus />
          지원 배정
        </button>
      </Head>
      <section className="card panel">
        <div className="flex">
          <h2>{next}월 조치 목록</h2>
          <small>
            완료 {actions.filter((a) => a.done).length} / {actions.length}건
          </small>
        </div>
        {!actions.length ? (
          <div className="shield">
            <CalendarCheck2 />
            <h3>아직 등록된 조치가 없습니다</h3>
            <p>선박별로 교대 인원을 배정하고 확인할 일과 담당자를 남겨 보세요.</p>
            <button className="outline" onClick={plan}>
              {next}월 편성 검토
              <ArrowRight />
            </button>
          </div>
        ) : (
          actions.map((a) => {
            const job = data.plans[next].find((s) => keyOf(s) === a.key)
            if (!job)
              return (
                <article key={a.key} className="todo">
                  <h3>{a.date} 야간 · 선박 일정 확인 필요</h3>
                  <p>{a.note}</p>
                  <small>
                    {a.owner} · 확인 예정 {a.due} · 기존 항차 {a.key}
                  </small>
                  <button
                    className="outline"
                    onClick={() => {
                      setDay(dayNum(a.date))
                      go('plan')
                    }}
                  >
                    해당일 편성 확인
                  </button>
                </article>
              )
            return (
              <article key={a.key} className="todo">
                <div className="flex wrap">
                  <h3>
                    {a.date.slice(5).replace('-', '/')} 야간 · {job.vessel} · {job.team}조
                  </h3>
                  <Status kind={a.done ? '확인 완료' : '검토 중'} />
                </div>
                <p>{a.note}</p>
                <small>
                  익일 02:00 – 03:00 지원 {person(a.cover).name}　·　{a.owner}　·　확인 예정 {a.due}
                </small>
                <div className="row">
                  <button
                    className="outline"
                    onClick={() => {
                      setDay(dayNum(a.date))
                      show({ kind: 'action', id: a.key })
                    }}
                  >
                    수정
                  </button>
                  <button
                    className="primary"
                    onClick={() =>
                      save(
                        {
                          ...data,
                          actions: {
                            ...data.actions,
                            [next]: actions.map((x) => (x === a ? { ...x, done: !a.done } : x)),
                          },
                        },
                        a.done ? '조치를 다시 열었습니다.' : '확인 완료로 표시했습니다.',
                      )
                    }
                  >
                    {a.done ? '다시 열기' : '확인 완료'}
                  </button>
                </div>
              </article>
            )
          })
        )}
      </section>
      <section className="card panel">
        <h2>예상 고강도 근무의 휴게 누락률</h2>
        <p className="muted">별도 가상 표본 · 확정 기록 비교</p>
        <div className="twins">
          {comparison.map(({ month: m, lost, size, rate }) => (
            <div key={m}>
              <b>{m}월</b>
              <strong>{num(rate)}%</strong>
              <small>
                {size}건 중 {lost}건
              </small>
              <div className="track">
                <div style={{ width: rate + '%' }} />
              </div>
            </div>
          ))}
        </div>
        <Rule>
          5월 표본의 누락률은{' '}
          {delta === 0
            ? '4월과 같습니다.'
            : `4월보다 ${num(Math.abs(delta))}%p ${delta > 0 ? '높습니다' : '낮습니다'}.`}{' '}
          방금 저장한 편성의 효과로 해석할 수 없습니다. 투입 인원과 물량, 휴게 지연을 함께 확인하세요.
        </Rule>
      </section>
    </>
  )
}
