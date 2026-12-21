import { useState } from 'react'
import { Coffee, Radio } from 'lucide-react'
import { person, time } from './model.ts'
import { compact, coverCrew, type Simulation } from './operations.ts'
import { assignRelay, closing, fieldNote, opening, recordRelay, type Reply } from './relay.ts'
import { useLink } from './link.tsx'
import './relay.css'

export function CallDuty({ r, dirty }: { r: Simulation; dirty: boolean }) {
  const { live } = useLink()
  const id = dirty ? undefined : live.cover
  const gap = !id && !r.scheduledRest
  if (!gap && !id && (dirty || !live.requested)) return null
  const field = dirty ? undefined : live.field
  const start = r.calls[0].finish,
    end = r.calls[1].start
  const owner = id ? person(id).name : gap ? '김민수' : '지원 요청 중'
  const from = 1440 + opening,
    until = 1440 + closing
  const spans = [
    [start, from, '김민수'],
    [from, until, owner],
    [until, end, '김민수'],
  ] as const
  const returned = field?.state === 'returned' ? field : undefined
  return (
    <section className="relayWindow" aria-label="검수 사이 호출 담당">
      <div>
        <small>
          <Radio size={16} /> 이지현 반장 · 가상 사례 {dirty ? ' / 변경안' : ' / 4월 3일 새벽'}
        </small>
        <h2>
          {gap
            ? '대기 ' + compact(r.waiting) + ', 왜 쉴 수 없을까요?'
            : field
              ? fieldNote(field)
              : '새벽 2시 호출 담당을 확인하세요'}
        </h2>
        <p>
          {gap
            ? '호출에 바로 답해야 합니다. 대신 받을 사람이 있어야 쉴 수 있습니다.'
            : field?.state === 'returned'
              ? time(field.start) +
                ' 인계 → ' +
                time(field.finish) +
                ' 복귀 · 편성 60분과 비교한 가상 기록입니다.'
              : field
                ? '현장 기록은 월간 통계와 분리합니다. 아래 근무표는 편성 기준입니다.'
                : id
                  ? '한 시간은 편성값입니다. 실제 인계와 복귀는 따로 기록하세요.'
                  : '예정된 휴게 시간에 호출을 맡을 사람을 요청했습니다.'}
        </p>
      </div>
      <div>
        <div className="relayLegend">
          <b>호출 담당 · 편성 대기 {compact(r.waiting)}</b>
          <span>
            {time(start)} 첫 검수 종료 → {time(end)} 다음 검수
          </span>
        </div>
        <div className="relayStrip">
          {spans.map(
            ([a, b, who]) =>
              b > a && (
                <div
                  key={a}
                  className={a === from ? (id ? 'covered' : 'open') : ''}
                  style={{ flexGrow: b - a }}
                >
                  <b>{who}</b>
                  <small>
                    {time(a)}–{time(b)}
                  </small>
                </div>
              ),
          )}
        </div>
        {returned && (
          <div className="relayActual">
            <span>02시대 기록</span>
            <div className="relayMeter" aria-hidden="true">
              <i
                style={{
                  left: ((returned.start - opening) / 60) * 100 + '%',
                  width: ((returned.finish - returned.start) / 60) * 100 + '%',
                }}
              />
            </div>
            <b>{returned.finish - returned.start} / 60분</b>
          </div>
        )}
      </div>
    </section>
  )
}

