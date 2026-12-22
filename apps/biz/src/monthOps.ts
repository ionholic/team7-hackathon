import { estimateResult, type Estimate } from './autoResult.ts'
import type { History } from './observations.ts'
import { candidates, keyOf, minute, records, type Store, type Sailing, type Month } from './model.ts'
import { kitPlan, scheduleDates } from './kitSchedule.ts'
import { gradeFrom } from './terminal.ts'
import { record, member } from './roster.ts'
import { hr } from './portBoard.ts'
import type { Vessel } from './kitFeed.ts'

export type Span = { id: string; start: number; end: number }
export type Task = {
  key: string
  date: string
  vessel: string
  label: string
  grade: number
  start: number
  end: number
  eta?: number
  published?: number
  spans: Span[]
}
export type Result = {
  auto?: false
  weather: string
  weatherMinutes: number
  delay: number
  work: number
  grade: number
  lost: number
}
export const conditions = ['특이사항 없음', '비·눈', '강풍', '안개', '고온·한파', '기타']
type Checked = { signature: string; result: Result | Estimate }
export type Book = {
  fixed?: Task[]
  checks?: Record<string, Checked>
  closed?: { time: number; rows: Record<string, Checked>; total: number }
}
export const duration = (t: Task) => Math.round((t.end - t.start) / 60000)
const signature = (t: Task) => JSON.stringify(t)
export function valid(t: Task, r: Result, now = Date.now()) {
  const inRange = (v: number, max: number) => Number.isInteger(v) && v >= 0 && v <= max
  return (
    t.end <= now &&
    r.work + r.delay + r.weatherMinutes <= 1440 &&
    conditions.includes(r.weather) &&
    inRange(r.work, 1440) &&
    r.work > 0 &&
    inRange(r.grade, 5) &&
    r.grade > 0 &&
    inRange(r.delay, 1440) &&
    inRange(r.lost, 60) &&
    inRange(r.weatherMinutes, 1440) &&
    (r.weather !== conditions[0] || r.weatherMinutes === 0)
  )
}
export function score(t: Task, r?: Result | Estimate) {
  if (r?.auto) {
    const delay = r.delay ?? 0
    const work = r.work ?? duration(t)
    const load = (work * t.grade) / 5 + delay * 0.5 + (r.weatherMinutes ?? 0)
    return Math.max(0, Math.round(100 - load / 12))
  }
  const work = r?.work ?? duration(t)
  const load = (work * (r?.grade ?? t.grade)) / 5 + (r ? r.delay * 0.5 + r.weatherMinutes + r.lost : 0)
  return Math.max(0, Math.round(100 - load / 12))
}
export function checked(t: Task, book?: Book) {
  const row = book?.checks?.[t.key]
  return row &&
    row.signature === signature(t) &&
    (row.result.auto ? t.end <= Date.now() : valid(t, row.result))
    ? row.result
    : undefined
}
export function withObservations(book: Book, history?: History, now = Date.now()): Book {
  if (!history || !book.fixed?.length || (book.closed && summary(book.fixed, book).applied)) return book
  const checks = { ...book.checks }
  for (const t of book.fixed) {
    const old = checked(t, book)
    if (old && !old.auto) continue
    const result = estimateResult(t, history, now)
    if (
      result &&
      (!old ||
        (result.observed >= old.observed &&
          (old.work === undefined || result.work !== undefined) &&
          (old.delay === undefined || result.delay !== undefined)))
    )
      checks[t.key] = { signature: signature(t), result }
  }
  return { ...book, checks }
}
export function checkResult(t: Task, r: Result, book: Book): Book {
  if (!valid(t, r)) return book
  return { ...book, checks: { ...book.checks, [t.key]: { signature: signature(t), result: r } } }
}
export function summary(tasks: Task[], book: Book) {
  const done = tasks.filter((t) => checked(t, book))
  const rows = Object.fromEntries(done.map((t) => [t.key, book.checks![t.key]]))
  const avg = (list: Task[], actual = false) =>
    list.length
      ? Math.round(
          list.reduce((n, t) => n + score(t, actual ? checked(t, book) : undefined), 0) / list.length,
        )
      : null
  const applied =
    !!book.closed &&
    book.closed.total === tasks.length &&
    Object.keys(rows).length === tasks.length &&
    tasks.every((t) => JSON.stringify(rows[t.key]) === JSON.stringify(book.closed!.rows[t.key]))
  return {
    rows,
    count: done.length,
    total: tasks.length,
    expected: avg(tasks),
    before: avg(done),
    after: avg(done, true),
    applied,
  }
}
export function settle(tasks: Task[], book: Book): Book {
  const { rows, count, total } = summary(tasks, book)
  if (!count || count !== total) return book
  return { ...book, closed: { time: Date.now(), rows, total } }
}
export function taskFor(s: Sailing): Task {
  const start = Date.parse(s.date + 'T' + s.start + '+09:00')
  const end = start + ((minute(s.end) - minute(s.start) + 1440) % 1440) * 60000
  return {
    key: s.date + '/' + keyOf(s),
    date: s.date,
    vessel: s.vessel,
    label: keyOf(s) + ' · ' + s.team + '조',
    start,
    end,
    grade: s.grade,
    spans: s.crew.map((id) => ({ id, start, end })),
  }
}
export type WorkerScore = { id: string; points: number; count: number; minutes: number }
export function workerScores(tasks: Task[], book: Book) {
  const totals = new Map<string, WorkerScore>()
  for (const t of tasks) {
    const r = checked(t, book)
    if (!r || t.end <= t.start) continue
    for (const id of new Set(t.spans.map((p) => p.id))) {
      const spans = t.spans.filter((p) => p.id === id)
      const minutes = (a: number, b: number) =>
        spans.reduce((sum, p) => sum + Math.max(0, Math.min(p.end, b) - Math.max(p.start, a)) / 60000, 0)
      const assigned = minutes(t.start, t.end)
      if (!assigned) continue
      const share = assigned / duration(t)
      // Older settlements only retained totals, so prorate those by time on duty.
      const work =
        r.auto && r.started && r.finished
          ? minutes(r.started, r.finished)
          : (r.work ?? duration(t)) * share
      const delay = r.auto && r.eta && r.berth ? minutes(r.eta, r.berth) : (r.delay ?? 0) * share
      const weather =
        r.auto && r.riskHours
          ? r.riskHours.reduce((n, h) => n + minutes(h, h + hr), 0)
          : (r.weatherMinutes ?? 0) * share
      const load =
        (work * (r.auto ? t.grade : r.grade)) / 5 + delay * 0.5 + weather + (r.auto ? 0 : r.lost * share)
      const row = totals.get(id) ?? { id, points: 0, count: 0, minutes: 0 }
      row.points += Math.max(0, Math.round(100 - load / 12))
      row.minutes += assigned
      row.count++
      totals.set(id, row)
    }
  }
  return [...totals.values()]
    .map((x) => ({ ...x, points: Math.round(x.points / x.count) }))
    .sort((a, b) => a.points - b.points || a.id.localeCompare(b.id))
}
export function priorMonth(data: Store, key: string) {
  const [source, month] = key.split('/')
  const previous = new Date(Date.parse(month + '-01T00:00:00Z') - 86400000).toISOString().slice(0, 7)
  const book = data.monthlyOps?.[source + '/' + previous]
  const tasks =
    source === 'kit'
      ? (book?.fixed ?? [])
      : (data.plans[Number(previous.slice(5))] ?? [])
          .filter((s) => s.confirmed && s.date.startsWith(previous))
          .map(taskFor)
  const rows = book?.closed && summary(tasks, book).applied ? workerScores(tasks, book) : []
  const scores = new Map(rows.map((r) => [r.id, r.points]))
  // One initial adjustment per worker, in minutes × grade. Never changes eligibility.
  const loads = Object.fromEntries(rows.map((r) => [r.id, (100 - r.points) * 6]))
  return { previous, rows, scores, loads }
}

