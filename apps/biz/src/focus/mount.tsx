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
  candidateName,
  transfer,
  responders,
  coverSummary,
  changeStats,
  choices,
  date,
  next,
  coreId,
  relief,
  shipDays,
  arrivalNote,
  timeLog,
  current,
  mark,
  type Ops,
  type Event,
} from './field.ts'
import { myId } from '../roster.ts'
import { Personal } from './Personal.tsx'
import { Patterns } from './Patterns.tsx'
import { Roster } from './Roster.tsx'
import { Port } from './Port.tsx'
import { Assignment, Recipient, CoverPanel, ChangeResult, LoadPanel } from './Handover.tsx'
import './focus.css'
import './revision.css'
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
const isRoute = (id: string) =>
  [...tabs, ...mine].some((t) => t[0] === id) ||
  id === 'manager/coverage' ||
  id === 'manager/roster/next' ||
  id === 'worker/roster/next' ||
  responders.some((p) => id === 'recipient/' + p.id)
const path = () => (isRoute(location.hash.slice(1)) ? location.hash.slice(1) : 'manager')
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
function Panel({ s, open, act, view }: { view: View } & Actions) {
  const close = () => open('')
  const props = { s, act, open }
  if (!view) return null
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
    <Modal key={view} title={title} close={close}>
      {view === 'assign' || view === 'plan' ? (
        <Assignment {...props} day={view === 'assign' ? date : next} />
      ) : view === 'request' ? (
        assigned(s) || s.request === 'pending' || s.today.offer ? (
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
              <small>관리자에게 보내는 내용 · 이름, 위치, 시간, 업무</small>
              <h3>김민수 · 1선석</h3>
              <p>12월 22일 {mainTask} 업무를 다른 숙련자에게 배정해 주세요.</p>
            </div>
            <p className="fx-help">
              <ShieldCheck /> 수면 시간과 피로 응답은 보내지 않습니다. 동료가 인수를 수락하기 전까지 기존
              배정이 유지됩니다.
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
            실작업 {hm(actual[0][0])}에는 인계와 대기가 빠집니다. 집중 검수 예정은 번호·봉인을 건별로
            대조하는 23–02시 3시간과 표식을 다시 확인하는 04–06시 2시간을 담당자별로 합산합니다. 개인의
            피로도는 측정하지 않습니다.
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
        <CoverPanel {...props} />
      )}
    </Modal>
  )
}
function Today({ s, open }: Actions) {
  const moved = assigned(s),
    person = owner(s),
    pending = s.request === 'pending',
    rows = ordered(s),
    offer = s.today.offer,
    refused = s.today.unavailable.map(candidateName),
    empty = refused.length > 0 && !choices(s).some((x) => !x.reason)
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
            {moved
              ? '인수 수락 · 근무표 반영'
              : offer
                ? '관리자 승인 · 인수 대기'
                : empty
                  ? '인수 가능한 동료 없음'
                  : refused.length
                    ? '다른 후보 검토'
                    : pending
                      ? '조정 요청 1건'
                      : '업무 배정 검토'}
            　·　1선석
          </span>
          <h2>
            {moved
              ? person.name + ' 님이 새벽 재확인을 맡습니다'
              : offer
                ? candidateName(offer) + ' 님에게 인수를 요청했습니다'
                : refused.length
                  ? refused.join(' · ') + ' 님이 인수하기 어렵다고 답했습니다'
                  : pending
                    ? '김민수 님이 새벽 재확인 조정을 요청했습니다'
                    : '김민수 님에게 집중 검수 5시간이 배정됐습니다'}
          </h2>
          <p>
            {moved
              ? '04:00–06:00　·　김민수 님은 지원 대기　·　' +
                (s.ack ? '변경 확인 완료' : '변경 확인 대기')
              : offer
                ? '04:00–06:00 · 수락 전까지 기존 담당 김민수 님의 배정을 유지합니다.'
                : '23–02시 번호 대조 3시간과 04–06시 표식 재확인 2시간을 맡을 예정입니다.'}
          </p>
        </div>
        {!moved ? (
          <button className="fx-mint" onClick={() => open('assign')}>
            {offer
              ? '인수 요청 보기'
              : empty
                ? '대안 검토'
                : refused.length
                  ? '다른 후보 검토'
                  : pending
                    ? '요청 검토'
                    : '담당자 변경'}{' '}
            <ArrowRight />
          </button>
        ) : (
          <a className="fx-mint" href="#manager/roster">
            근무표 확인 <ArrowRight />
          </a>
        )}
      </section>
      <div className="fx-columns">
        <section className="fx-card">
          <LoadPanel s={s} />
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
          <section className="fx-card" id="coverage">
            <div className="fx-row">
              <h2>현장 인계</h2>
              <a href="#manager/roster" className="fx-link">
                근무표 <ChevronRight />
              </a>
            </div>
            <p>{coverSummary(s)}</p>
            {!s.laterId && (
              <button className="fx-link" onClick={() => open('relief')}>
                교대 공백 검토 <ChevronRight />
              </button>
            )}
            {s.laterId && (
              <small>03:00–03:30 여유 인원 0명 · 휴게 이행은 현장에서 따로 확인하세요.</small>
            )}
          </section>
        </div>
      </div>
      <section className="fx-card fx-line">
        <div>
          <h3>김민수 · 출근 이후 누적</h3>
          <small>시작 20:00　·　현재 01:40</small>
        </div>
        <div>
          <small>실작업 · 앞선 검수 포함</small>
          <b>{hm(actual[0][0])}</b>
          <small>
            앞선 {hm(timeLog[1].minutes)} + 이번 {hm(timeLog[3].minutes)}
          </small>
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
      <ChangeResult s={s} open={open} act={act} />
      <section className="fx-banner fx-person">
        <div className="fx-heroText">
          <span>1선석 · 가상해운04호</span>
          <h2>20:00 – 익일 08:00</h2>
          <p>
            집중 검수 {hm(load(team[0], s.lead))} 예정 · 출근 후 실작업 {hm(actual[0][0])} (앞선 검수{' '}
            {hm(timeLog[1].minutes)} 포함)
          </p>
        </div>
        <a href="#worker/roster" className="fx-mint">
          내 근무표 <CalendarDays />
        </a>
      </section>
      <div className="fx-columns">
        <section className="fx-card">
          <div className="fx-row">
            <h2>남은 업무</h2>
            <span className="fx-tag">
              {moved ? '배정 변경' : s.today.offer ? '인수 대기' : pending ? '검토 중' : '기본 배정'}
            </span>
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
              <b>휴게 {s.laterId === myId ? '· 변경 예정' : '예정'}</b>
              <small>
                {relief(s).time}
                {s.laterId === myId
                  ? ' · 박성호 인계 예정'
                  : s.laterId
                    ? ' · 교대 계획 유지'
                    : ' · 교대자 확인 필요'}
              </small>
            </div>
          </div>
          <div className="fx-duty">
            <strong>04:00</strong>
            <div>
              <b>{moved ? '재확인 담당 · ' + owner(s).name : '컨테이너 표식 재확인'}</b>
              <small>{moved ? '04:00–06:00 · 지원 대기' : '04:00–06:00 · 1선석'}</small>
            </div>
          </div>
          {moved ? null : pending ? (
            <>
              {!s.today.offer && <p>관리자가 확인 중입니다. 동료가 수락해야 배정이 바뀌어요.</p>}
              <button className="fx-link" onClick={() => open('reopen')}>
                요청 철회
              </button>
            </>
          ) : s.today.offer ? null : (
            <>
              {s.request === 'withdrawn' && <p>요청을 철회했어요. 배정은 그대로입니다.</p>}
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
  const recipient = route.startsWith('recipient/') ? route.split('/')[1] : ''
  const personal = route.startsWith('worker') || !!recipient
  useEffect(() => {
    const nav = () => {
      set(path())
      open('')
      window.scrollTo(0, 0)
      if (path() === 'manager/coverage')
        requestAnimationFrame(() =>
          document.getElementById('coverage')?.scrollIntoView({ block: 'center' }),
        )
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
      if (e.data?.kind === 'swimpyo:nav' && isRoute(route)) {
        if (path() === route) nav()
        else location.hash = route
      }
    }
    window.addEventListener('message', navigate)
    const sync = () => {
      if (practice) return
      try {
        const latest = localStorage.getItem(coreId)
        const fresh = read(latest)
        save((old) => (old.v === fresh.v ? old : fresh))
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
    if (!practice || window.parent === window) return
    const brief = (d: string) => ({
      offer: transfer(s, d).offer,
      moved: assigned(s, d),
      ack: d === date ? s.ack : s.nextAck,
    })
    window.parent.postMessage(
      {
        kind: 'swimpyo:state',
        route,
        v: s.v,
        today: brief(date),
        next: brief(next),
        pending: s.request === 'pending',
        stats: assigned(s) ? changeStats(s) : null,
        blocked: s.today.unavailable.length > 0 && !choices(s).some((x) => !x.reason),
        rest: s.laterId ? 'planned' : s.support ? 'waiting' : 'open',
      },
      location.protocol === 'file:' ? '*' : location.origin,
    )
  }, [route, s])
  useEffect(() => {
    if (route === 'manager/coverage')
      document.getElementById('coverage')?.scrollIntoView({ block: 'center' })
    document.title = personal ? '쉼표 · 나의 근무' : '쉼표 비즈 · 현장 운영'
  }, [personal, route])
  useEffect(() => {
    if (msg) {
      const timer = setTimeout(() => tell(''), 2400)
      return () => clearTimeout(timer)
    }
  }, [msg])
  function act(e: Event) {
    if (typeof e === 'object' && (e.kind === 'accept' || e.kind === 'refuse') && recipient !== e.id)
      return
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
    if (e === 'ask' && (!practice || window.parent === window)) location.hash = 'worker'
  }
  const props = { s, open, act }
  const items = recipient ? [] : personal ? mine : tabs
  return (
    <>
      <header className="fx-header">
        <div>
          <a className="fx-logo" href={recipient ? '#' + route : personal ? '#worker' : '#manager'}>
            <svg width="31" height="31" viewBox="0 0 36 36">
              <path d="M5 14a12 12 0 0 1 24 0c0 10-7 17-18 19l6-8A12 12 0 0 1 5 14" fill="#47dbbc" />
              <path d="M4 15q6-5 12-1t14-2" stroke="#102f42" strokeWidth="3.4" fill="none" />
            </svg>
            쉼표 {personal ? '' : '비즈'}
          </a>
          {recipient ? (
            <b className="ops-role">교대 지원 · 인수함</b>
          ) : (
            <nav>
              {items.map(([id, name, Icon]) => (
                <a
                  key={id}
                  aria-current={
                    route === id ||
                    (route === 'manager/coverage' && id === 'manager') ||
                    (id.endsWith('/roster') && route === id + '/next')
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
          )}
          <div className="fx-account">
            <span>가상 데이터</span>
            <b>
              {recipient
                ? candidateName(recipient) + ' · 검수원'
                : personal
                  ? '김민수 · 검수원'
                  : '이서윤 · 배치 담당'}
            </b>
          </div>
        </div>
      </header>
      <main className={'fx-main ' + (personal ? 'fx-self' : '')}>
        {recipient ? (
          <Recipient {...props} id={recipient} />
        ) : route === 'worker/sleep' ? (
          <Personal
            moved={assigned(s)}
            pending={s.request === 'pending' || !!s.today.offer}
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
          <Patterns s={s} />
        ) : route === 'manager/port' ? (
          <Port s={s} />
        ) : personal ? (
          <Worker {...props} />
        ) : (
          <Today {...props} />
        )}
      </main>
      <Panel key={s.v} {...props} view={view} />
      {msg && (
        <div role="status" className="fx-toast">
          {msg}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
