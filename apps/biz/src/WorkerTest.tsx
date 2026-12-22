import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  Check,
  CircleCheck,
  Clock3,
  Link2,
  Moon,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'
import { createBridge, type BridgeView } from './demoBridge.js'
import './workerTest.css'

type Session = NonNullable<BridgeView['data']>
type Manager = ReturnType<typeof createBridge>
const workerUrl = 'https://swimpyo.github.io/#biz-test'
const clean = (text: string) => text.replace(/[\s-]/g, '').toUpperCase()
const valid = (code: string) => /^[0-9A-Z]{10}$/.test(code)
const labels = ['요청 접수', '지원 배정', '배정 확인', '휴게 기록']
const progress = { ready: 0, requested: 1, assigned: 2, confirmed: 3, done: 4 }

function BreakTime({ minutes, start, end }: { minutes: number; start: string; end: string }) {
  const delay = Number(start.slice(3, 5))
  return (
    <div className="wtTime">
      <div className="flex wrap">
        <strong>휴게 {minutes}분</strong>
        <b>{minutes === 60 ? '계획 충족' : 60 - minutes + '분 부족'}</b>
      </div>
      <div className="wtBar" aria-hidden="true">
        <i style={{ marginLeft: (delay / 60) * 100 + '%', width: (minutes / 60) * 100 + '%' }} />
      </div>
      <div className="flex">
        <small>02:00</small>
        <small>
          {start} 인계 → {end} 복귀
        </small>
        <small>03:00</small>
      </div>
    </div>
  )
}

function Action({ data, bridge, locked }: { data: Session; bridge: Manager; locked: boolean }) {
  const [support, select] = useState<'손현우' | '강민지'>('손현우')
  const [checked, verify] = useState(false)
  const [start, setStart] = useState('02:15')
  const [end, setEnd] = useState('03:00')
  const canSave = start >= '02:00' && start < end && end <= '03:00'
  const elapsed = end === '03:00' ? 60 : Number(end.slice(3, 5))
  const minutes = elapsed - Number(start.slice(3, 5))

  switch (data.status) {
    case 'ready':
      return (
        <>
          <h2>김민수 님의 지원 요청을 기다리고 있어요</h2>
          <p>근로자 화면에서 호출 교대를 요청하면 이곳에 자동으로 표시됩니다.</p>
        </>
      )
    case 'requested':
      return (
        <>
          <h2>“호출 교대가 필요해요”</h2>
          <p>김민수 님이 쉬는 동안 무전을 대신 받을 지원자를 한 명 배정하세요.</p>
          <label className="wtSelect">
            지원자
            <select
              aria-label="지원자"
              value={support}
              disabled={locked}
              onChange={(e) => {
                select(e.target.value === '손현우' ? '손현우' : '강민지')
                verify(false)
              }}
            >
              <option>손현우</option>
              <option>강민지</option>
            </select>
          </label>
          <label className="wtCheck">
            <input
              type="checkbox"
              checked={checked}
              disabled={locked}
              onChange={(e) => verify(e.target.checked)}
            />
            지원 자격과 도착 가능 여부를 확인했습니다
          </label>
          <button
            className="primary"
            disabled={locked || !checked}
            onClick={() => bridge.assign(support)}
          >
            지원자 배정 <ArrowRight />
          </button>
        </>
      )
    case 'assigned':
      return (
        <>
          <h2>{data.support} 님 배정 · 근로자 확인 대기</h2>
          <p>
            김민수 님의 화면에 변경 배정을 보냈습니다. 근로자 화면에서 배정을 확인하면 인계와 복귀 시각을
            기록할 수 있습니다.
          </p>
        </>
      )
    case 'confirmed':
      return (
        <>
          <h2>김민수 님이 배정을 확인했습니다</h2>
          <p>지원자 {data.support} 님에게 호출을 넘긴 시각과 복귀한 시각을 기록하세요.</p>
          <div className="wtFields">
            <label>
              실제 인계
              <input
                type="time"
                min="02:00"
                max="02:59"
                required
                value={start}
                disabled={locked}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <label>
              실제 복귀
              <input
                type="time"
                min="02:01"
                max="03:00"
                required
                value={end}
                disabled={locked}
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
          </div>
          {canSave ? (
            <small>
              저장 전 미리보기 · 휴게 {minutes}분
              {minutes < 60 ? ' · ' + (60 - minutes) + '분 부족' : ' · 계획 충족'}
            </small>
          ) : (
            <p role="alert">02:00~03:00 안에서 복귀 시각을 인계보다 늦게 입력하세요.</p>
          )}
          <button
            className="primary"
            disabled={locked || !canSave}
            onClick={() => bridge.record(start, end)}
          >
            <Check /> 인계·복귀 저장
          </button>
        </>
      )
    case 'done':
      return (
        <>
          <h2>
            <CircleCheck size={21} /> 교대 기록 완료 · 지원자 {data.support} 님
          </h2>
          {data.minutes !== null && data.start && data.end ? (
            <>
              <BreakTime minutes={data.minutes} start={data.start} end={data.end} />
              <p>
                {data.minutes === 60
                  ? '계획한 휴게 한 시간을 모두 확보했습니다.'
                  : '남은 ' +
                    (60 - data.minutes) +
                    '분은 현장과 다시 조율하세요. 다음 편성에서 이 시간의 교대 인원을 확인하세요.'}
              </p>
            </>
          ) : (
            <p>휴게 시간 미확인 · 새로고침으로 기록을 확인하세요.</p>
          )}
        </>
      )
  }
}

