import { upgradeCrews } from './model.ts'
import { ShiftChange } from './ShiftChange.tsx'
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowLeftRight,
  Bell,
  Waves,
  GitCompareArrows,
  Ship,
  Database,
  CirclePlay,
  BookOpen,
  Building2,
  CalendarDays,
  CalendarRange,
  ChartColumnIncreasing,
  CheckCircle2,
  ClipboardCheck,
  FilePenLine,
  LayoutDashboard,
  Menu,
  Moon,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  UsersRound,
  X,
} from 'lucide-react'
import { Flow } from './flow/Flow.tsx'
import { KitSchedule } from './KitSchedule.tsx'
import { SampleScheduleBoard, Intensity } from './Monthly.tsx'
import { ReviewExchange, pendingTotal } from './Exchange.tsx'
import { empty, records, resetDemoProgress, type Month, type Store } from './model.ts'
import { Actions, Assign, Planner } from './Planning.tsx'
import { Help, Dashboard, Analysis } from './Overview.tsx'
import { Workers, Worker, Log, Inbox, Correction } from './Personnel.tsx'
import { Biz, Dialog, SheetActions, type Modal, type Page } from './ui.tsx'
import { ImportPanel } from './ImportPanel.tsx'
import './style.css'
import './details.css'
import './responsive.css'
import { Compare } from './Compare.tsx'
import { Stage } from './Stage.tsx'
import { Demo } from './Demo.tsx'
import './demo.css'
import { PortBoard } from './PortBoard.tsx'
import { ManagerGuide } from './ManagerGuide.tsx'
import { PortLab, Formula } from './PortLab.tsx'
import { MyShift } from './MyShift.tsx'
import { HistoryPage } from './History.tsx'
import { LinkState, useDispatchState } from './link.tsx'
import { reviseDispatch } from './operations.ts'
import './portLab.css'
import './monthly.css'
import { RosterView } from './RosterView.tsx'
import './roster.css'
import './weatherLab.css'
import { WorkerTest } from './WorkerTest.tsx'
import { personalUrl } from './appLinks.ts'
import { syncConfirmed } from './confirmed.ts'

import './admin.css'

const storage = 'swimpyo.biz.demo.v1'
const links = [
  { key: 'home', name: '월간 대시보드', icon: LayoutDashboard },
  { key: 'analysis', name: '작업 강도와 피로', icon: ChartColumnIncreasing },
  { key: 'compare', name: '편성안 비교', icon: GitCompareArrows },
  { key: 'record', name: '개선 기록', icon: ClipboardCheck },
  { key: 'shift-change', name: '근무 조정 요청', icon: ArrowLeftRight },
  { key: 'plan', name: '근무 편성', icon: CalendarDays },
  { key: 'roster', name: '교대 근무표', icon: CalendarRange },
  { key: 'staff', name: '근무 기록', icon: UsersRound },
  { key: 'inbox', name: '교체·근태 정정', icon: FilePenLine },
  { key: 'port', name: '선박 현황', icon: Ship },
  { key: 'flow', name: '입항 변동과 근무', icon: Waves },
  { key: 'worker-test', name: '근로자 연동 테스트', icon: Smartphone },
  { key: 'data', name: '가상 데이터', icon: Database },
] as const
function initial() {
  try {
    const value: Store = JSON.parse(localStorage.getItem(storage) || 'null')
    if (value?.actions?.[5] && value.plans?.[6] && value.edits && value.decisions) {
      if (!value.threeCrews) {
        try {
          localStorage.setItem(storage + '.beforeThreeCrews', JSON.stringify(value))
        } catch {
          return value
        }
      }
      return upgradeCrews(value)
    }
  } catch {
    /* 시크릿 창에서는 메모리로 시연할 수 있다. */
  }
  return empty()
}
function Content({ page }: { page: Page }) {
  switch (page) {
    case 'shift-change':
      return <ShiftChange />
    case 'worker-test':
      return <WorkerTest />
    case 'compare':
      return <Compare />
    case 'roster':
      return <RosterView />
    case 'flow':
      return <Flow />
    case 'port':
      return <PortBoard />
    case 'guide':
      return <ManagerGuide />
    case 'lab':
      return <PortLab />
    case 'data':
      return <HistoryPage />
    case 'intensity':
      return <Intensity />
    case 'schedule':
      return <KitSchedule />
    case 'sample-schedule':
      return <SampleScheduleBoard />
    case 'home':
      return <Dashboard />
    case 'analysis':
      return <Analysis />
    case 'staff':
      return <Workers />
    case 'record':
      return <Actions />
    case 'inbox':
      return <Inbox />
    case 'plan':
      return <Planner />
  }
}
function Panel({ m, reset }: { m: Modal; reset: () => void }) {
  switch (m.kind) {
    case 'exchange':
      return <ReviewExchange id={m.id} />
    case 'formula':
      return <Formula r={m.r} />
    case 'export':
    case 'info':
    case 'privacy':
      return <Help mode={m.kind} />
    case 'worker':
      return <Worker id={m.id} />
    case 'log':
      return <Log id={m.id} />
    case 'request':
      return <Correction id={m.id} />
    case 'action':
    case 'assign':
      return <Assign id={m.id} support={m.kind === 'action'} />
    case 'import':
      return <ImportPanel />
    case 'reset':
      return (
        <Dialog title="시연 초기화">
          <div className="body">
            <p>
              시연에서 처리한 예시 요청과 교대 진행 상태를 다시 시작할까요? 저장된 선박 일정, 근무표,
              근무 기록과 개선 조치는 유지합니다. 선택한 시뮬레이션 조건도 유지합니다. 근로자 연동
              테스트는 해당 화면에서 별도로 종료해 주세요.
            </p>
          </div>
          <SheetActions>
            <button className="primary" onClick={reset}>
              초기화
            </button>
          </SheetActions>
        </Dialog>
      )
  }
}
const fromURL = (): Page =>
  location.hash === '#sample-schedule'
    ? 'sample-schedule'
    : location.hash === '#guide'
      ? 'guide'
      : location.hash === '#lab'
        ? 'lab'
        : location.hash === '#my-roster'
          ? 'my-roster'
          : location.hash === '#intensity'
            ? 'intensity'
            : location.hash === '#schedule'
              ? 'schedule'
              : location.hash === '#stage'
                ? 'stage'
                : location.hash === '#me'
                  ? 'me'
                  : location.hash === '#demo'
                    ? 'demo'
                    : links.find((l) => l.key === location.hash.slice(1).split('?')[0])?.key || 'home'
