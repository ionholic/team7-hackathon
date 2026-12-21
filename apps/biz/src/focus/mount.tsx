import { useEffect, useState, useRef, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronRight,
  CloudSun,
  LayoutDashboard,
  MoonStar,
  Sunrise,
  X,
  Check,
  ShieldCheck,
  Clock3,
} from 'lucide-react'
import {
  initial,
  read,
  update,
  team,
  actual,
  load,
  role,
  hm,
  ordered,
  owner,
  assigned,
  mainTask,
  candidates,
  date,
  next,
  coreId,
  relief,
  shipDays,
  arrivalNote,
  timeLog,
  current,
  mark,
  recount,
  type Ops,
  type Event,
} from './field.ts'
import { myId } from '../roster.ts'
import { Personal } from './Personal.tsx'
import { Patterns } from './Patterns.tsx'
import { Roster } from './Roster.tsx'
import { Port } from './Port.tsx'
import './focus.css'
const tabs = [
  ['manager', '오늘 현황', LayoutDashboard],
  ['manager/roster', '근무표', CalendarDays],
  ['manager/month', '월간 분석', ChartNoAxesCombined],
  ['manager/port', '선박·날씨', CloudSun],
] as const
const mine = [
  ['worker', '오늘', Sunrise],
  ['worker/roster', '근무표', CalendarDays],
  ['worker/sleep', '수면·컨디션', MoonStar],
] as const
const path = () => location.hash.slice(1) || 'manager'
const practice = new URLSearchParams(location.search).get('practice') === '1'
function readOps() {
  if (practice) return initial()
  try {
    return read(localStorage.getItem(coreId))
  } catch {
    return initial()
  }
}
type View = 'request' | 'assign' | 'plan' | 'relief' | 'history' | 'load' | 'decline' | 'reopen' | ''
export type Actions = { s: Ops; act: (e: Event) => void; open: (v: View) => void }
function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      className="fx-dialog"
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <div className="fx-row">
          <h2>{title}</h2>
          <button className="fx-x" aria-label="닫기" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