export type Batch = { tasks: Task[]; added: Task[]; held: string[]; plans?: Sailing[] }
export function planBatch(data: Store, n: number): Batch {
  const plans = data.plans[n].slice()
  const logs = records((n - 1) as Month, data.edits)
  const other = Object.entries(data.plans)
    .filter(([m]) => +m !== n)
    .flatMap(([, list]) => list)
  const actions = Object.values(data.actions).flat()
  const tasks = plans.filter((s) => s.confirmed).map(taskFor)
  const weights = new Map(
    Object.entries(priorMonth(data, 'plan/2026-' + String(n).padStart(2, '0')).loads),
  )
  const charge = (t: Task) =>
    t.spans.forEach(({ id }) => weights.set(id, (weights.get(id) ?? 0) + duration(t) * t.grade))
  tasks.forEach(charge)
  const added: Task[] = [],
    held: string[] = []
  for (const s of plans
    .filter((s) => !s.confirmed)
    .sort((a, b) => taskFor(a).start - taskFor(b).start)) {
    const options = candidates(s, logs, [...other, ...plans], actions)
    const available = options.filter((p) => !p.blocked)
    available.sort((a, b) => (weights.get(a.id) ?? 0) - (weights.get(b.id) ?? 0))
    const crew = available.slice(0, s.need).map((p) => p.id)
    if (crew.length !== s.need || s.crew.length || taskFor(s).end <= taskFor(s).start) {
      held.push(s.date + ' ' + s.vessel + ' · 인원·기존 배정 확인')
      continue
    }
    const fixed = { ...s, crew, confirmed: true }
    plans[plans.indexOf(s)] = fixed
    const t = taskFor(fixed)
    tasks.push(t)
    charge(t)
    added.push(t)
  }
  return { tasks: tasks.sort((a, b) => a.start - b.start), added, held, plans }
}
export const kitKey = (date: string, kind: string, v: Vessel) => date + '/' + kind + '/' + v.id
export function kitBatch(data: Store, month: string, calls: Vessel[], fetchedAt?: string): Batch {
  const fixed = data.monthlyOps?.['kit/' + month]?.fixed ?? []
  const tasks = [...fixed],
    added: Task[] = [],
    held: string[] = []
  const loads: Record<string, number> = priorMonth(data, 'kit/' + month).loads
  const charge = (t: Task) =>
    t.spans.forEach((p) => (loads[p.id] = (loads[p.id] ?? 0) + ((p.end - p.start) / 60000) * t.grade))
  fixed.forEach(charge)
  for (const date of scheduleDates(calls).filter((d) => d.startsWith(month + '-'))) {
    for (const kind of ['D', 'N'] as const) {
      const plan = kitPlan(calls, date, kind, data.roster ?? {}, loads)
      for (const j of plan.jobs) {
        const key = kitKey(date, kind, j.v)
        if (fixed.some((t) => t.key === key)) continue
        const fail = (reason: string) => held.push(date + ' ' + j.v.name + ' · ' + reason)
        if (!j.end || !j.v.boxes || !j.portions.length) {
          fail(j.task)
          continue
        }
        const spans = j.portions.map((p) => ({ id: p.worker?.id ?? '', start: p.start, end: p.end }))
        if (
          spans.some(
            (p) =>
              !p.id ||
              tasks.some((t) =>
                t.spans.some((q) => p.id === q.id && p.start < q.end && p.end > q.start),
              ),
          )
        ) {
          fail('담당자 확인')
          continue
        }
        const grade = gradeFrom(j.v.boxes, (Date.parse(j.v.etd!) - Date.parse(j.v.eta)) / 60000)
        const t = {
          key,
          date,
          vessel: j.v.name,
          ...(fetchedAt ? { eta: Date.parse(j.v.eta), published: Date.parse(fetchedAt) } : {}),
          label: (j.v.voyage ?? j.v.id) + ' · ' + j.task,
          grade,
          start: j.start,
          end: j.end,
          spans,
        }
        tasks.push(t)
        added.push(t)
        charge(t)
      }
    }
  }
  return { tasks: tasks.sort((a, b) => a.start - b.start), added, held }
}
export function applyBatch(data: Store, key: string, b: Batch): Store {
  if (!b.added.length) return data
  if (b.plans) return { ...data, plans: { ...data.plans, [Number(key.slice(-2))]: b.plans } }
  return {
    ...data,
    monthlyOps: { ...data.monthlyOps, [key]: { ...data.monthlyOps?.[key], fixed: b.tasks } },
  }
}
export function assignedPlan(data: Store, date: string, kind: 'D' | 'N', calls: Vessel[]) {
  const month = date.slice(0, 7)
  const carry = priorMonth(data, 'kit/' + month)
  const proposals = carry.rows.length ? kitBatch(data, month, calls).added : []
  const plan = kitPlan(calls, date, kind, data.roster ?? {}, carry.loads)
  const fixed = data.monthlyOps?.['kit/' + date.slice(0, 7)]?.fixed ?? []
  const locked = fixed.filter((t) => t.key.startsWith(date + '/' + kind + '/'))
  const jobs = plan.jobs.map((j) => {
    const t = locked.find((t) => t.key === kitKey(date, kind, j.v))
    if (t) {
      const conflict =
        t.start !== j.start ||
        t.end !== j.end ||
        !j.v.boxes ||
        t.spans.some((p) => {
          const pause = plan.shift.start + record(data.roster ?? {}, date, member(p.id)).slot * hr
          return p.start < pause + hr && p.end > pause
        })
      return {
        ...j,
        state: conflict ? '재검토' : '확정',
        portions: conflict ? [] : t.spans.map((p) => ({ ...p, worker: member(p.id) })),
      }
    }
    const proposal = proposals.find((t) => t.key === kitKey(date, kind, j.v))
    if (proposal)
      return {
        ...j,
        state: '편성안',
        portions: proposal.spans.map((p) => ({ ...p, worker: member(p.id) })),
      }
    const overlap = j.portions.some((p) =>
      locked.some((t) =>
        t.spans.some((q) => q.id === p.worker?.id && q.start < p.end && q.end > p.start),
      ),
    )
    return { ...j, state: overlap ? '재검토' : '편성안', portions: overlap ? [] : j.portions }
  })
  return { ...plan, jobs, priorScores: carry.scores }
}

