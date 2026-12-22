import {
  duty,
  key,
  member,
  members,
  record,
  slots,
  rosterMonths,
  monthDates,
  type Roster,
  type Worker,
  type Group,
} from './roster.ts'
import type { WatchInfo } from './portBoard.ts'

export const reasons = [
  '지원자 미도착',
  '호출 업무 지속',
  '입항 일정 변경',
  '그 밖의 현장 사유',
] as const
export type Result = { start: number; end: number } | { reason: (typeof reasons)[number] }
export type Cover = { supportId?: string; result?: Result }
export type Step =
  | { kind: 'assign'; supportId: string; verified: boolean }
  | { kind: 'return'; start: string; end: string }
  | { kind: 'skip'; reason: (typeof reasons)[number] }
  | { kind: 'clear' }
export function supportPool(roster: Roster, date: string, p: Worker) {
  const people = members(p.group),
    slot = record(roster, date, p).slot
  return people.filter(
    (w) =>
      w.position >= 12 &&
      record(roster, date, w).slot !== slot &&
      !people.some((other) => {
        const r = record(roster, date, other)
        return r.slot === slot && r.cover?.supportId === w.id
      }),
  )
}
export function slotStart(date: string, p: Worker, slot: number) {
  return (((duty(date, p.group) === 'D' ? 7 : 19) + slot) % 24) * 60
}
export function minutes(clock: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(clock)) return NaN
  return Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3))
}
export function supportStep(roster: Roster, date: string, id: string, step: Step): Roster {
  const p = member(id)
  if (
    !p ||
    p.position >= 12 ||
    !rosterMonths.includes(date.slice(0, 7)) ||
    !monthDates(date.slice(0, 7)).includes(date) ||
    duty(date, p.group) === 'OFF'
  )
    return roster
  const r = record(roster, date, p),
    slot = r.slot
  if (r.request?.state === '검토 중' || !slots(p).includes(slot)) return roster
  const write = (cover: Cover | undefined, reissue = false) => ({
    ...roster,
    [key(date, id)]: { ...r, cover, ...(reissue ? { seen: false, revision: r.revision + 1 } : {}) },
  })
  if (step.kind === 'clear') return r.cover ? write(undefined, !!r.cover.supportId) : roster
  if (r.cover?.result) return roster
  if (step.kind === 'assign') {
    if (!step.verified || r.cover || !supportPool(roster, date, p).some((w) => w.id === step.supportId))
      return roster
    return write({ supportId: step.supportId }, true)
  }
  if (step.kind === 'skip') {
    if (!reasons.includes(step.reason)) return roster
    return write({ ...r.cover, result: { reason: step.reason } })
  }
  if (!r.cover?.supportId || !r.seen) return roster
  const from = slotStart(date, p, slot),
    start = minutes(step.start),
    end = minutes(step.end)
  if (!(start >= from && end > start && end <= from + 60)) return roster
  return write({ ...r.cover, result: { start, end } })
}
export function durationOf(result?: Result) {
  return result ? ('reason' in result ? 0 : result.end - result.start) : null
}
export function overview(roster: Roster, date: string, group: Group, info?: WatchInfo) {
  const crew = members(group).filter((p) => p.position < 12)
  const rows = crew.map((p) => {
    const r = record(roster, date, p),
      slot = info?.slots[r.slot],
      minutes = durationOf(r.cover?.result)
    return { p, r, minutes, slot, overlap: !!slot?.peak || !!slot?.flags.length }
  })
  const gaps = rows.filter((x) => x.overlap && !x.r.cover)
  const unconfirmed = rows.filter((x) => x.r.cover?.supportId && !x.r.seen && x.minutes === null)
  const waiting = rows.filter((x) => x.r.cover?.supportId && x.r.seen && x.minutes === null)
  const done = rows.filter((x) => x.minutes !== null)
  const short = done.filter((x) => x.minutes! < 60)
  // 먼저 인계 결과를 기록하고, 배정 수신과 기상·접안 중첩 순으로 확인한다.
  const priority =
    waiting[0] ??
    unconfirmed[0] ??
    gaps.find((x) => x.slot?.peak && x.slot.flags.length) ??
    gaps[0] ??
    short[0] ??
    done[0] ??
    rows.find((x) => !x.r.cover) ??
    rows[0]
  return { rows, gaps, unconfirmed, waiting, done, short, priority }
}
