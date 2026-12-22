import { apikey } from './demoBridge.js'
import { useEffect, useState, useRef } from 'react'
import { ArrowRight, Check, Clock, UserRoundCheck, ArrowLeftRight } from 'lucide-react'
import { Head, useBiz } from './ui.tsx'
import './shiftChange.css'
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
export function ChangeEntry() {
  const { go } = useBiz()
  return (
    <button className="changeEntry" onClick={() => go('shift-change')}>
      <ArrowLeftRight />
      <span>근무 조정 시연</span>
      <strong>
        {sessionStorage.getItem(store) ? '연결한 요청 확인' : '피로 누적 요청 · 대체 인력 배정'}
      </strong>
      <ArrowRight />
    </button>
  )
}
export function ShiftChange() {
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
      const remote = location.hostname === 'ionholic.github.io'
      const payload = {
        role: 'manager',
        key: key(),
        op,
        version: data?.version,
        code: invite,
        name: pick,
      }
      const url = remote
        ? 'https://qvhaikojlfpzzmcaucke.supabase.co/rest/v1/rpc/swimpyo_shift_change'
        : '/api/shift-change'
      const r = await fetch(url, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        method: 'POST',
        headers: { ...(remote ? { apikey } : {}), 'Content-Type': 'application/json' },
        signal: AbortSignal.any([task.signal, AbortSignal.timeout(7000)]),
        body: JSON.stringify(remote ? { payload } : payload),
      })
      if (!r.ok) throw Error()
      const next = await r.json()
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
  return (
    <div className="changePage">
      <Head title="근무 조정 요청" caption="12월 22일 야간 · 가상 배정 1건 · 개인 수면·피로 점수 비공개">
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
          {data.stage === 'requested' && (
            <section className="panel card">
              <h2>
                대기근무자 추천 <small>배정 가능 {eligible.length}명</small>
              </h2>
              <p className="changeSub">
                최근 7일 업무 부담이 낮은 순입니다. 동점이면 연속 고강도가 적고 휴식 간격이 긴 사람을
                우선합니다.
              </p>
              <details>
                <summary>추천 및 제외 기준</summary>업무 부담은 작업 시간과 강도를 곱한 합계입니다.
                대기·자격 충족자 중 휴식 12시간 미만, 부담 80점·시간 이상, 연속 고강도 3회 이상 또는
                거절한 사람은 제외합니다. 시연용 기준입니다.
              </details>
              <div className="changeList" role="group" aria-label="대체 근무 후보">
                {data.candidates.map((c, i) => (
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
              {eligible.length ? (
                <button
                  className="primary offerAction"
                  disabled={busy || !pick}
                  onClick={() => send('offer')}
                >
                  {pick} 님에게 대체 근무 제안 <ArrowRight />
                </button>
              ) : (
                <p className="warn">
                  가능한 대기자가 없습니다. 기존 배정을 유지하고 추가 인력 또는 휴게 지원을 검토하세요.
                </p>
              )}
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