const headers = [
  '근무키',
  '선박',
  '예정분',
  '예상강도',
  '배정ID',
  '관측날씨',
  '실작업분',
  '실제강도',
  '지연대기분',
  '기상추가분',
  '휴게손실분',
]
const columns = ['weather', 'work', 'grade', 'delay', 'weatherMinutes', 'lost'] as const
const identity = (t: Task) => [
  t.key,
  t.vessel,
  String(duration(t)),
  String(t.grade),
  t.spans.map((p) => p.id + '@' + p.start + '-' + p.end).join('|'),
]
export function resultSheet(tasks: Task[], book: Book) {
  return [
    headers,
    ...tasks.map((t) => {
      const r = checked(t, book)
      return [...identity(t), ...columns.map((k) => (r && !r.auto ? String(r[k]) : ''))]
    }),
  ]
}
export function readSheet(tasks: Task[], rows: string[][], book: Book) {
  if (JSON.stringify(rows[0]) !== JSON.stringify(headers))
    throw Error('내려받은 양식의 열 이름과 순서를 확인하세요.')
  const seen = new Set<string>()
  let next = book,
    changed = 0
  for (const [i, row] of rows.entries()) {
    if (!i) continue
    const t = tasks.find((item) => item.key === row[0])
    if (
      !t ||
      row.length !== headers.length ||
      seen.has(t.key) ||
      identity(t).some((v, k) => row[k] !== v)
    )
      throw Error(i + 1 + '행 · 중복 또는 확정 근무표와 일치하지 않는 배정입니다.')
    seen.add(t.key)
    const values = row.slice(5).map((v) => v.trim())
    if (values.every((v) => !v)) continue
    const [weather, ...numbers] = values
    const [work, grade, delay, weatherMinutes, lost] = numbers.map(Number)
    const result = { weather, work, grade, delay, weatherMinutes, lost }
    if (values.slice(1).some((v) => !/^\d+$/.test(v)) || !valid(t, result))
      throw Error(i + 1 + '행 · 근무 종료 여부와 날씨, 분 단위 실적, 강도를 확인하세요.')
    if (checked(t, book)) changed++
    next = checkResult(t, result, next)
  }
  if (next === book) throw Error('실적이 입력된 행이 없습니다.')
  return { next, changed }
}