function Candidates() {
  const { live, send } = useLink()
  const [id, choose] = useState(coverCrew[0]?.id ?? '')
  const [qualified, check] = useState(false)
  const answer = live.replies?.[id]
  function reply(value: Reply) {
    check(false)
    send({ ...live, replies: { ...live.replies, [id]: value } }, '지원자 응답을 기록했습니다.')
  }
  const none = coverCrew.every((p) => live.replies?.[p.id] === '불가')
  return (
    <div className="reliefBox relayForm">
      <h3>
        <Coffee />
        {live.requested ? '근로자 휴게 지원 요청' : '새벽 2시 교대 공백'}
      </h3>
      <small>02:00–03:00 · 당일 미배정 A조 · 개인 수면·피로 비공개</small>
      <label>
        호출 담당 후보
        <select
          aria-label="휴게 지원자"
          value={id}
          onChange={(e) => {
            choose(e.target.value)
            check(false)
          }}
        >
          {coverCrew.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      {id && (
        <>
          <small>후보에게 연락한 결과를 선택하세요 · 가상 응답</small>
          <div className="relayAnswer">
            {(['가능', '불가'] as const).map((v) => (
              <button key={v} className="outline" aria-pressed={v === answer} onClick={() => reply(v)}>
                투입 {v}
              </button>
            ))}
          </div>
        </>
      )}
      {none ? (
        <strong>가능한 후보가 없습니다. 책임자와 추가 인력이나 시간 변경을 협의하세요.</strong>
      ) : answer === '불가' ? (
        <strong>확정을 보류하고 다른 후보에게 연락하세요.</strong>
      ) : answer === '가능' ? (
        <label className="relayAgree">
          <input type="checkbox" checked={qualified} onChange={(e) => check(e.target.checked)} />
          자격과 02시 도착 가능 여부를 확인했습니다.
        </label>
      ) : (
        <small>미응답 · 미배정만으로는 지원을 확정할 수 없습니다.</small>
      )}
      <button
        className="primary"
        disabled={!qualified || answer !== '가능'}
        onClick={() =>
          send(assignRelay(live, id, qualified), '지원 확정 · 새 배정을 다시 확인해 주세요.')
        }
      >
        지원 확정
      </button>
    </div>
  )
}

function FieldLog() {
  const { live, send } = useLink()
  const f = live.field
  const started = f?.state === 'started'
  const [at, setAt] = useState('')
  const [h, m] = at.split(':').map(Number)
  const minute = h * 60 + m
  const action = started ? 'return' : 'start'
  const next = recordRelay(live, action, minute)
  const lower = started ? f.start + 1 : opening,
    upper = started ? closing : closing - 1
  return (
    <div className="reliefBox relayForm">
      <h3>{person(live.cover!).name} · 02:00–03:00 지원 확정</h3>
      <small>
        {live.replies?.[live.cover!] === '가능'
          ? '지원자 가능 응답 · 자격 확인'
          : '기존 배정 · 지원자 응답 기록 없음'}{' '}
        / {live.seen ? '근로자 수신 완료' : '근로자 재확인 대기'}
      </small>
      {!live.seen ? (
        <p>근로자가 새 배정을 확인하면 현장 기록을 입력할 수 있습니다.</p>
      ) : (
        <>
          <strong role="status">{fieldNote(f)}</strong>
          {(!f || started) && (
            <>
              <label>
                {started ? '실제 복귀 시각' : '실제 호출 인계 시각'}
                <input
                  type="time"
                  min={time(lower)}
                  max={time(upper)}
                  value={at}
                  onChange={(e) => setAt(e.target.value)}
                />
              </label>
              <small>
                {time(lower)}–{time(upper)} 범위 · 현장 확인 후 직접 입력
              </small>
              {at && next === live && <strong>시각을 다시 확인하세요.</strong>}
              <button
                className="primary"
                disabled={next === live}
                onClick={() => {
                  send(next, started ? '복귀를 기록했습니다.' : '인계를 기록했습니다.')
                  setAt('')
                }}
              >
                {started ? '복귀 기록' : '인계 기록'}
              </button>
            </>
          )}
          {f?.state === 'returned' && (
            <small>
              {time(f.start)} 인계 → {time(f.finish)} 복귀 · 편성 60분
            </small>
          )}
          {(f?.state === 'missed' || (f?.state === 'returned' && f.finish - f.start < 60)) && (
            <small>부족한 휴게 시간은 현장 책임자와 다시 조율하세요.</small>
          )}
          {f ? (
            <button
              className="link"
              onClick={() => {
                if (window.confirm('이 배정의 현장 기록만 지우고 다시 입력할까요?')) {
                  send(recordRelay(live, 'clear'), '현장 기록을 초기화했습니다.')
                  setAt('')
                }
              }}
            >
              현장 기록 다시 입력
            </button>
          ) : (
            <button
              className="outline"
              onClick={() => {
                if (
                  window.confirm(
                    '실제로 휴게를 갖지 못한 경우에만 기록하세요. 휴게 미실시로 기록할까요?',
                  )
                )
                  send(recordRelay(live, 'miss'), '휴게 미실시를 기록했습니다.')
              }}
            >
              휴게 미실시 기록
            </button>
          )}
        </>
      )}
    </div>
  )
}
export function RelayPanel() {
  const { live } = useLink()
  if (live.cover) return <FieldLog key={live.version} />
  return live.requested || live.conditions.shortage ? <Candidates key={live.version} /> : null
}
