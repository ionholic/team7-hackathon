import { useState } from 'react'
import { ArrowLeftRight, ArrowRight, CalendarClock, Coffee, Check, ChevronRight } from 'lucide-react'
import {
  ask,
  causes,
  declines,
  exchangeJob,
  ownerId,
  resolveExchange,
  sameShift,
  substitutes,
  waiting,
  type Exchange,
} from './exchange.ts'
import { keyOf, num, person, requests, type Month, type Sailing, type Store } from './model.ts'
import { useLink } from './link.tsx'
import { Dialog, Persona, Rule, SheetActions, Status, useBiz } from './ui.tsx'

function stamp(s: Pick<Sailing, 'date' | 'start' | 'end'>) {
  return (
    Number(s.date.slice(5, 7)) +
    '월 ' +
    Number(s.date.slice(-2)) +
    '일 · ' +
    s.start +
    ' – ' +
    (s.end < s.start ? '익일 ' : '') +
    s.end
  )
}
function state(d: Store, x: Exchange) {
  return x.state === '검토 중' && !exchangeJob(d, x) ? '배정 변경으로 종료' : x.state
}
export function MyChanges() {
  const { data, save, go } = useBiz()
  const jobs = Object.values(data.plans)
    .flat()
    .filter((s) => s.confirmed && s.crew.includes(ownerId))
  const swaps = (data.exchanges || []).filter((x) => x.staff === ownerId)
  const [jobId, pick] = useState('')
  const [why, setWhy] = useState<Exchange['cause']>(causes[0])
  const id = (s: Sailing) => s.date + '_' + keyOf(s)
  const job = jobs.find((j) => id(j) === jobId) || jobs[0]
  const pending = job && waiting(data).find((x) => sameShift(x, job))
  const [opened, open] = useState(false)
  return (
    <section className="card panel gridFlow nextChange">
      <div className="flex wrap">
        <h2>
          <CalendarClock size={19} /> 다음 근무 조정
        </h2>
        <span className="tag blue">편성 연습</span>
      </div>
      {job ? (
        <>
          <select
            aria-label="교체할 근무"
            value={id(job)}
            onChange={(e) => {
              pick(e.target.value)
              open(false)
            }}
          >
            {jobs.map((s) => (
              <option key={id(s)} value={id(s)}>
                {stamp(s)} · {s.vessel}
              </option>
            ))}
          </select>
          <small>
            {job.team}조 · {job.berth} · {job.cargo} · 예상 강도 {job.grade}점
          </small>
          {!pending &&
            (opened ? (
              <div className="gridFlow">
                <label>
                  요청 사유
                  <select value={why} onChange={(e) => setWhy(e.target.value as Exchange['cause'])}>
                    {causes.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <small>선택한 일정의 전체 근무를 교체합니다. 승인 전까지 기존 배정이 유지됩니다.</small>
                <div className="row wrap">
                  <button className="outline" onClick={() => open(false)}>
                    취소
                  </button>
                  <button
                    className="primary"
                    onClick={() => {
                      save(ask(data, job, why), '교체 요청을 보냈습니다.')
                      open(false)
                    }}
                  >
                    관리자에게 요청 보내기
                  </button>
                </div>
              </div>
            ) : (
              <button className="outline" onClick={() => open(true)}>
                <ArrowLeftRight size={16} />
                근무 교체 요청
              </button>
            ))}
        </>
      ) : (
        <small>교체를 요청할 확정 근무가 없습니다.</small>
      )}
      {swaps.map((x) => (
        <div key={x.id} className="changeResult" aria-live="polite">
          <div className="flex wrap">
            <b>{x.vessel} · 교체 요청</b>
            <Status kind={state(data, x)} />
          </div>
          <small>
            {stamp(x)} · {x.cause}
          </small>
          {x.state === '승인' && <p>{person(x.replacement!).name} 님으로 교체했습니다.</p>}
          {x.state === '반려' && <p>{x.reason} · 기존 배정을 유지합니다.</p>}
          {state(data, x) === '검토 중' && (
            <div className="flex wrap">
              <button
                className="link"
                onClick={() =>
                  save(resolveExchange(data, x.id, { state: '철회' }), '교체 요청을 철회했습니다.')
                }
              >
                요청 철회
              </button>
              <button className="link" onClick={() => go('inbox')}>
                관리자 검토 화면 <ArrowRight />
              </button>
            </div>
          )}
        </div>
      ))}
      {swaps.length > 0 && (
        <small>교체 결과는 처리 당시 기준입니다. 현재 배정은 위 목록에서 확인하세요.</small>
      )}
    </section>
  )
}

export function ReviewExchange({ id }: { id: string }) {
  const { data, save } = useBiz()
  const x = data.exchanges?.find((v) => v.id === id)
  const [choice, choose] = useState('')
  const [reason, setReason] = useState('')
  if (!x || state(data, x) !== '검토 중')
    return (
      <Dialog title="교체 요청">
        <div className="body">배정이 변경되었거나 이미 처리된 요청입니다.</div>
      </Dialog>
    )
  const s = exchangeJob(data, x)!
  const eligible = substitutes(data, x)
  const selected = eligible.find((p) => p.id === choice)
  return (
    <Dialog title="근무 교체 검토" wide>
      <div className="body exchangeReview">
        <div className="flex wrap">
          <Persona {...person(x.staff)} />
          <Status kind={x.state} />
        </div>
        <div className="notice">
          <b>
            {stamp(x)} · {x.vessel}
          </b>
          <p>
            {x.cause} · {s.berth} · {s.cargo} · 예상 강도 {s.grade}점
          </p>
        </div>
        <div className="flex wrap">
          <h3>대체자 선택</h3>
          <small>
            {s.team}조 · {eligible.length}명 가능
          </small>
        </div>
        <small>같은 시간에 다른 선박 또는 휴게 지원을 맡은 인원을 제외했습니다.</small>
        <div className="exchangeChoices">
          {eligible.map((p) => (
            <button key={p.id} aria-pressed={p.id === choice} onClick={() => choose(p.id)}>
              <Persona {...p} />
              <small>
                {x.month}월 편성 {p.shifts}회 · 고강도 {p.high}회<br />
                {x.month - 1}월 누적 {num(p.load)}점·시간
              </small>
            </button>
          ))}
        </div>
        {!eligible.length && (
          <p className="error">교체 가능한 인원이 없습니다. 편성을 조정하거나 반려 사유를 선택하세요.</p>
        )}
        {selected && (
          <div className="callout">
            <Check size={16} />
            {person(x.staff).name} → {selected.name} · 배정 {s.crew.length}명 유지
          </div>
        )}
        <label>
          반려 사유
          <select value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="">반려할 때 선택</option>
            {declines.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <Rule>
          승인하면 이번 항차의 검수 인원 한 명이 바뀝니다. 실제 현장에서는 인수 가능 여부와 숙련도 확인이
          추가로 필요합니다.
        </Rule>
      </div>
      <SheetActions>
        <button
          className="outline warn"
          disabled={!reason}
          onClick={() =>
            save(
              resolveExchange(data, x.id, {
                state: '반려',
                reason: reason as (typeof declines)[number],
              }),
              '반려 사유를 회신했습니다.',
            )
          }
        >
          반려
        </button>
        <button
          className="primary"
          disabled={!selected || !!reason || s.crew.length !== s.need}
          onClick={() =>
            save(
              resolveExchange(data, x.id, { state: '승인', replacement: choice }),
              '교체 승인과 근무 편성 변경을 완료했습니다.',
            )
          }
        >
          교체 승인
        </button>
      </SheetActions>
    </Dialog>
  )
}

export function pendingTotal(month: Month, d: Store, relief: boolean) {
  return (
    requests(month, d).filter((q) => !d.decisions[q.requestId]).length +
    waiting(d).length +
    Number(relief)
  )
}
export function ChangeList({ compact = false }: { compact?: boolean }) {
  const { data, show, go, setDay, changeMonth } = useBiz()
  const { live } = useLink()
  const swaps = compact ? waiting(data) : data.exchanges || []
  const support = live.requested && (!compact || !live.cover)
  if (!support && !swaps.length && compact) return null
  return (
    <div className={compact ? 'shiftQueue' : 'card panel shiftQueue'}>
      {!compact && (
        <div className="flex wrap">
          <h2>
            교체·휴게 요청{' '}
            <span className="bubble">
              {waiting(data).length + Number(live.requested && !live.cover)}
            </span>
          </h2>
          <button className="link" onClick={() => go('me')}>
            근로자 화면 <ArrowRight />
          </button>
        </div>
      )}
      {support && (
        <button className="switchNotice" onClick={() => go('port')}>
          <Coffee size={18} />
          <span>
            김민수 · 02시 휴게 지원{' '}
            <small>
              4월 2일 야간 · {live.cover ? person(live.cover).name + ' 배정' : '지원자 선택 대기'}
            </small>
          </span>
          <ChevronRight size={16} />
        </button>
      )}
      {swaps.map((x) => {
        const pending = state(data, x) === '검토 중'
        return (
          <button
            type="button"
            className="switchNotice"
            key={x.id}
            onClick={() => {
              if (pending) show({ kind: 'exchange', id: x.id })
              else {
                changeMonth((x.month - 1) as Month)
                setDay(Number(x.date.slice(-2)))
                go('plan')
              }
            }}
          >
            <ArrowLeftRight size={18} />
            <span>
              {person(x.staff).name} · 근무 교체　{state(data, x)}
              <small>
                {stamp(x)} · {x.vessel} · {x.cause}
              </small>
              {x.reason && <small>반려 사유 · {x.reason}</small>}
              {x.replacement && <small>{person(x.replacement).name} 배정 · 편성 보기</small>}
            </span>
            <ChevronRight size={16} />
          </button>
        )
      })}
      {!compact && !swaps.length && !support && (
        <p className="muted">전체 일정에 교체·휴게 요청이 없습니다.</p>
      )}
    </div>
  )
}
