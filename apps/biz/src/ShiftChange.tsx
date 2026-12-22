import {ShiftProof} from './RequestProof.tsx'
import { apikey } from './demoBridge.js'
import { useEffect, useState, useRef } from 'react'
import { ArrowRight, Check, Clock, UserRoundCheck, ArrowLeftRight } from 'lucide-react'
import { Head, useBiz } from './ui.tsx'
import './shiftChange.css'
import { MinsuManagerDemo } from './MinsuManagerDemo.tsx'
type Candidate = {
  name: string
  load: number
  heavy: number
  rest: number
  status: string
  qualified: boolean
  blocked: string
}
type Case = {
  stage: 'requested' | 'offered' | 'accepted' | 'final' | 'cancelled'
  version: number
  key: string
  shared?: { status?: 'poor'; sleepMinutes?: number; fatigue?: number; trend?: number[]; note?: string }
  consecutiveHigh?: number
  reason: string
  name?: string
  offer?: string
  candidates: Candidate[]
  declined: string[]
  roster: { name: string; duty: string }[]
  slot: { job: string; start: string; end: string; grade: number }
}
const store = 'shift-change.v1.manager'
const personal = location.port === '8291' ? 'http://127.0.0.1:8292/' : 'https://swimpyo.github.io/'
const stages = {
  requested: '대기근무자 선택',
  offered: '수락 대기',
  accepted: '최종 확인',
  final: '배정 완료',
  cancelled: '요청 취소',
}
const badCode = '사용했거나 만료된 코드입니다. 사용자 화면의 새 코드를 확인하세요.'
const nextAction = {
  requested: '근무 조정 검토 필요',
  offered: '대체 근무 수락 대기',
  accepted: '관리자 확정 필요',
  final: '조정 완료 · 김민수 휴무',
  cancelled: '요청 취소 · 기존 근무 유지',
}
function Segments({ value, count }: { value: number; count: number }) {
  return (
    <div className="shiftSegments" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} className={i < value ? 'filled' : ''} />
      ))}
    </div>
  )
}
function Review({ data }: { data: Case }) {
  const shared = data.shared
  const high = data.consecutiveHigh
  const pending = data.stage === 'requested'
  return (
    <section className="card shiftReview" aria-label="요청 당시 근무 상태">
      <div className="reviewHeading">
        <h2>{nextAction[data.stage]}</h2>
        <span>요청 당시 · 가상 근무 기록</span>
      </div>
      {data.stage !== 'final' &&
        (shared ? (
          <section className="sharedSnapshot" aria-label="근로자 공유 정보">
            <h3>직접 공유한 정보 · {Object.keys(shared).length}건</h3>
            <div className="sharedGrid">
              {shared.status && (
                <div data-field="status">
                  <span>컨디션 상태</span>
                  <b className="reviewPoor">나쁨</b>
                </div>
              )}
              {shared.sleepMinutes != null && (
                <div data-field="sleepMinutes">
                  <span>최근 수면 시간</span>
                  <b>
                    {Math.floor(shared.sleepMinutes / 60)}시간 {shared.sleepMinutes % 60}분
                  </b>
                  <div className="sleepLine" aria-hidden="true">
                    <i style={{ width: (shared.sleepMinutes / 720) * 100 + '%' }} />
                  </div>
                  <small>0 – 12시간</small>
                </div>
              )}
              {shared.fatigue != null && (
                <div data-field="fatigue">
                  <span>자가 피로도</span>
                  <b>{shared.fatigue} / 10</b>
                  <Segments value={shared.fatigue} count={10} />
                </div>
              )}
              {shared.trend && (
                <div data-field="trend">
                  <span>지난 7일 컨디션 · 12월</span>
                  <div className="trendBars">
                    {shared.trend.map((v, i) => (
                      <div key={i}>
                        <small>{['', '나쁨', '보통', '좋음'][v]}</small>
                        <i
                          style={{
                            height: v * 10,
                            background: ['', '#bc4d2f', '#bf8213', '#008578'][v],
                          }}
                        />
                        <small>{15 + i}일</small>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {shared.note && (
              <div data-field="note">
                <span>추가 의견</span>
                <p>{shared.note}</p>
              </div>
            )}
          </section>
        ) : (
          <p>컨디션 정보 미공유</p>
        ))}
      <div className="reviewMetrics">
        <div>
          <span>연속 고강도 근무</span>
          <b>
            {high == null ? '기록 없음' : high + '회'}{' '}
            {high != null && high >= 3 && <small>검토 기준 3회 도달</small>}
          </b>
          {high != null && <Segments value={high} count={3} />}
        </div>
        <div>
          <span>조정 대상 근무 강도</span>
          <b>
            {data.slot.grade} / 5{' '}
            <small>
              {data.slot.start} – 익일 {data.slot.end}
            </small>
          </b>
          <Segments value={data.slot.grade} count={5} />
        </div>
      </div>
      {pending && (
        <p>
          {high != null && high >= 3 ? '고강도 근무가 ' + high + '회 이어졌습니다. ' : ''}요청 사유와
          근무 이력을 확인한 뒤 대체 근무자를 선택하세요.
        </p>
      )}
    </section>
  )
}
async function managerCall(fields: Record<string, unknown>, signal: AbortSignal) {
  const payload = { ...fields, role: 'manager' }
  const remote = location.hostname === 'ionholic.github.io'
  const url = remote
    ? 'https://qvhaikojlfpzzmcaucke.supabase.co/rest/v1/rpc/swimpyo_shift_change'
    : '/api/shift-change'
  const r = await fetch(url, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    method: 'POST',
    headers: { ...(remote ? { apikey } : {}), 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify(remote ? { payload } : payload),
  })
  if (!r.ok) throw Error()
  const result = await r.json()
  // 기존 시연 서버의 이전 교대 시간도 동일한 근무표 기준으로 표시한다.
  if (result.slot?.date === '2026-12-22') Object.assign(result.slot, { start: '19:00', end: '06:00' })
  return result
}
export function ChangeEntry() {
  const { go } = useBiz()
  const [stage, setStage] = useState<Case['stage']>()
  useEffect(() => {
    const key = sessionStorage.getItem(store)
    if (!key) return
    let stopped = false
    let running = false
    const poll = async () => {
      if (document.hidden || running) return
      running = true
      try {
        const next = await managerCall({ key, op: 'read' }, AbortSignal.timeout(7000))
        if (stopped || key !== sessionStorage.getItem(store)) return
        if (next.error === 'expired') sessionStorage.removeItem(store)
        setStage(next.stage)
      } catch {
        if (!stopped) setStage(undefined)
      } finally {
        running = false
      }
    }
    void poll()
    const timer = setInterval(poll, 10000)
    document.addEventListener('visibilitychange', poll)
    return () => {
      stopped = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [])
  return (
    <button className="changeEntry" onClick={() => go('shift-change')}>
      <ArrowLeftRight />
      <span>근무 조정 시연</span>
      <strong>
        {stage
          ? nextAction[stage]
          : sessionStorage.getItem(store)
            ? '연결한 요청 확인'
            : '요청 코드 연결 · 대체 인력 배정'}
      </strong>
      <ArrowRight />
    </button>
  )
}
export function ShiftChange() {
  const [demo, setDemo] = useState(false)
  const [data, setData] = useState<Case | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [code, setCode] = useState('')
  const [pick, setPick] = useState('')
  const [checked, setChecked] = useState(false)
  const lock = useRef(false)
  const live = useRef(true)
  const controller = useRef<AbortController | null>(null)
  const key = () => sessionStorage.getItem(store)
  async function send(op: string, invite?: string) {
    if (lock.current) return
    if (op === 'read' && !key()) return
    lock.current = true
    if (op !== 'read') setBusy(true)
    const task = new AbortController()
    controller.current = task
    try {
      const payload = {
        key: key(),
        op,
        version: data?.version,
        code: invite,
        name: pick,
      }
      const next = await managerCall(payload, AbortSignal.any([task.signal, AbortSignal.timeout(7000)]))
      if (!live.current || task.signal.aborted) return
      if (next.error) {
        if (next.error === 'expired') {
          sessionStorage.removeItem(store)
          setData(null)
        }
        setError(
          next.error === 'code'
            ? badCode
            : next.error === 'expired'
              ? '연결이 종료되었습니다. 새 요청을 연결하세요.'
              : '진행 상태가 변경됐습니다. 새로고침 후 확인하세요.',
        )
        return
      }
      if (op === 'join') {
        sessionStorage.setItem(store, next.key)
        sessionStorage.setItem(store + '.worker', location.hash.includes('?code=') ? 'here' : 'manual')
        sessionStorage.removeItem(store + '.standby')
        setCode('')
        history.replaceState(null, '', '#shift-change')
      }
      setError('')
      setData((prev) =>
        prev?.version === next.version && prev?.key === next.key && prev?.offer === next.offer
          ? prev
          : next,
      )
    } catch {
      if (!task.signal.aborted) setError('연결 서버를 확인하고 다시 시도하세요.')
    } finally {
      if (controller.current === task) {
        lock.current = false
        setBusy(false)
      }
    }
  }
  useEffect(() => {
    live.current = true
    function connect() {
      const initial = new URLSearchParams(location.hash.split('?')[1]).get('code')
      if (initial) {
        sessionStorage.removeItem(store)
        setData(null)
        setCode(initial)
        void send('join', initial)
      } else void send('read')
    }
    connect()
    const poll = () => {
      if (!document.hidden) void send('read')
    }
    const timer = setInterval(poll, 1500)
    window.addEventListener('hashchange', connect)
    document.addEventListener('visibilitychange', poll)
    return () => {
      live.current = false
      controller.current?.abort()
      lock.current = false
      clearInterval(timer)
      window.removeEventListener('hashchange', connect)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [])
  useEffect(() => {
    setPick(data?.candidates.find((c) => !c.blocked)?.name || '')
    setChecked(false)
  }, [data?.key, data?.version])
  function disconnect() {
    controller.current?.abort()
    sessionStorage.removeItem(store)
    setData(null)
    setError('')
    setCode('')
    history.replaceState(null, '', '#shift-change')
  }
  const workerHere = sessionStorage.getItem(store + '.worker') === 'here'
  const standbyHere = sessionStorage.getItem(store + '.standby') === data?.name
  const done = data?.stage === 'final'
  const active = data && data.stage !== 'cancelled'
  const standby = personal + '#standby' + (data?.offer ? '?code=' + data.offer : '')
  const eligible = data?.candidates.filter((c) => !c.blocked) ?? []
  if (demo) return <MinsuManagerDemo close={() => setDemo(false)} />
  return (
    <div className="changePage">
      <Head
        title="근무 조정 요청"
        caption="12월 22일 야간 · 가상 배정 1건 · 근로자가 선택한 정보만 공유"
      >
        {(!data || workerHere) && (
          <a className="outline" href={personal + '#shift-change'}>
            김민수 화면 <ArrowRight />
          </a>
        )}
        {data && (done || data.stage === 'cancelled') && (
          <button className="outline" disabled={busy} onClick={disconnect}>
            이 탭 연결 해제
          </button>
        )}
      </Head>
      <section className="card panel changeDecision">
        <h2>김민수 근무 조정 시연</h2>
        <p>가상 요청을 검토하고 동료 인수부터 변경 결과까지 관리자 화면에서 직접 확인합니다.</p>
        <button className="primary" onClick={() => setDemo(true)}>관리자 시연 시작 <ArrowRight /></button>
      </section>
      {error && (
        <div role="alert" className="notice">
          {error}{' '}
          <button className="link" onClick={() => send('read')}>
            새로고침
          </button>
        </div>
      )}
      {!data ? (
        <section className="card panel changeConnect">
          <UserRoundCheck size={36} />
          <h2>근로자 요청 연결</h2>
          <p>
            김민수 화면에서 근무 조정을 요청한 뒤 ‘관리자 화면 열기’를 누르세요. 다른 창에서는 일회용
            코드를 입력하세요.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void send('join', code.trim().toUpperCase())
            }}
          >
            <input
              aria-label="근무 조정 연결 코드"
              placeholder="12자리 연결 코드"
              maxLength={12}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <button className="primary" disabled={busy || code.trim().length !== 12}>
              요청 연결
            </button>
          </form>
          <a className="link" href={personal + '#shift-change'}>
            사용자 시연 시작 <ArrowRight />
          </a>
        </section>
      ) : (
        <>
          <section className="changeHero">
            <div>
              <small>
                A조 · {data.slot.job} · 강도 {data.slot.grade}/5
              </small>
              <h2>
                김민수 <span>{data.reason}</span>
              </h2>
              <p>
                <Clock size={15} /> 12월 22일 {data.slot.start} – 익일 {data.slot.end}
              </p>
            </div>
            <strong role="status">{stages[data.stage]}</strong>
          </section>
          {active && (
            <ol className="changeSteps">
              {['요청 접수', '대체 제안', '근무 수락', '최종 확정'].map((x, i) => {
                const step = ['requested', 'offered', 'accepted', 'final'].indexOf(data.stage)
                return (
                  <li
                    key={x}
                    className={i <= step ? 'passed' : ''}
                    aria-current={step === i ? 'step' : undefined}
                  >
                    <span>{i <= step ? <Check size={16} /> : i + 1}</span> {x}
                  </li>
                )
              })}
            </ol>
          )}
          {active && <Review data={data} />}
          {active && !done && data.stage!=='cancelled' && location.hostname==='ionholic.github.io' && <ShiftProof key={data.key} manager={data.key}/>}
          {data.stage === 'requested' && (
            <section className="panel card">
              <h2>
                대기근무자 추천 <small>배정 가능 {eligible.length}명</small>
              </h2>
              <p className="changeSub">
                최근 7일 업무 부담이 낮은 순입니다. 막대의 세로선은 제외 기준인 80점·시간입니다. 동점이면
                연속 고강도가 적고 휴식 간격이 긴 사람을 우선합니다.
              </p>
              <details>
                <summary>추천 및 제외 기준</summary>업무 부담은 작업 시간과 강도를 곱한 합계입니다.
                대기·자격 충족자 중 휴식 12시간 미만, 부담 80점·시간 이상, 연속 고강도 3회 이상 또는
                거절한 사람은 제외합니다. 시연용 기준입니다.
              </details>
              {[eligible, data.candidates.filter((c) => c.blocked)].map((group, index) => {
                const blocked = index === 1
                if (blocked && !group.length) return null
                return (
                  <div key={index}>
                    {blocked && <h3 className="excludedTitle">배정 제외 · {group.length}명</h3>}
                    <div
                      className="changeList"
                      role="group"
                      aria-label={blocked ? '제외된 후보' : '대체 근무 후보'}
                    >
                      {group.map((c, i) => (
                        <button
                          key={c.name}
                          disabled={!!c.blocked || busy}
                          aria-pressed={pick === c.name}
                          onClick={() => setPick(c.name)}
                        >
                          <span>
                            <b>{c.name}</b>
                            <small>
                              {c.status} · {c.qualified ? '자격 충족' : '자격 미충족'}
                            </small>
                          </span>
                          <span>
                            업무 부담<b>{c.load}점·시간</b>
                            <i className="loadTrack" aria-hidden="true">
                              <i style={{ width: Math.min(100, (c.load / 120) * 100) + '%' }} />
                            </i>
                          </span>
                          <span>
                            연속 고강도<b>{c.heavy}회</b>
                          </span>
                          <span>
                            휴식 간격<b>{c.rest}시간</b>
                          </span>
                          <strong>{c.blocked || (i === 0 ? '1순위 추천' : i + 1 + '순위')}</strong>
                        </button>
                      ))}
                    </div>
                    {!blocked &&
                      (eligible.length ? (
                        <button
                          className="primary offerAction"
                          disabled={busy || !pick}
                          onClick={() => send('offer')}
                        >
                          {pick} 님에게 대체 근무 제안 <ArrowRight />
                        </button>
                      ) : (
                        <p className="warn">
                          가능한 대기자가 없습니다. 기존 배정을 유지하고 추가 인력 또는 휴게 지원을
                          검토하세요.
                        </p>
                      ))}
                  </div>
                )
              })}
            </section>
          )}
          {data.stage === 'offered' && (
            <section className="panel card changeDecision">
              <h2>{data.name} 님에게 대체 근무를 제안했습니다</h2>
              <p>수락과 최종 확정 전에는 김민수 님의 근무가 유지됩니다.</p>
              {data.offer && (
                <p>
                  다른 창에서 사용할 일회용 코드　<code>{data.offer}</code>
                </p>
              )}
              <div className="row wrap">
                {(data.offer || standbyHere) && (
                  <a
                    className="primary"
                    href={standby}
                    onClick={() => sessionStorage.setItem(store + '.standby', data.name || '')}
                  >
                    대기근무자 화면 열기 <ArrowRight />
                  </a>
                )}
                <button
                  className="outline"
                  disabled={busy}
                  onClick={() => {
                    sessionStorage.removeItem(store + '.standby')
                    void send('withdraw')
                  }}
                >
                  제안 회수
                </button>
              </div>
            </section>
          )}
          {active && (
            <section className="panel card changeDecision">
              <h2>{done ? '변경된 근무표' : '현재 근무표'} · 12월 22일</h2>
              <div className="changeRoster">
                {data.roster.map((r) => (
                  <div key={r.name}>
                    <b>{r.name}</b>
                    <span>
                      {done && r.name === '김민수'
                        ? '야간 검수 → '
                        : done && r.name === data.name
                          ? '대기 → '
                          : ''}
                      {r.duty}
                    </span>
                  </div>
                ))}
              </div>
              <p>
                필수 인원 3명 · 투입{' '}
                {data.roster.filter((r) => !['휴무', '대기'].includes(r.duty)).length}명
              </p>
              {data.stage === 'accepted' && (
                <>
                  <label>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => setChecked(e.target.checked)}
                    />{' '}
                    {data.name} 님의 수락을 확인했습니다. 김민수 님은 휴무, {data.name} 님은 야간 검수로
                    변경합니다.
                  </label>
                  <button
                    className="primary"
                    disabled={!checked || busy}
                    onClick={() => send('finalize')}
                  >
                    근무표 변경 확정
                  </button>
                </>
              )}
              {done && (
                <div className="row wrap">
                  {workerHere && (
                    <a className="primary" href={personal + '#shift-change'}>
                      김민수 변경 결과 확인
                    </a>
                  )}
                  {standbyHere && (
                    <a className="outline" href={standby}>
                      {data.name} 근무표 확인
                    </a>
                  )}
                  {(!workerHere || !standbyHere) && (
                    <p>연결된 근로자 화면에서 변경된 근무표를 확인하세요.</p>
                  )}
                </div>
              )}
            </section>
          )}
          {!active && <p>근로자가 요청을 취소했습니다. 기존 근무표는 그대로입니다.</p>}
        </>
      )}
      <small>
        시연은 요청 후 1시간 동안 유지됩니다. 다른 창에서 연결했다면 해당 창에서 역할별 결과를
        확인하세요. 월간 편성과 휴게 지원 연동 테스트는 별도로 유지됩니다.
      </small>
    </div>
  )
}
