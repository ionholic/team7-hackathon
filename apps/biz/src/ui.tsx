import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react'
import { ArrowLeft, ChevronRight, Info, LockKeyhole, X } from 'lucide-react'
import { type Month, type Store, type Entry, monthDays, pad } from './model.ts'
import Papa from 'papaparse'

export type Page =
  | 'shift-change'
  | 'worker-test'
  | 'compare'
  | 'roster'
  | 'my-roster'
  | 'stage'
  | 'home'
  | 'intensity'
  | 'schedule'
  | 'sample-schedule'
  | 'analysis'
  | 'record'
  | 'plan'
  | 'staff'
  | 'inbox'
  | 'demo'
  | 'flow'
  | 'port'
  | 'lab'
  | 'guide'
  | 'me'
  | 'data'
export type Modal =
  | { kind: 'exchange'; id: string }
  | { kind: 'formula'; r: import('./operations.ts').Simulation }
  | { kind: 'info' | 'privacy' | 'reset' | 'import' | 'export' }
  | { kind: 'log' | 'request' | 'assign' | 'action' | 'worker'; id: string }
export type Scope = {
  month: Month
  next: number
  changeMonth: (m: Month) => void
  data: Store
  logs: Entry[]
  page: Page
  go: (p: Page, team?: string) => void
  selectedTeam: string
  show: (m: Modal) => void
  close: () => void
  save: (data: Store, msg: string) => void
  night: number
  setNight: (n: number) => void
  day: number
  setDay: (day: number) => void
  notify: (t: string) => void
}
export const Biz = createContext<Scope>(null!)
export const useBiz = () => useContext(Biz)
export function Dialog({
  title,
  children,
  wide = false,
  onDismiss,
  back,
}: {
  title: string
  children: ReactNode
  wide?: boolean
  onDismiss?: () => void
  back?: () => void
}) {
  const d = useRef<HTMLDialogElement>(null)
  const biz = useBiz()
  const close = onDismiss ?? biz.close
  useEffect(() => {
    const el = d.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className={wide ? 'wide' : ''}
      ref={d}
      onCancel={close}
      onClick={(e) => {
        if (e.target === d.current) close()
      }}
      aria-label={title}
    >
      <div>
        <header className="flex">
          <div className="row">
            {back && (
              <button aria-label="뒤로" className="icon" onClick={back}>
                <ArrowLeft />
              </button>
            )}
            <h2>{title}</h2>
          </div>
          <button className="icon" onClick={close} aria-label="닫기">
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function Head({
  title,
  caption,
  children,
}: {
  title: string
  caption: string
  children?: ReactNode
}) {
  return (
    <div className="head flex wrap">
      <div>
        <h1>{title}</h1>
        <p>{caption}</p>
      </div>
      <div className="row wrap">{children}</div>
    </div>
  )
}
export function MonthSelect() {
  const { month, changeMonth } = useBiz()
  return (
    <select
      className="datepick"
      aria-label="조회 기준 월"
      value={month}
      onChange={(e) => changeMonth(+e.target.value as Month)}
    >
      <option value="4">2026년 4월</option>
      <option value="5">2026년 5월</option>
    </select>
  )
}
export const range = (m: number) => `2026.${pad(m)}.01 – ${pad(m)}.${monthDays(m)}`
export function Jump({ page, children }: { page: Page; children: ReactNode }) {
  const { go } = useBiz()
  return (
    <button className="link" onClick={() => go(page)}>
      {children}
      <ChevronRight size={15} />
    </button>
  )
}
export function Rule({ children, lock = false }: { children: ReactNode; lock?: boolean }) {
  return (
    <div className="rule">
      {lock ? <LockKeyhole size={15} /> : <Info size={15} />}
      <div>{children}</div>
    </div>
  )
}
export function saveCSV(name: string, rows: (string | number)[][]) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob(['\uFEFF' + Papa.unparse(rows, { escapeFormulae: true })], {
      type: 'text/csv;charset=utf-8;',
    }),
  )
  a.download = name + '.csv'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
export function SheetActions({ children }: { children: ReactNode }) {
  const { close } = useBiz()
  return (
    <footer className="actions">
      <button className="outline" type="button" onClick={close}>
        취소
      </button>
      {children}
    </footer>
  )
}
export function Status({ kind }: { kind: string }) {
  const col = /높음|누락|반려/.test(kind)
    ? 'orange'
    : /보통|검토 중|지연|미확정/.test(kind)
      ? 'blue'
      : 'green'
  return <span className={'tag ' + col}>{kind}</span>
}
export function Persona({ name, id, team }: { name: string; id: string; team: string }) {
  return (
    <span className="person">
      <span className={'avatar t' + team}>{name.slice(-2)}</span>
      <span>
        <b>{name}</b>
        <small>
          {team}조 · {id}
        </small>
      </span>
    </span>
  )
}
