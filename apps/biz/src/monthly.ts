import { burden, monthDays, records, report, pct, type Edit, type Entry, type Month } from './model.ts'
import { buildHistory } from './operations.ts'

export const highActual = (e: Entry) => e.actual >= 4
export const escalated = (e: Entry) => e.expected < 4 && highActual(e)
export const eased = (e: Entry) => e.expected >= 4 && !highActual(e)
export const gradeName = (grade: number) => (grade >= 4 ? '높음' : grade === 3 ? '보통' : '낮음')
export const gradeTasks = [
  '',
  '기록 정리 위주',
  '일부 물량만 확인',
  '수량·외관 대조',
  '개별 번호·봉인 대조 또는 추가 확인',
  '개별 대조에 반복 재확인까지 수행',
]
export const plannedTask = (e: Entry) =>
  e.expected === 4 ? '컨테이너 번호·봉인 대조' : '벌크 수량·외관 대조'
export function gradeFlow(rows: Entry[]) {
  const before = rows.filter((e) => e.expected >= 4).length
  const added = rows.filter(escalated).length
  const removed = rows.filter(eased).length
  return { before, added, removed, after: rows.filter(highActual).length }
}

// 근무 시작일을 기준으로 자정 이후 항차도 같은 야간 근무에 귀속한다.
export function monthSummary(month: Month, edits: Record<string, Edit>) {
  const rows = records(month, edits)
  const r = report(month, rows)
  const h = buildHistory(rows)
  const calls = h.calls.length
  const delayed = h.calls.filter((c) => c.arrival > c.eta)
  const days = Array.from({ length: monthDays(month) }, (_, i) => {
    const day = i + 1
    const shifts = h.shifts.filter((s) => s.e.day === day)
    const ids = new Set(shifts.flatMap((s) => [s.first, s.last]))
    const voyages = h.calls.filter((c) => ids.has(c.id))
    return {
      day,
      shifts,
      voyages,
      high: shifts.filter((s) => highActual(s.e)).length,
      late: voyages.filter((c) => c.arrival > c.eta).length,
    }
  })
  const minutes = h.shifts.reduce(
    (t, s) => ({
      active: t.active + s.e.first + s.e.last,
      wait: t.wait + s.wait,
      rest: t.rest + s.rest,
    }),
    { active: 0, wait: 0, rest: 0 },
  )
  const flow = gradeFlow(rows)
  const extended = h.shifts.filter((s) => s.end > 1800)
  const extra = extended.reduce((total, s) => total + s.end - 1800, 0)
  return {
    month,
    r,
    days,
    calls,
    extra,
    extended: extended.length,
    delayed: delayed.length,
    minutes,
    flow,
    lostRate: pct(r.lost, r.size),
    highRate: pct(flow.after, r.size),
    delayRate: pct(delayed.length, calls),
    avg: rows.reduce((n, e) => n + burden(e), 0) / r.size,
  }
}
export type Summary = ReturnType<typeof monthSummary>
export const months = (edits: Record<string, Edit>) =>
  [monthSummary(4, edits), monthSummary(5, edits)] as const
export function comparisonCSV(edits: Record<string, Edit>) {
  return [
    [
      '근무 시작월',
      '연결 항차',
      '예정 후 입항',
      '지연 비율(%)',
      '야간 근무',
      '예상 고강도',
      '실제 고강도',
      '보통→고강도',
      '고강도→3점 이하',
      '실작업(분)',
      '호출 대기(분)',
      '휴게(분)',
      '근무당 평균 부담(점·시간)',
      '전후 응답',
      '피로 2점 이상 상승',
      '피로 상승률(%)',
      '휴게 누락',
      '누락률(%)',
      '06시 이후 퇴근 건수',
      '추가 대기 합계(인·분)',
    ],
    ...months(edits).map(
      ({ month, r, calls, delayed, delayRate, minutes, flow, avg, lostRate, extended, extra }) => [
        month + '월',
        calls,
        delayed,
        delayRate,
        r.size,
        flow.before,
        flow.after,
        flow.added,
        flow.removed,
        minutes.active,
        minutes.wait,
        minutes.rest,
        Number(avg.toFixed(1)),
        r.survey?.pairs ?? '보류',
        r.survey?.up ?? '보류',
        r.survey?.rate ?? '보류',
        r.lost,
        lostRate,
        extended,
        extra,
      ],
    ),
  ]
}