export function WorkerTest() {
  const bridge = useMemo(() => createBridge('manager'), [])
  const [view, setView] = useState<BridgeView | null>(null)
  const [code, setCode] = useState('')
  const [invalid, setInvalid] = useState(false)
  useEffect(() => {
    const stop = bridge.watch(setView)
    // 이미 이 페이지에 있을 때 새 연결 링크를 붙여 넣은 경우에도 한 번만 사용한다.
    function readLink() {
      if (!location.hash.startsWith('#worker-test?')) return
      const pair = new URLSearchParams(location.hash.slice('#worker-test?'.length)).get('pair')
      history.replaceState(history.state, '', '#worker-test')
      if (pair === null) return
      const next = clean(pair)
      setInvalid(!valid(next))
      if (valid(next)) void bridge.join(next)
    }
    readLink()
    window.addEventListener('hashchange', readLink)
    return () => {
      window.removeEventListener('hashchange', readLink)
      stop()
    }
  }, [bridge])
  const data = view?.data
  const busy = !view || view.busy
  const connected = view?.connected
  const step = data ? progress[data.status] : -1
  const expires =
    data &&
    new Date(data.expiresAt).toLocaleTimeString('ko-KR', {
      timeZone: 'Asia/Seoul',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
  const leave = () => {
    setCode('')
    setInvalid(false)
    void bridge.leave()
  }
  return (
    <div className="wt">
      <div className="flex wrap">
        <h1>근로자 연동 테스트</h1>
        <a href={workerUrl} className="outline" referrerPolicy="no-referrer">
          <Smartphone size={17} /> 근로자 화면으로 <ArrowRight size={17} />
        </a>
      </div>
      <section className="wtCard card">
        <div className="wtJob">
          <div>
            <span>
              <Moon size={16} /> 12월 22일 · 야간 A조
            </span>
            <h2>김민수 님의 호출 교대</h2>
            <p>근무 20:00 ~ 익일 08:00</p>
          </div>
          <div>
            <span>
              <Clock3 size={16} /> 예정 휴게 · 60분
            </span>
            <strong>익일 02:00 ~ 03:00</strong>
            {data && data.minutes === null && <p>실제 휴게 미확인</p>}
          </div>
        </div>
        <div className="wtBody">
          {view?.error && <p role="alert">{view.error}</p>}
          {invalid && (
            <p role="alert">
              연결 코드가 올바르지 않습니다. 근로자 화면에서 새 링크를 열거나 10자 코드를 입력하세요.
            </p>
          )}
          {!data ? (
            <form
              className="wtJoin"
              onSubmit={(e) => {
                e.preventDefault()
                if (!busy && valid(code)) void bridge.join(code)
              }}
            >
              <h2>근로자 화면의 연결 코드를 입력하세요</h2>
              <p>
                같은 기기에서는 위의 ‘근로자 화면으로’를 눌러 시작하세요. 다른 기기에서는 근로자 화면에
                표시된 코드를 사용하세요.
              </p>
              <div>
                <input
                  aria-label="연결 코드"
                  placeholder="영문·숫자 10자"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  value={code}
                  disabled={busy}
                  onChange={(e) => {
                    setCode(clean(e.target.value))
                    setInvalid(false)
                  }}
                />
                <button type="submit" className="primary" disabled={busy || !valid(code)}>
                  <Link2 />
                  {busy ? '연결 중' : '연결하기'}
                </button>
              </div>
              <small>
                {code && !valid(code)
                  ? '하이픈을 제외한 영문·숫자 10자를 확인하세요.'
                  : '코드는 발급 후 최대 10분, 연동 테스트는 최대 1시간 동안 유효합니다.'}
              </small>
            </form>
          ) : (
            <>
              <ol className="wtTrack" aria-label="호출 교대 진행 단계">
                {labels.map((label, index) => (
                  <li
                    key={label}
                    aria-current={index === step ? 'step' : undefined}
                    className={index < step ? 'wtDone' : ''}
                  >
                    {index < step ? <Check size={15} aria-label="완료" /> : index + 1} {label}
                  </li>
                ))}
              </ol>
              <div className="wtAction" key={data.expiresAt} aria-live="polite">
                <Action data={data} bridge={bridge} locked={busy || !!view?.error || !connected} />
              </div>
            </>
          )}
        </div>
        {(connected || data) && (
          <div className="wtFoot flex wrap">
            <small>
              {view?.error || !connected ? '연결 확인 필요' : '자동 동기화 중'}
              {expires && ' · ' + expires + '까지 (한국 시각)'}
            </small>
            <div className="row">
              <button className="link" disabled={busy} onClick={() => bridge.refresh()}>
                <RefreshCw /> 새로고침
              </button>
              <button className="wtLeave" disabled={busy} onClick={leave}>
                연결 해제
              </button>
            </div>
          </div>
        )}
      </section>
      <small className="wtNotice">
        <ShieldCheck size={19} />
        <span>
          가상 근무 연습입니다. 두 화면에 요청·배정·휴게 결과만 공유하며 수면·피로 점수는 공유하지
          않습니다. 현장 연락이나 기존 근무표·월간 통계에는 반영되지 않습니다.
          {connected && ' 연결 해제는 이 관리자 화면에만 적용됩니다.'}
        </span>
      </small>
    </div>
  )
}
