import {RequestProof} from './RequestProof.tsx'
import { CorrectionEvidence, HoldNote, reviewTime } from './ReviewEvidence.tsx'
import { ChangeEntry } from './ShiftChange.tsx'
import { WorkEvidence } from './Monthly.tsx'
import { ChangeList } from './Exchange.tsx'
import { handover, shipLabel, shiftEnd } from './operations.ts'
import { useRef, useState } from 'react'
import { ArrowRight, Check, ChevronRight, History, Search } from 'lucide-react'
import {
  type Decision,
  type Ticket,
  decide,
  correctionReview,
  holdReview,
  type Entry,
  burden,
  cargo,
  duration,
  isLate,
  num,
  people,
  person,
  requests,
  shipName,
  staffSummary,
  teams,
  time,
} from './model.ts'
import { Dialog, Head, MonthSelect, Persona, Rule, SheetActions, Status, useBiz } from './ui.tsx'

export function Workers() {
  const { selectedTeam, logs, show, month } = useBiz()
  const [filter, setFilter] = useState(selectedTeam),
    [q, setQ] = useState(''),
    [sort, setSort] = useState('id')
  const [page, setPage] = useState(0)
  const table = useRef<HTMLDivElement>(null)
  const pageSize = 10
  const rows = people
    .filter((p) => (!filter || filter === p.team) && (p.name + p.id).includes(q.trim().toUpperCase()))
    .map((p) => ({ ...p, ...staffSummary(logs, p.id) }))
  rows.sort((a, b) =>
    sort === 'actual'
      ? b.actual - a.actual
      : sort === 'lost'
        ? b.lost - a.lost
        : a.id.localeCompare(b.id),
  )
  const last = Math.max(0, Math.ceil(rows.length / pageSize) - 1)
  const current = Math.min(last, page)
  function changePage(value: number) {
    setPage(value)
    table.current?.scrollIntoView({ block: 'start' })
    table.current?.focus({ preventScroll: true })
  }
  const pager = last > 0 && (
    <div className="staffPager">
      <button className="outline" onClick={() => changePage(current - 1)} disabled={!current}>
        이전
      </button>
      <span aria-live="polite">
        {current * pageSize + 1}–{Math.min(rows.length, (current + 1) * pageSize)} / {rows.length}명
      </span>
      <button className="outline" onClick={() => changePage(current + 1)} disabled={current === last}>
        다음
      </button>
    </div>
  )
  return (
    <>
      <Head
        title="근무 기록"
        caption="야간 근태와 작업 강도를 확인합니다. 이름을 선택하면 실작업 기록을 볼 수 있습니다."
      >
        <MonthSelect />
      </Head>
      <section className="card panel staffRecords">
        <div className="flex wrap">
          <h2>검수원 {rows.length}명</h2>
          <div className="row wrap">
            <label className="search">
              <Search size={16} />
              <input
                type="search"
                aria-label="검수원 검색"
                placeholder="이름, 사번 검색"
                value={q}
                onChange={(e) => {
                  setPage(0)
                  setQ(e.target.value)
                }}
              />
            </label>
            <select
              aria-label="근무조"
              value={filter}
              onChange={(e) => {
                setPage(0)
                setFilter(e.target.value)
              }}
            >
              <option value="">전체 근무조</option>
              {teams.map((t) => (
                <option key={t} value={t}>
                  {t}조
                </option>
              ))}
            </select>
            <select
              aria-label="정렬"
              value={sort}
              onChange={(e) => {
                setPage(0)
                setSort(e.target.value)
              }}
            >
              <option value="id">사번순</option>
              <option value="actual">누적 업무 부담순</option>
              <option value="lost">휴게 누락순</option>
            </select>
          </div>
        </div>
        <div className="crewLegend">
          <span>날짜순 첫 검수 강도</span>
          <b>1–3점</b>
          <b>4–5점</b>
          <span>· 개인 피로 응답 비공개</span>
        </div>
        {pager}
        <div className="scroll" ref={table} tabIndex={-1} role="region" aria-label="검수원별 근무 기록">
          <table className="personTable">
            <thead>
              <tr>
                {[
                  '검수원',
                  '야간 근무',
                  '실작업',
                  '실제 강도 · 고강도 횟수',
                  '예상 → 실제 부담',
                  '휴게 지연',
                  '휴게 누락',
                  '',
                ].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((p, i) => (
                <tr
                  data-offpage={Math.floor(i / pageSize) !== current}
                  key={p.id}
                  onClick={() => show({ kind: 'worker', id: p.id })}
                >
                  <td>
                    <button>
                      <Persona {...p} />
                    </button>
                  </td>
                  <td data-label="야간">{p.rows.length}회</td>
                  <td data-label="실작업">{duration(p.minutes)}</td>
                  <td data-label="고강도">
                    <div className="jobTicks" aria-label={'실제 고강도 ' + p.high + '회'}>
                      {p.rows.map((e) => (
                        <span
                          key={e.id}
                          className={e.actual >= 4 ? 'high' : ''}
                          title={month + '월 ' + e.day + '일 · 실제 ' + e.actual + '점 · 휴게 ' + e.rest}
                        >
                          {e.actual}
                        </span>
                      ))}
                    </div>
                    {p.high} / {p.rows.length}회
                  </td>
                  <td data-label="부담 · 예상 → 실제">
                    {num(p.expected)} → <b>{num(p.actual)}</b>
                  </td>
                  <td data-label="휴게 지연">{p.late}건</td>
                  <td data-label="휴게 누락" className={p.lost ? 'warn' : ''}>
                    {p.lost}건
                  </td>
                  <td>
                    <ChevronRight size={16} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pager}
        {!rows.length && <div className="empty">일치하는 검수원이 없습니다.</div>}
        <Rule>
          {month}월 누적 업무 부담은 작업시간과 강도의 곱을 합친 점·시간입니다. 고강도는 실제 강도
          4~5점인 작업입니다.
        </Rule>
      </section>
    </>
  )
}
export function Worker({ id }: { id: string }) {
  const { logs, show, month } = useBiz()
  const p = staffSummary(logs, id)
  return (
    <Dialog title={month + '월 근무 내역'} wide>
      <div className="body">
        <div className="flex">
          <Persona {...person(id)} />
          <b>실작업 {duration(p.minutes)}</b>
        </div>
        <div className="notice">
          야간 {p.rows.length}회　·　업무 부담 {num(p.actual)}점·시간　·　휴게 누락 {p.lost}건
        </div>
        {p.rows.map((e) => (
          <button key={e.id} className="workerDay" onClick={() => show({ kind: 'log', id: e.id })}>
            <span>
              <b>
                {month}월 {e.day}일 · {e.level === '높음' ? '컨테이너 / 벌크' : '벌크 2회'}
              </b>
              <small>
                19:00 – 익일 {time(shiftEnd(e))} · 실작업 {duration(e.first + e.last)}
              </small>
            </span>
            <strong>
              {num(burden(e))}점·시간
              <small>
                강도 {e.expected} → {e.actual}점
              </small>
            </strong>
            <Status kind={e.rest} />
            <ChevronRight size={16} />
          </button>
        ))}
        <Rule lock>
          실작업 이력과 휴게만 확인합니다. 개인 피로 응답, 검사와 수면 기록은 제공되지 않습니다.
        </Rule>
      </div>
    </Dialog>
  )
}
function TimeTrack({ e }: { e: Entry }) {
  const rest = e.rest === '누락' ? 0 : 60 - e.delay
  const parts = [
    { title: e.level === '높음' ? cargo(e) : '벌크 1차', m: e.first },
    { title: '대기', m: 480 - e.first - rest },
    { title: '휴게', m: rest },
    ...(shiftEnd(e) > 1800 ? [{ title: '지연 대기', m: shiftEnd(e) - 1800 }] : []),
    { title: e.level === '높음' ? '벌크' : '벌크 2차', m: e.last },
  ]
  return (
    <div className="timeChart">
      <div className="flex">
        <small>19:00 출근</small>
        <small>익일 {time(shiftEnd(e))} 퇴근</small>
      </div>
      <div>
        {parts.map(({ title, m }) => (
          <span
            key={title}
            className={title === '지연 대기' ? 'extraWait' : ''}
            style={{ width: (m / (shiftEnd(e) - 1140)) * 100 + '%' }}
          />
        ))}
      </div>
      <div>
        {parts.map(({ title, m }) => (
          <span key={title} className={title === '지연 대기' ? 'extraWait' : ''}>
            {title} {m ? duration(m).replace('0시간 ', '') : '없음'}
          </span>
        ))}
      </div>
    </div>
  )
}
export function Log({ id }: { id: string }) {
  const { logs, month, data, show, save } = useBiz()
  const e = logs.find((v) => v.id === id)!
  const [first, setFirst] = useState(e.first),
    [actual, setGrade] = useState(e.actual),
    [memo, setMemo] = useState(e.memo)
  const draft = { ...e, first, actual },
    diff = burden(draft) - burden(e, true)
  const pending = requests(month, data).find((q) => q.log.id === id && !data.decisions[q.requestId])
  return (
    <Dialog
      title={person(e.staff).name + ' · ' + month + '월 ' + e.day + '일 야간'}
      back={() => show({ kind: 'worker', id: e.staff })}
      wide
    >
      <div className="body">
        <div className="flex">
          <h3>실작업 {duration(first + e.last)}</h3>
          <Status kind={isLate(e) ? '휴게 ' + e.delay + '분 지연' : '휴게 ' + e.rest} />
        </div>
        <TimeTrack e={draft} />
        <WorkEvidence e={{ ...draft, memo }} />
        <div className="notice">
          <b>
            {shipName(e)} · {cargo(e)} 검수
          </b>
          <p>
            19:00 – {time(1140 + first)} · 예상 5시간 × {e.expected}점
          </p>
          <b>{shipLabel(handover(e))} · 벌크 검수</b>
          <p>
            {time(shiftEnd(e) - e.last)} – {time(shiftEnd(e))} · 예상과 실제 모두 3시간 × 3점
          </p>
        </div>
        <div className="formGrid">
          <label>
            첫 작업 시간
            <select disabled={!!pending} value={first} onChange={(e) => setFirst(+e.target.value)}>
              {Array.from({ length: 8 }, (_, i) => (
                <option key={i} value={300 - i * 15}>
                  {duration(300 - i * 15)}
                </option>
              ))}
            </select>
          </label>
          <label>
            첫 작업 실제 강도
            <select disabled={!!pending} value={actual} onChange={(e) => setGrade(+e.target.value)}>
              {[1, 2, 3, 4, 5].map((v) => (
                <option key={v} value={v}>
                  {v} / 5
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          현장 확인 내용
          <input
            maxLength={90}
            disabled={!!pending}
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
          />
        </label>
        <div className="flex wrap">
          <b>업무 부담</b>
          <strong>
            예상 {num(burden(e, true))} → 실제 {num(burden(draft))}점·시간 ({diff > 0 ? '+' : ''}
            {num(diff)})
          </strong>
        </div>
        <Rule>실작업만 합산합니다. 첫 작업 종료 시각을 바꾸면 다음 작업 전 대기 시간이 바뀝니다.</Rule>
      </div>
      <SheetActions>
        {pending ? (
          <button className="primary" onClick={() => show({ kind: 'request', id: pending.requestId })}>
            정정 요청 먼저 검토
          </button>
        ) : (
          <button
            className="primary"
            disabled={!memo.trim()}
            onClick={() =>
              save(
                { ...data, edits: { ...data.edits, [id]: { first, actual, memo: memo.trim() } } },
                '근무 기록을 갱신했습니다.',
              )
            }
          >
            기록 저장
          </button>
        )}
      </SheetActions>
    </Dialog>
  )
}
export function ChangeText({ ticket }: { ticket: Ticket }) {
  const { log, proposal } = ticket
  const values = (v: Pick<Entry, 'first' | 'actual'>) =>
    [
      log.first !== proposal.first && duration(v.first),
      log.actual !== proposal.actual && v.actual + '점',
    ]
      .filter(Boolean)
      .join(' · ')
  return (
    <>
      {values(log)} → {values(proposal)}
    </>
  )
}
export function Inbox() {
  const { month, data, show } = useBiz()
  const list = requests(month, data)
  return (
    <>
      <Head
        title="교체·근태 정정"
        caption="교체와 휴게 요청은 전체 일정, 근태 정정은 선택한 월 기준입니다."
      >
        <MonthSelect />
      </Head>
      <RequestProof />
      <ChangeEntry />
      <ChangeList />
      <section className="card panel">
        <h2>
          {month}월 근태 정정 · 검토 대기 {list.filter((q) => !data.decisions[q.requestId]).length}건
        </h2>
        {list.map((q) => {
          const d = data.decisions[q.requestId]
          return (
            <article key={q.requestId} className="todo">
              <div className="flex">
                <Persona {...person(q.log.staff)} />
                <Status kind={d?.status || '검토 중'} />
              </div>
              <h3>
                {month}월 {q.log.day}일　{q.field} · <ChangeText ticket={q} />
              </h3>
              <p>{q.memo}</p>
              {!d && data.holds?.[q.requestId] && (
                <p className="rv-warn">보류 중 · {data.holds[q.requestId].reason}</p>
              )}
              {d && <p className="muted">처리 사유　{d.reason}</p>}
              <button className="link" onClick={() => show({ kind: 'request', id: q.requestId })}>
                {d ? '처리 내용' : '요청 검토'}
                <ArrowRight />
              </button>
            </article>
          )
        })}
      </section>
    </>
  )
}
export function Correction({ id }: { id: string }) {
  const { month, data, save, close } = useBiz()
  const q = requests(month, data).find((q) => q.requestId === id)!,
    e = q.log
  const [reason, setReason] = useState(''),
    d = data.decisions[id]
  const [checked, check] = useState(false)
  const review = correctionReview(data, q)
  const current = d ? { ...e, ...d.before } : review.current
  const blocked = review.stale || review.same
  function process(status: Decision['status']) {
    save(
      decide(data, q, status, reason),
      status === '승인' ? '기존 근무 1건을 수정했습니다.' : '정정 요청을 반려했습니다.',
    )
  }
  return (
    <Dialog title="근태 정정 검토" wide>
      <div className="body">
        <div className="flex">
          <Persona {...person(e.staff)} />
          <Status kind={d?.status || '검토 중'} />
        </div>
        <h3>
          {month}월 {e.day}일 야간 · {shipName(e)}
        </h3>
        <div className="notice">
          <b>
            요청 · {q.field}　<ChangeText ticket={q} />
          </b>
          <p>{q.memo}</p>
        </div>
        <HoldNote note={data.holds?.[id]} />
        <CorrectionEvidence ticket={q} current={current} />
        {d ? (
          <div className="rv-result">
            <History size={15} /> {d.status} · {d.at ? reviewTime(d.at) : '이전 처리 기록'}
            <p>{d.reason}</p>
          </div>
        ) : (
          <>
            {blocked && (
              <p className="rv-warn" role="alert">
                {review.same
                  ? '요청값이 이미 기록되어 있습니다.'
                  : '요청 당시와 현재 근무 기록이 다릅니다.'}{' '}
                기존 기록 보호를 위해 승인을 중지했습니다. 보류하거나 반려하세요.
              </p>
            )}
            <label>
              판단 근거 또는 보류 사유
              <input
                value={reason}
                placeholder="대조한 자료와 판단 이유를 작성하세요"
                maxLength={160}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            {!blocked && (
              <label className="rv-check">
                <input type="checkbox" checked={checked} onChange={(e) => check(e.target.checked)} />
                현장 기록과 요청 내용을 대조하고 변경 범위를 확인했습니다.
              </label>
            )}
            <Rule>
              승인하면 이 근무 한 건만 변경합니다. 보류는 사유를 저장하고 검토 대기로 남깁니다. 반려 시
              기존 기록을 유지합니다.
            </Rule>
          </>
        )}
      </div>
      {d ? (
        <footer className="actions">
          <button className="primary" onClick={close}>
            닫기
          </button>
        </footer>
      ) : (
        <SheetActions>
          <button
            className="outline rv-hold"
            disabled={!reason.trim()}
            onClick={() =>
              save(holdReview(data, id, reason), '기존 기록을 유지하고 검토를 보류했습니다.')
            }
          >
            보류
          </button>
          <button className="outline warn" disabled={!reason.trim()} onClick={() => process('반려')}>
            반려
          </button>
          <button
            className="primary"
            disabled={blocked || !reason.trim() || !checked}
            onClick={() => process('승인')}
          >
            <Check />
            승인 후 반영
          </button>
        </SheetActions>
      )}
    </Dialog>
  )
}
