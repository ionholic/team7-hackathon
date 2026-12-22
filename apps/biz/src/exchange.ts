import {
  interval,
  keyOf,
  people,
  overlap,
  relief,
  type Sailing,
  type Store,
  type Month,
  staffSummary,
  records,
} from './model.ts'

// 근로자 역할로 연습하는 향후 배정이다. 컨디션, 상세 사유, 자유 입력은 전송하지 않는다.
export const ownerId = 'GM001'
export const causes = ['일정 중복', '근무 순서 조정', '기타 개인 일정'] as const
export const declines = [
  '교대 가능 인원 부족',
  '필요 숙련도 미충족',
  '현장 인수 일정 재협의 필요',
] as const
export type Exchange = {
  id: string
  staff: string
  month: 5 | 6
  key: string
  date: string
  start: string
  end: string
  vessel: string
  cause: (typeof causes)[number]
  state: '검토 중' | '철회' | '승인' | '반려'
  review?: string
  reviewedAt?: string
  replacement?: string
  reason?: (typeof declines)[number]
}
export function exchangeJob(d: Store, x: Exchange) {
  return d.plans[x.month]?.find(
    (s) =>
      keyOf(s) === x.key &&
      s.date === x.date &&
      s.start === x.start &&
      s.end === x.end &&
      s.confirmed &&
      s.crew.includes(x.staff),
  )
}
export const waiting = (d: Store) =>
  (d.exchanges || []).filter((x) => x.state === '검토 중' && exchangeJob(d, x))
export const sameShift = (x: Exchange, s: Sailing) => x.key === keyOf(s) && x.date === s.date
export function ask(d: Store, job: Sailing, cause: Exchange['cause']): Store {
  const month = Number(job.date.slice(5, 7)) as 5 | 6
  const list = d.exchanges || []
  if (!causes.includes(cause) || waiting(d).some((x) => sameShift(x, job))) return d
  const x: Exchange = {
    id: 'E' + (list.length + 1),
    staff: ownerId,
    month,
    key: keyOf(job),
    date: job.date,
    start: job.start,
    end: job.end,
    vessel: job.vessel,
    cause,
    state: '검토 중',
  }
  return exchangeJob(d, x) ? { ...d, exchanges: [x, ...list] } : d
}
export function substitutes(d: Store, x: Exchange) {
  const job = exchangeJob(d, x)
  if (!job) return []
  const base = records((x.month - 1) as Month, d.edits)
  const duties = Object.values(d.plans).flat()
  const covers = Object.values(d.actions).flat()
  return people
    .filter((p) => p.team === job.team && !job.crew.includes(p.id))
    .filter(
      (p) =>
        !duties.some((s) => s.crew.includes(p.id) && overlap(job, s)) &&
        !covers.some((a) => a.cover === p.id && overlap(job, relief(a.date))),
    )
    .map((p) => {
      const scheduled = d.plans[x.month].filter((j) => j.confirmed && j.crew.includes(p.id))
      return {
        ...p,
        shifts: scheduled.length + d.actions[x.month].filter((a) => a.cover === p.id).length,
        high: scheduled.filter((s) => s.grade >= 4).length,
        load: staffSummary(base, p.id).actual,
      }
    })
    .sort(
      (a, b) => a.shifts - b.shifts || a.high - b.high || a.load - b.load || a.id.localeCompare(b.id),
    )
}
export function nearbyDuties(d: Store, job: Sailing, id: string) {
  const [start, end] = interval(job)
  const duties = [
    ...Object.values(d.plans)
      .flat()
      .filter((s) => s.confirmed && s.crew.includes(id) && s !== job),
    ...Object.values(d.actions)
      .flat()
      .filter((a) => a.cover === id)
      .map((a) => relief(a.date)),
  ]
  const gaps = duties.map((s) => {
    const [from, to] = interval(s)
    return { s, before: start - to, after: from - end }
  })
  return {
    previous: gaps.filter((g) => g.before >= 0).sort((a, b) => a.before - b.before)[0],
    next: gaps.filter((g) => g.after >= 0).sort((a, b) => a.after - b.after)[0],
    conflicts: duties.filter((s) => overlap(s, job)),
  }
}
type Result =
  | { state: '승인'; replacement: string; review: string }
  | { state: '반려'; reason: (typeof declines)[number] }
  | { state: '철회' }
export function resolveExchange(d: Store, id: string, result: Result): Store {
  const x = d.exchanges?.find((x) => x.id === id)
  if (!x || x.state !== '검토 중') return d
  const job = exchangeJob(d, x)
  if (!job) return d
  let plans = d.plans
  if (result.state === '승인') {
    if (
      !result.review?.trim() ||
      job.crew.length !== job.need ||
      !substitutes(d, x).some((p) => p.id === result.replacement)
    )
      return d
    const crew = job.crew.map((code) => (code === x.staff ? result.replacement : code))
    if (new Set(crew).size !== job.need) return d
    plans = { ...plans, [x.month]: plans[x.month].map((s) => (s === job ? { ...job, crew } : s)) }
  }
  if (result.state === '반려' && !declines.includes(result.reason)) return d
  return {
    ...d,
    plans,
    exchanges: d.exchanges!.map((row) =>
      row === x ? { ...x, ...result, reviewedAt: new Date().toISOString() } : row,
    ),
  }
}
