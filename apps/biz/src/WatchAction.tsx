import { useState } from 'react'
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react'
import { useBiz } from './ui.tsx'
import { dayName, record, duty, member, pauseLabel, duties, type Worker, type Roster } from './roster.ts'
import { watchFor } from './boardState.ts'
import { hr, stampLabel, rangeLabel } from './portBoard.ts'
import {
  supportStep,
  overview,
  supportPool,
  slotStart,
  reasons,
  durationOf,
  minutes,
  type Step,
} from './rosterSupport.ts'
import './watchAction.css'
const clock = (m: number) =>
  String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')

export function WatchAction({
  date,
  p,
  roster,
  choose,
  openRole,
}: {
  date: string
  p: Worker
  roster: Roster
  choose: (date: string, id: string) => void
  openRole: () => void
}) {
  const { go, save, data, notify } = useBiz()
  const type = duty(date, p.group),
    info = watchFor(date, type)
  const { rows, priority, gaps, waiting, done, short } = overview(roster, date, p.group, info)
  const r = record(roster, date, p),
    cover = r.cover,
    field = cover?.result,
    assigned = cover?.supportId
  const [candidate, pick] = useState(''),
    [verified, check] = useState(false)
  const [start, setStart] = useState(''),
    [end, setEnd] = useState(''),
    [reason, selectReason] = useState<(typeof reasons)[number]>(reasons[0])
  const [miss, markMiss] = useState(false)
  if (type === 'OFF' || (p.position >= 12 && !info)) return null
  if (!info && !rows.some((x) => x.r.cover)) return null
  const pool = supportPool(roster, date, p)
  const name = assigned ? member(assigned)?.name : ''
  const from = slotStart(date, p, r.slot)
  const correct = minutes(start) >= from && minutes(start) < minutes(end) && minutes(end) <= from + 60
  const count = durationOf(field)
  const time = pauseLabel(type, r.slot)
  const slot = info?.slots[r.slot]
  const need = slot?.peak || !!slot?.flags.length
  const alerts = info?.weather.map((w) => rangeLabel(w) + ' ' + w.label).join(' / ')
  const stale = info && (!info.fetchedAt || Date.now() - Date.parse(info.fetchedAt) > 6 * hr)
  function act(step: Step, notice: string) {
    const updated = supportStep(roster, date, p.id, step)
    if (updated === roster) {
      notify('현재 배정과 지원 가능 여부를 다시 확인하세요.')
      return
    }
    save({ ...data, roster: updated }, notice)
  }
  return (
    <section className="wa card" aria-label="호출 교대 관리">
      <div className="waLead">
        <div>
          <small>
            {dayName(date)} · {p.group}조 {duties[type]} · 가상 근무표
          </small>
          <h2>{info?.peaks.length ? '집중 시간과 휴게를 맞춰 보세요' : '호출 교대 확인'}</h2>
        </div>
        <button className="outline" onClick={() => go('port')}>
          <ArrowLeft />
          선박 현황으로
        </button>
      </div>
      {info && (
        <div className="waBrief">
          <span>
            <b>KIT 공개 일정</b> {info.fetchedAt ? stampLabel(info.fetchedAt) + ' 수집' : '미수신'} ·{' '}
            {info.grade}
          </span>
          <span>
            {info.peaks.length
              ? '접안 집중 ' + info.peaks.map(rangeLabel).join(' / ')
              : '접안 시간 확인 필요'}
          </span>
          {alerts && <strong>{alerts} 예보</strong>}
          {info.coverage < 12 && <span>예보 일부 미제공</span>}
          {stale && <strong>조회 화면에서 일정을 다시 확인하세요.</strong>}
        </div>
      )}
      <div className="waSteps" aria-label="교대 진행 단계">
        {['지원자 배정', '배정 수신', '인계·복귀 기록', '결과 확인'].map((label, i) => (
          <span
            key={label}
            aria-current={(field ? 3 : assigned ? (r.seen ? 2 : 1) : 0) === i ? 'step' : undefined}
          >
            {i + 1} {label}
          </span>
        ))}
      </div>
      <div className="waPlan">
        <div>
          <h3>
            휴게 대상{' '}
            <select
              aria-label="교대 대상 검수원"
              value={p.position < 12 ? p.id : ''}
              onChange={(e) => choose(date, e.target.value)}
            >
              {p.position >= 12 && (
                <option value="" disabled>
                  검수원 선택
                </option>
              )}
              {rows.map(({ p: w, r: x, overlap, minutes }) => (
                <option value={w.id} key={w.id}>
                  {w.name} · {pauseLabel(type, x.slot)}{' '}
                  {minutes !== null
                    ? '· 기록 ' + minutes + '분'
                    : x.cover?.supportId
                      ? '· 배정됨'
                      : overlap
                        ? '· 확인 필요'
                        : ''}
                </option>
              ))}
            </select>
          </h3>
          {p.position < 12 && (
            <>
              <p>
                <b>{time}</b> · 계획 60분
              </p>
              <p>
                {need
                  ? [slot?.peak ? '집중 시간' : '', slot?.flags.join('·')].filter(Boolean).join(' · ') +
                    ' 구간에 휴게가 예정돼 있습니다.'
                  : '휴게 시간의 호출 담당을 확인하세요.'}
              </p>
            </>
          )}
          <p className="waCounts">
            교대 확인 필요 {gaps.length}명 · 인계 확인 {waiting.length}명 · 기록 {done.length}건 · 부족{' '}
            {short.length}건
          </p>
          {p.id !== priority.p.id && (
            <button className="link" onClick={() => choose(date, priority.p.id)}>
              {priority.p.name} 확인하기 <ArrowRight />
            </button>
          )}
        </div>
        <div className="waForm">
          {p.position >= 12 ? (
            <p>지원조입니다. 목록에서 교대할 검수원을 선택하세요.</p>
          ) : r.request?.state === '검토 중' ? (
            <p>검토 중인 시간 변경 요청을 먼저 처리하세요.</p>
          ) : field ? (
            <div aria-live="polite">
              <h3>
                <CheckCircle2 />
                실제 휴게 {count}분 · {count === 60 ? '계획 충족' : 60 - count! + '분 부족'}
              </h3>
              <div className="waMeter" aria-hidden="true">
                <i style={{ width: (count! / 60) * 100 + '%' }} />
              </div>
              <p>
                {'reason' in field
                  ? '미실시 · ' + field.reason
                  : name + ' 인계 ' + clock(field.start) + ' → 복귀 ' + clock(field.end)}
              </p>
              <p>
                {count === 60
                  ? '다음 편성에서도 같은 시간에 교대 인원을 확보하세요.'
                  : '남은 ' +
                    (60 - count!) +
                    '분을 현장과 조율하고 다음 편성에서 이 시간의 지원 인원을 검토하세요.'}
              </p>
              <button className="link" onClick={() => go('port')}>
                조회 화면에서 조치 결과 보기 <ArrowRight />
              </button>
            </div>
          ) : miss ? (
            <>
              <h3>휴게를 전혀 갖지 못한 경우</h3>
              <select
                aria-label="미실시 사유"
                value={reason}
                onChange={(e) => selectReason(e.target.value as typeof reason)}
              >
                {reasons.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <div className="row wrap">
                <button className="outline" onClick={() => markMiss(false)}>
                  취소
                </button>
                <button
                  className="primary"
                  onClick={() => act({ kind: 'skip', reason }, '미실시 0분으로 기록했습니다.')}
                >
                  미실시 0분 확정
                </button>
              </div>
            </>
          ) : !assigned ? (
            <>
              <h3>호출을 대신 받을 사람</h3>
              <select
                aria-label="호출 지원자"
                value={candidate}
                onChange={(e) => {
                  pick(e.target.value)
                  check(false)
                }}
              >
                <option value="">
                  {pool.length
                    ? '지원자 선택 · ' + pool.length + '명 가능'
                    : '다른 시간으로 휴게 조정 필요'}
                </option>
                {pool.map((w) => (
                  <option value={w.id} key={w.id}>
                    {w.name} · {w.group}조
                  </option>
                ))}
              </select>
              <label>
                <input
                  type="checkbox"
                  disabled={!candidate}
                  checked={verified}
                  onChange={(e) => check(e.target.checked)}
                />
                지원자의 응답·자격·도착 가능 여부를 확인했습니다.
              </label>
              <button
                className="primary"
                disabled={!verified || !pool.some((w) => w.id === candidate)}
                onClick={() =>
                  act(
                    { kind: 'assign', supportId: candidate, verified },
                    '지원자를 배정했습니다. 근로자 화면에서 수신을 확인하세요.',
                  )
                }
              >
                지원 배정
              </button>
              {!pool.length && (
                <button
                  className="link"
                  onClick={() =>
                    document.getElementById('roster-detail')?.scrollIntoView({ block: 'center' })
                  }
                >
                  다른 휴게 시간 보기
                </button>
              )}
            </>
          ) : !r.seen ? (
            <>
              <h3>
                {name} 지원 · {p.name} 수신 대기
              </h3>
              <p>근로자 화면에서 변경 배정을 확인한 뒤 관리자로 돌아오세요.</p>
              <button className="primary" onClick={openRole}>
                근로자 배정 확인하기 <ArrowRight />
              </button>
            </>
          ) : (
            <>
              <h3>{name} 지원 · 수신 완료</h3>
              <div className="waTimes">
                <label>
                  인계 시각
                  <input
                    aria-label="실제 인계"
                    type="time"
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                </label>
                <label>
                  복귀 시각
                  <input
                    aria-label="실제 복귀"
                    type="time"
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                  />
                </label>
              </div>
              <small>
                {start && end && !correct
                  ? '예정 구간 안에서 복귀가 인계보다 늦어야 합니다.'
                  : '예정된 60분 안에 실제로 교대한 시간을 입력합니다.'}
              </small>
              <button
                className="primary"
                disabled={!correct}
                onClick={() => act({ kind: 'return', start, end }, '인계·복귀를 기록했습니다.')}
              >
                인계·복귀 저장
              </button>
            </>
          )}
          <div className="row wrap">
            {!field && !miss && p.position < 12 && r.request?.state !== '검토 중' && (
              <button className="link" onClick={() => markMiss(true)}>
                휴게 미실시 기록
              </button>
            )}
            {cover && (
              <button
                className="link"
                onClick={() => {
                  if (confirm('이 연습의 지원 배정과 결과를 지울까요?'))
                    act({ kind: 'clear' }, '교대 기록을 초기화했습니다.')
                }}
              >
                교대 기록 초기화
              </button>
            )}
          </div>
        </div>
      </div>
      <small>
        공개 일정은 참고용입니다. 가상 배정과 결과는 이 브라우저에만 저장되며 실제 연락이나 4월 통계에
        반영되지 않습니다. 입력 전은 미확인입니다.
      </small>
    </section>
  )
}
