import { groupOn } from './rotation.ts'
import type { Vessel } from './kitFeed.ts'
import { estimate, hr, workDate, type DutyKind } from './portBoard.ts'
import { workers, record, type Roster, type Worker } from './roster.ts'
import { offsetDate } from './operations.ts'

export function scheduleDates(calls: Vessel[]) {
  const dates = new Set<string>()
  for (const v of calls) {
    const first = workDate(Date.parse(v.eta))
    const last = v.etd ? workDate(Date.parse(v.etd) - 1) : first
    // Avoid iterating an unbounded range if a cached timestamp is damaged.
    for (let i = 0; i < 62; i++) {
      const date = offsetDate(first, i)
      dates.add(date)
      if (date >= last) break
    }
  }
  return [...dates].sort()
}
function workLabel(v: Vessel) {
  if (!v.etd) return '출항 시각 확인'
  if (!v.boxes) return '물량 확인'
  if (v.inBoxes == null) return '컨테이너 수량 검수'
  return (v.inBoxes && v.outBoxes ? 'IN·OUT' : v.inBoxes ? 'IN' : 'OUT') + ' 수량 검수'
}
type Segment = { start: number; end: number; worker?: Worker }
export function kitPlan(
  vessels: Vessel[],
  date: string,
  kind: DutyKind,
  roster: Roster,
  loads: Record<string, number> = {},
) {
  const shift = estimate(vessels, [], date, kind)
  const crew = workers
    .filter((p) => p.position < 12 && p.group === groupOn(date, kind))
    .map((worker) => ({
      worker,
      pause: shift.start + record(roster, date, worker).slot * hr,
      minutes: loads[worker.id] ?? 0,
      until: shift.start,
    }))
  const jobs = shift.calls
    .map((v) => {
      const start = Math.max(shift.start, Date.parse(v.eta))
      const end = v.etd ? Math.min(shift.end, Date.parse(v.etd)) : null
      const portions: Segment[] = []
      return { v, start, end, task: workLabel(v), portions }
    })
    .sort(
      (a, b) => a.start - b.start || (b.v.boxes ?? 0) - (a.v.boxes ?? 0) || a.v.id.localeCompare(b.v.id),
    )
  // One proposed lead per call. At each boundary keep the current lead if available.
  const active = jobs.filter((j) => j.end && j.v.boxes)
  const cuts = [
    ...new Set([
      ...active.flatMap((j) => [j.start, j.end!]),
      ...crew.flatMap((p) => [p.pause, p.pause + hr]),
    ]),
  ].sort((a, b) => a - b)
  for (let i = 1; i < cuts.length; i++) {
    const start = cuts[i - 1],
      end = cuts[i]
    const open = active.filter((j) => j.start <= start && j.end! >= end)
    const available = crew.filter((p) => start < p.pause || start >= p.pause + hr)
    const continuing = new Set(open.map((j) => j.portions.at(-1)?.worker))
    for (const j of open) {
      const last = j.portions.at(-1)
      const free = available.filter((p) => p.until <= start)
      const lead =
        free.find((p) => p.worker === last?.worker) ??
        free
          .filter((p) => !continuing.has(p.worker))
          .sort((a, b) => {
            // Prefer a full watch over a short handoff immediately before a break.
            const coverage = (pause: number) => (pause <= start ? j.end! : Math.min(pause, j.end!))
            return coverage(b.pause) - coverage(a.pause) || a.minutes - b.minutes
          })[0]
      if (lead) {
        lead.minutes += (end - start) / 60000
        lead.until = end
      }
      if (last && last.worker === lead?.worker) last.end = end
      else j.portions.push({ start, end, worker: lead?.worker })
    }
  }
  return { shift, jobs, crew }
}