function Assignment({ s, act, open, day }: { day: string } & Actions) {
  const list = candidates(day),
    [id, pick] = useState(list[0].p.id)
  const target = list.find((x) => x.p.id === id)!
  const pending = day === date && s.request === 'pending'
  const civil = day === date ? '12월 22일' : '12월 23일'
  return (
    <>
      <div className="fx-info">
        <b>{civil} 04:00–06:00 · 1선석</b>
        <p>컨테이너 표식을 다시 확인합니다. 김민수의 근무 종료는 오전 8시로 유지됩니다.</p>
      </div>
      <h3>업무를 이어받을 사람</h3>
      <div className="fx-options">
        {list
          .filter((x) => !x.reason)
          .map(({ p, minutes }) => (
            <button key={p.id} aria-pressed={id === p.id} onClick={() => pick(p.id)}>
              <span>
                <b>{p.name}</b>
                <small>표식 확인 가능 · 해당 시간 비어 있음</small>
              </span>
              <span>
                {hm(minutes)} → <b>{hm(minutes + 120)}</b>
              </span>
            </button>
          ))}
      </div>
      <details className="fx-fold">
        <summary>나머지 지원 인력 3명</summary>
        {list
          .filter((x) => x.reason)
          .map((x) => (
            <p key={x.p.id}>
              {x.p.name} · {x.reason}
            </p>
          ))}
      </details>
      <div className="fx-pair">
        <div>
          <small>김민수 · 고강도 예정</small>
          <b>5시간 → 3시간</b>
        </div>
        <div>
          <small>{target.p.name} · 고강도 예정</small>
          <b>
            {hm(target.minutes)} → {hm(target.minutes + 120)}
          </b>
        </div>
      </div>
      <p className="fx-help">
        두 사람의 전체 근무시간은 같습니다. 담당자와 현장 인계 가능 여부를 확인한 뒤 확정하세요.
      </p>
      <div className="fx-buttons">
        {pending && (
          <button className="fx-plain" onClick={() => open('decline')}>
            반려
          </button>
        )}
        <button className="fx-cta" onClick={() => act({ day, handover: id })}>
          {target.p.name}에게 {pending ? '조정 승인' : '배정 확정'} <Check />
        </button>
      </div>
    </>
  )
}
function Panel({ s, open, act, view }: { view: View } & Actions) {
  const close = () => open('')
  const props = { s, act, open }
  if (!view) return null
  const gap = relief(s)
  const title = {
    request: '업무 조정 요청',
    assign: s.request === 'pending' ? '업무 조정 검토' : '재확인 담당 변경',
    plan: '다음 야간 배정',
    history: '지난 휴게 기록',
    relief: '교대 공백 검토',
    load: '작업시간 계산 근거',
    decline: '조정 요청 반려',
    reopen: '조정 요청 철회',
  }[view]
  return (
    <Modal title={title} close={close}>
      {view === 'assign' || view === 'plan' ? (
        <Assignment {...props} day={view === 'assign' ? date : next} />
      ) : view === 'request' ? (
        assigned(s) || s.request === 'pending' ? (
          <>
            <p>요청 또는 배정 변경이 반영됐어요. 오늘 화면에서 확인하세요.</p>
            <button
              className="fx-cta"
              onClick={() => {
                close()
                location.hash = 'worker'
              }}
            >
              오늘 보기
            </button>
          </>
        ) : (
          <>
            <div className="fx-info">
              <small>관리자에게 보이는 내용</small>
              <h3>김민수 · 1선석</h3>
              <p>12월 22일 {mainTask} 업무를 다른 숙련자에게 배정해 주세요.</p>
            </div>
            <p className="fx-help">
              <ShieldCheck /> 수면 시간과 몸 상태 응답은 보내지 않습니다. 승인 전에는 현재 배정이
              유지됩니다.
            </p>
            <button className="fx-cta" onClick={() => act('ask')}>
              요청 보내기 <ArrowRight />
            </button>
          </>
        )
      ) : view === 'decline' || view === 'reopen' ? (
        <>
          <p>기존 04:00–06:00 배정은 김민수가 맡습니다.</p>
          <button className="fx-cta" onClick={() => act(view === 'decline' ? 'decline' : 'withdraw')}>
            {view === 'decline' ? '반려 확정' : '철회 확정'}
          </button>
        </>
      ) : view === 'load' ? (
        <>
          <div className="fx-info">
            <b>김민수 · 12/22 01:40 현재</b>
            <p>20시 출근 후 {hm(current)}이 지났습니다.</p>
          </div>
          {timeLog.map(({ name, start, end, minutes }) => (
            <p key={name}>
              {mark(start)}–{mark(end)}　{name} {hm(minutes)}
            </p>
          ))}
          <p className="fx-help">
            실작업 {hm(actual[0][0])}에는 인계와 대기가 빠집니다. 고강도 예정은 번호·봉인을 건별로
            대조하는 23–02시 3시간과 표식을 다시 확인하는 04–06시 2시간을 담당자별로 합산합니다. 피로
            측정값은 아닙니다.
          </p>
        </>
      ) : view === 'history' ? (
        <>
          <p>12월 16일 야간 · 김민수</p>
          <div className="fx-info">
            02시 교대 예정자가 다른 화물의 파손 확인을 맡았습니다. 인계와 휴게 복귀 기록이 모두 비어
            있습니다. 이후 다른 시간에 쉬었는지 당사자에게 확인한 뒤 선택하세요.
          </div>
          <div className="fx-buttons">
            <button className="fx-plain" onClick={() => act('taken')}>
              휴게 확인
            </button>
            <button className="fx-cta" onClick={() => act('no-break')}>
              미실시 확인
            </button>
          </div>
        </>
      ) : (
        <>
          <h3>02시 교대에 {gap.short}명이 부족합니다</h3>
          <p>
            교대 지원 {gap.pool}명 중 {gap.busy}명은 2선석의 벌크 화물 수량 차이로 {mark(recount.from)}
            부터 {mark(recount.from + recount.minutes)}까지 각각 현장 재계수와 장부 대조에 투입됩니다.
            남은 {gap.free}명으로는 같은 시각 휴게 예정인 {gap.scheduled}명을 모두 대체할 수 없습니다.
          </p>
          <div className="fx-info">
            <b>김민수 02:00 → 02:30</b>
            <p>
              재계수 종료 후 10분 이동을 가정해 박성호가 02:30–03:30 인계합니다. 03시부터는 나머지 4명이
              다른 4명을 지원해 여유가 없습니다.
            </p>
          </div>
          <p className="fx-help">
            재계수가 끝나고 실제 인계가 가능한지 다시 확인하세요. 이 변경은 휴게 계획에만 반영됩니다.
          </p>
          <button className="fx-cta" onClick={() => act('cover')}>
            교대 계획 반영
          </button>
        </>
      )}
    </Modal>
  )
}
function Today({ s, open }: Actions) {
  const moved = assigned(s),
    person = owner(s),
    pending = s.request === 'pending',
    rows = ordered(s)
  const [all, show] = useState(false)
  return (
    <>
      <div className="fx-row">
        <div>
          <small className="fx-kicker">광양항　/　12월 21일 야간</small>
          <h1>오늘의 근무 현황</h1>
        </div>
        <div className="fx-stamp">
          <Clock3 size={15} />
          12.22　01:40 기준
        </div>
      </div>
      <section className="fx-banner">
        <div className="fx-heroText">
          <span>
            {moved ? '배정 변경 완료' : pending ? '조정 요청 1건' : '업무 배정 검토'}　·　1선석
          </span>
          <h2>
            {moved
              ? person.name + ' 님이 새벽 재확인을 맡습니다'
              : pending
                ? '김민수 님이 재확인 업무 조정을 요청했습니다'
                : '김민수 님에게 고강도 업무 5시간이 배정됐습니다'}
          </h2>
          <p>
            {moved
              ? '김민수 5시간 → 3시간　·　' + (s.ack ? '변경 확인 완료' : '변경 확인 대기')
              : '23–02시 번호 대조에 이어 04–06시 표식 재확인까지 맡을 예정입니다.'}
          </p>
        </div>
        {!moved ? (
          <button className="fx-mint" onClick={() => open('assign')}>
            {pending ? '요청 검토' : '담당자 변경'} <ArrowRight />
          </button>
        ) : (
          <a className="fx-mint" href="#manager/roster">
            근무표 확인 <ArrowRight />
          </a>
        )}
      </section>
      <div className="fx-columns">
        <section className="fx-card">
          <div className="fx-row">
            <h2>고강도 업무 배정</h2>
            <span className="fx-tag">A조 17명</span>
          </div>
          <p className="fx-help">이번 야간에 맡은 번호 대조와 표식 재확인의 합계</p>
          <div className="fx-loads">
            {(all ? rows : [...new Set([team[0], ...(moved ? [person] : []), ...rows])].slice(0, 6)).map(
              (p) => (
                <div
                  key={p.id}
                  className={p.id === myId || (moved && p.id === person.id) ? 'chosen' : ''}
                >
                  <b>{p.name}</b>
                  <span>{role(p)}</span>
                  <div>
                    <i style={{ width: (load(p, s.lead) / 300) * 100 + '%' }} />
                  </div>
                  <strong>{hm(load(p, s.lead))}</strong>
                </div>
              ),
            )}
          </div>
          <button className="fx-link" onClick={() => show(!all)}>
            {all ? '접기' : '17명 모두 보기'} <ChevronRight />
          </button>
        </section>
        <div className="fx-stack">
          <section className="fx-card">
            <div className="fx-row">
              <h2>진행 중인 검수</h2>
              <a href="#manager/port" className="fx-link">
                선박 일정 <ChevronRight />
              </a>
            </div>
            {shipDays.slice(2, 4).map((x, i) => (
              <div className="fx-ship" key={x.ship}>
                <span className="fx-square">{x.berth}</span>
                <div>
                  <b>
                    {x.ship} · {x.cargo}
                  </b>
                  <small>{x.start.slice(-5)} 검수 시작 · 6명</small>
                </div>
                <span className={'fx-tag ' + (!i ? 'gold' : '')}>
                  {i ? '재계수 예정' : arrivalNote(x)}
                </span>
              </div>
            ))}
          </section>
          <section className="fx-card">
            <div className="fx-row">
              <h2>현장 인계</h2>
              <a href="#manager/roster" className="fx-link">
                근무표 <ChevronRight />
              </a>
            </div>
            {s.backup ? (
              <p>박성호 → 김민수 · 02:30 교대 예정</p>
            ) : (
              <>
                <p>
                  02시 교대가 <b>{relief(s).short}명 부족</b>합니다. 2선석에서 수량 차이가 발견돼 지원
                  2명이 재확인에 투입될 예정입니다.
                </p>
                <button className="fx-link" onClick={() => open('relief')}>
                  교대 공백 검토 <ChevronRight />
                </button>
              </>
            )}
          </section>
        </div>
      </div>
      <section className="fx-card fx-line">
        <div>
          <h3>김민수 · 현재까지 실작업</h3>
          <small>시작 20:00　·　현재 01:40</small>
        </div>
        <div>
          <small>실작업</small>
          <b>{hm(actual[0][0])}</b>
        </div>
        <div>
          <small>호출 대기</small>
          <b>{hm(actual[0][1])}</b>
        </div>
        <div>
          <small>인수인계</small>
          <b>{hm(timeLog[0].minutes)}</b>
        </div>
        <button className="fx-link" onClick={() => open('load')}>
          계산 근거 <ChevronRight />
        </button>
      </section>
    </>
  )
}
function Worker({ s, act, open }: Actions) {
  const moved = assigned(s),
    pending = s.request === 'pending'
  return (
    <>
      <div className="fx-row">
        <div>
          <small className="fx-kicker">12월 21일 야간 · A조</small>
          <h1>김민수 님의 근무</h1>
        </div>
        <span className="fx-stamp">12.22　01:40</span>
      </div>
      <section className="fx-banner fx-person">
        <div className="fx-heroText">
          <span>1선석 · 가상해운04호</span>
          <h2>20:00 – 익일 08:00</h2>
          <p>번호·봉인 대조 중　·　실작업 {hm(actual[0][0])}</p>
        </div>
        <a href="#worker/roster" className="fx-mint">
          내 근무표 <CalendarDays />
        </a>
      </section>
      <div className="fx-columns">
        <section className="fx-card">
          <div className="fx-row">
            <h2>남은 업무</h2>
            <span className="fx-tag">{moved ? '배정 변경' : pending ? '검토 중' : '1차 배정'}</span>
          </div>
          <div className="fx-duty">
            <strong>지금</strong>
            <div>
              <b>컨테이너 번호와 봉인 대조</b>
              <small>23:00–02:00 · 1선석</small>
            </div>
          </div>
          <div className="fx-duty">
            <strong>{relief(s).time.slice(0, 5)}</strong>
            <div>
              <b>휴게 {s.backup ? '· 변경 예정' : '예정'}</b>
              <small>
                {relief(s).time}
                {s.backup ? ' · 교대 인계 예정' : ' · 교대자 확인 필요'}
              </small>
            </div>
          </div>
          <div className="fx-duty">
            <strong>04:00</strong>
            <div>
              <b>{moved ? '재확인 담당 변경' : '컨테이너 표식 재확인'}</b>
              <small>{moved ? '04:00–06:00 · 지원 대기' : '04:00–06:00 · 1선석'}</small>
            </div>
          </div>
          {moved ? (
            <>
              <p>고강도 업무가 5시간에서 3시간으로 바뀌었어요. 퇴근은 08시입니다.</p>
              {s.ack ? (
                <strong className="fx-ok">
                  <Check />
                  변경 확인 완료
                </strong>
              ) : (
                <button className="fx-cta" onClick={() => act('ack')}>
                  변경 확인
                </button>
              )}
            </>
          ) : pending ? (
            <>
              <p>관리자가 확인 중입니다. 승인 전까지 기존 업무가 유지돼요.</p>
              <button className="fx-link" onClick={() => open('reopen')}>
                요청 철회
              </button>
            </>
          ) : (
            <>
              {s.request === 'declined' && <p>조정 요청이 반려됐어요. 현재 배정을 확인해 주세요.</p>}
              <button className="fx-cta" onClick={() => open('request')}>
                업무 조정 요청 <ArrowRight />
              </button>
            </>
          )}
        </section>
        <section className="fx-card fx-tint">
          <div className="fx-symbol">
            <MoonStar />
          </div>
          <h2>최근에 잠은 충분했나요?</h2>
          <p>수면 시간을 기록하고 피로를 점검해 보세요. 퇴근 후 잠들 시간도 계획할 수 있어요.</p>
          <a className="fx-link" href="#worker/sleep">
            수면·컨디션 열기 <ArrowRight />
          </a>
          <small>
            <ShieldCheck size={15} /> 수면과 자가 점검은 나만 확인합니다.
          </small>
        </section>
      </div>
    </>
  )
}
function App() {
  const [route, set] = useState(path)
  const [s, save] = useState(readOps)
  const [view, open] = useState<View>('')
  const [msg, tell] = useState('')
  const personal = route.startsWith('worker')
  useEffect(() => {
    const nav = () => {
      set(path())
      open('')
      window.scrollTo(0, 0)
    }
    const navigate = (e: MessageEvent) => {
      if (
        !practice ||
        e.source !== window.parent ||
        window.parent === window ||
        e.origin !== (location.protocol === 'file:' ? 'null' : location.origin)
      )
        return
      const route = e.data?.route
      if (e.data?.kind === 'swimpyo:nav' && [...tabs, ...mine].some(([id]) => id === route))
        location.hash = route
    }
    window.addEventListener('message', navigate)
    const sync = () => {
      if (practice) return
      try {
        const latest = localStorage.getItem(coreId)
        if (latest) save(read(latest))
      } catch {}
    }
    window.addEventListener('hashchange', nav)
    window.addEventListener('storage', sync)
    window.addEventListener('pageshow', sync)
    return () => {
      window.removeEventListener('message', navigate)
      window.removeEventListener('hashchange', nav)
      window.removeEventListener('storage', sync)
      window.removeEventListener('pageshow', sync)
    }
  }, [])
  useEffect(() => {
    document.title = personal ? '쉼표 · 나의 근무' : '쉼표 비즈 · 현장 운영'
  }, [personal])
  useEffect(() => {
    if (msg) {
      const timer = setTimeout(() => tell(''), 2400)
      return () => clearTimeout(timer)
    }
  }, [msg])
  function act(e: Event) {
    const updated = update(s, e)
    if (updated === s) {
      open('')
      tell('현재 배정을 확인해 주세요.')
      return
    }
    if (!practice)
      try {
        const stored = localStorage.getItem(coreId)
        if (stored && read(stored).v !== s.v) {
          save(read(stored))
          open('')
          tell('변경된 배정을 먼저 확인하세요.')
          return
        }
        localStorage.setItem(coreId, JSON.stringify(updated))
      } catch {
        tell('브라우저 저장이 제한되어 이 탭에서만 유지합니다.')
      }
    save(updated)
    open('')
    if (e === 'ask') location.hash = 'worker'
  }
  const props = { s, open, act }
  const items = personal ? mine : tabs
  return (
    <>
      <header className="fx-header">
        <div>
          <a className="fx-logo" href={personal ? '#worker' : '#manager'}>
            <svg width="31" height="31" viewBox="0 0 36 36">
              <path d="M5 14a12 12 0 0 1 24 0c0 10-7 17-18 19l6-8A12 12 0 0 1 5 14" fill="#47dbbc" />
              <path d="M4 15q6-5 12-1t14-2" stroke="#102f42" strokeWidth="3.4" fill="none" />
            </svg>
            쉼표 {personal ? '' : '비즈'}
          </a>
          <nav>
            {items.map(([id, name, Icon]) => (
              <a
                key={id}
                aria-current={
                  route === id || (id === 'manager/roster' && route === 'manager/roster/next')
                    ? 'page'
                    : undefined
                }
                href={'#' + id}
              >
                <Icon size={17} />
                {name}
              </a>
            ))}
          </nav>
          <div className="fx-account">
            <span>가상 데이터</span>
            <b>{personal ? '김민수 · 검수원' : '이서윤 · 배치 담당'}</b>
          </div>
        </div>
      </header>
      <main className={'fx-main ' + (personal ? 'fx-self' : '')}>
        {route === 'worker/sleep' ? (
          <Personal
            moved={assigned(s)}
            pending={s.request === 'pending'}
            onRequest={() => open('request')}
          />
        ) : route.includes('/roster') ? (
          <Roster
            key={route}
            start={route.endsWith('/next') ? next : date}
            {...props}
            personal={personal}
          />
        ) : route === 'manager/month' ? (
          <Patterns />
        ) : route === 'manager/port' ? (
          <Port s={s} />
        ) : personal ? (
          <Worker {...props} />
        ) : (
          <Today {...props} />
        )}
      </main>
      <Panel {...props} view={view} />
      {msg && (
        <div role="status" className="fx-toast">
          {msg}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