function App() {
  const [month, change] = useState<Month>(() => {
      try {
        return sessionStorage.getItem(storage + '.month') === '5' ? 5 : 4
      } catch {
        return 4
      }
    }),
    [night, setNight] = useState(() => (month === 4 ? 9 : 13)),
    [day, setDay] = useState(7),
    [page, setPage] = useState<Page>(fromURL)
  const [data, update] = useState<Store>(initial),
    [modal, show] = useState<Modal | null>(null),
    [selectedTeam, group] = useState('')
  const [msg, notify] = useState(''),
    [open, toggle] = useState(false)
  const link = useDispatchState(notify)
  useEffect(() => syncConfirmed(data), [data])
  const close = () => show(null)
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key === storage) {
        update(initial())
        show(null)
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  const go = (p: Page, team = '') => {
    setPage(p)
    group(team)
    toggle(false)
    close()
    window.scrollTo(0, 0)
    if (fromURL() !== p) location.hash = p
  }
  useEffect(() => {
    const hash = () => {
      setPage(fromURL())
      toggle(false)
      close()
      window.scrollTo(0, 0)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') toggle(false)
    }
    window.addEventListener('hashchange', hash)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('hashchange', hash)
      window.removeEventListener('keydown', esc)
    }
  }, [])
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(() => notify(''), 2800)
    return () => clearTimeout(t)
  }, [msg])
  const changeMonth = (m: Month) => {
    change(m)
    setNight(m === 4 ? 9 : 13)
    setDay(7)
    try {
      sessionStorage.setItem(storage + '.month', String(m))
    } catch {
      /* Session storage is optional. */
    }
  }
  const save = (value: Store, message: string) => {
    update(value)
    close()
    try {
      localStorage.setItem(storage, JSON.stringify(value))
      notify(page === 'demo' ? '' : message)
    } catch {
      notify('임시로 반영했습니다. 브라우저가 저장을 차단했습니다.')
    }
  }
  const active = page === 'demo' ? 4 : month
  const logs = records(active, data.edits)
  const pending = pendingTotal(month, data, link.live.requested && !link.live.cover)
  const next = active + 1
  return (
    <LinkState.Provider value={link}>
      <Biz.Provider
        value={{
          month: active,
          next,
          changeMonth,
          data,
          logs,
          day,
          night,
          setNight,
          setDay,
          selectedTeam,
          page,
          go,
          show,
          close,
          save,
          notify,
        }}
      >
        {page === 'my-roster' ? (
          <RosterView personal />
        ) : page === 'stage' ? (
          <Stage />
        ) : page === 'me' ? (
          <MyShift />
        ) : page === 'demo' ? (
          <Demo />
        ) : (
          <>
            {open && <button className="scrim" aria-label="메뉴 닫기" onClick={() => toggle(false)} />}
            <aside className={open ? 'open' : ''}>
              <div className="brand">
                <button onClick={() => go('home')} aria-label="쉼표 비즈 홈">
                  <svg width="35" height="35" viewBox="0 0 36 36" aria-hidden="true">
                    <path
                      d="M5 14a12 12 0 0 1 24 0c0 10-7 17-18 19l6-8A12 12 0 0 1 5 14"
                      fill="#65dfcc"
                    />
                    <path d="M4 15q6-5 12-1t14-2" stroke="#0d283e" strokeWidth="3.4" fill="none" />
                  </svg>
                  쉼표 <span>비즈</span>
                </button>
                <button className="mobile" aria-label="사이드바 닫기" onClick={() => toggle(false)}>
                  <X />
                </button>
              </div>
              <nav aria-label="관리 메뉴">
                {links.map(({ key, name, icon: Icon }, i) => (
                  <div key={key}>
                    {i === 0 && <small>운영 분석</small>}
                    {key === 'shift-change' && <small>근무 관리</small>}
                    {key === 'port' && <small>항만 정보</small>}
                    {key === 'worker-test' && <small>연동 및 데이터</small>}
                    <button
                      aria-current={
                        key === page ||
                        (key === 'port' && (page === 'guide' || page === 'lab')) ||
                        (key === 'home' && (page === 'intensity' || page === 'schedule'))
                          ? 'page'
                          : undefined
                      }
                      onClick={() => go(key)}
                    >
                      <Icon />
                      {name}
                      {key === 'inbox' && pending > 0 && <span>{pending}</span>}
                      {key === 'roster' &&
                        Object.values(data.roster ?? {}).some((c) => c.request?.state === '검토 중') && (
                          <span>휴게 요청</span>
                        )}
                    </button>
                  </div>
                ))}
                <div className="evidence-menu">
                  <small>자료와 근거</small>
                  <a href="./evidence/자료목록.html" target="_blank" rel="noopener noreferrer">
                    <BookOpen />
                    참고자료 및 근거자료 ↗
                  </a>
                  <a href="https://github.com/ionholic/team7-hackathon/blob/main/docs/data.md" target="_blank" rel="noopener noreferrer">
                    <BookOpen />
                    설계근거 ↗
                  </a>
                </div>
              </nav>
              <div className="sideFooter">
                <button onClick={() => go('guide')}>
                  <BookOpen />
                  관리자 매뉴얼
                </button>

                <a href="./simulator.html" target="_blank" rel="noreferrer">
                  근무 시뮬레이터 ↗
                </a>
                <a href={personalUrl(location.origin)} target="_blank" rel="noreferrer">
                  개인용 쉼표 열기 ↗
                </a>
                <a href="https://github.com/ionholic/team7-hackathon" target="_blank" rel="noreferrer">
                  팀 자료 열람·편집 ↗
                </a>
                <button
                  onClick={() => {
                    toggle(false)
                    show({ kind: 'privacy' })
                  }}
                >
                  <ShieldCheck />
                  정보 공개 범위
                </button>
                <button
                  onClick={() => {
                    toggle(false)
                    show({ kind: 'reset' })
                  }}
                >
                  <RotateCcw />
                  시연 초기화
                </button>
                <div className="identity">
                  <span>관</span>
                  <div>
                    현장 관리자<small>아르고마린토탈㈜</small>
                  </div>
                </div>
              </div>
            </aside>
            <main>
              <header className="top flex">
                <div className="row">
                  <button
                    className="mobile icon"
                    aria-label="메뉴 열기"
                    aria-expanded={open}
                    onClick={() => toggle(true)}
                  >
                    <Menu />
                  </button>
                  <Building2 size={17} />
                  <b>{page === 'port' || page === 'schedule' ? '광양항 KIT' : '광양항 제품부두'}</b>
                  <span className="divider" />
                  <span className="row">
                    <Moon size={15} />
                    {page === 'port' || page === 'schedule'
                      ? '주간·야간'
                      : page === 'roster'
                        ? '3조 2교대'
                        : page === 'guide'
                          ? '관리자 교육'
                          : '3조 2교대'}
                  </span>
                </div>
                <div className="row">
                  {page !== 'port' &&
                    page !== 'schedule' &&
                    page !== 'guide' &&
                    page !== 'worker-test' &&
                    page !== 'shift-change' && (
                      <button
                        className="startDemo"
                        onClick={() => go(page === 'lab' ? 'port' : 'stage')}
                      >
                        <CirclePlay /> {page === 'lab' ? '선박 현황' : '기상·근무 시연'}
                      </button>
                    )}
                  <span className="sample">
                    <i />
                    <span>
                      {page === 'port' || page === 'schedule' ? (
                        '공개 자료'
                      ) : page === 'roster' ? (
                        '교대 예시'
                      ) : page === 'plan' || page === 'compare' ? (
                        next + '월 예시'
                      ) : (
                        <>
                          예시<span> 데이터</span>
                        </>
                      )}
                    </span>
                  </span>
                  <button
                    className="icon bell"
                    aria-label={'근무 조정·정정 요청 ' + pending + '건'}
                    onClick={() => go('inbox')}
                  >
                    <Bell size={20} />
                    {pending > 0 && <i />}
                  </button>
                </div>
              </header>
              <div className="content" data-page={page}>
                <Content key={page + selectedTeam} page={page} />
              </div>
            </main>
          </>
        )}
        {modal && (
          <Panel
            key={modal.kind}
            m={modal}
            reset={() => {
              link.send(reviseDispatch(link.live, link.live.conditions), '')
              save(resetDemoProgress(data), '시연의 요청과 교대 진행 상태를 다시 시작했습니다.')
              go('home')
            }}
          />
        )}
        {msg && (
          <div role="status" className="toast">
            <CheckCircle2 size={18} />
            {msg}
          </div>
        )}
      </Biz.Provider>
    </LinkState.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
