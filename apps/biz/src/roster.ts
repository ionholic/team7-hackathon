// 12월 교대 편성 예시. 4·5월의 가상 야간 실적과 인원 식별자만 공유한다.
import { pad, people } from './model.ts'
import { offsetDate } from './operations.ts'

export const referenceDay = '2026-12-21'
export const groups = ['A', 'B', 'C'] as const
export type Group = (typeof groups)[number]
const cycle = ['D', 'D', 'N', 'N', 'OFF', 'OFF'] as const
export type Duty = (typeof cycle)[number]
export const codes = { D: '주', N: '야', OFF: '휴' } as const
export const duties = { D: '주간', N: '야간', OFF: '휴무' } as const
export const clocks = {
  D: { start: '08:00', end: '20:00' },
  N: { start: '20:00', end: '08:00' },
  OFF: { start: '00:00', end: '00:00' },
} as const
// 기존 시연 기간을 보존하고 실제 조회일 전후도 같은 가상 순환 규칙으로 표시한다.
const todayKst = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10)
export const rosterMonths = [
  ...new Set([
    '2026-11',
    '2026-12',
    '2027-01',
    ...[-31, 0, 31].map((n) => offsetDate(todayKst, n).slice(0, 7)),
    ...[-2, 5].map((n) => offsetDate(todayKst, n).slice(0, 7)),
  ]),
].sort()
export const workers = people.map(({ id, name }, i) => ({
  id,
  name,
  group: groups[Math.floor(i / 17)],
  position: i % 17,
}))
export type Worker = (typeof workers)[number]
export const member = (id: string) => workers.find((p) => p.id === id)!
export const members = (group: Group) => workers.filter((p) => p.group === group)
export const myId = 'GM001'
export function duty(date: string, group: Group): Duty {
  const day = (Date.parse(date) - Date.parse('2026-12-01')) / 86400000
  const i = day + groups.indexOf(group) * 2
  return cycle[((i % 6) + 6) % 6]
}
export function monthDates(month: string) {
  const [year, m] = month.split('-').map(Number)
  const length = new Date(Date.UTC(year, m, 0)).getUTCDate()
  return Array.from({ length }, (_, i) => month + '-' + pad(i + 1))
}
export const weekday = (day: string) => new Date(day).getUTCDay()
export const dayName = (day: string) =>
  Number(day.slice(5, 7)) + '월 ' + Number(day.slice(8)) + '일 (' + '일월화수목금토'[weekday(day)] + ')'
export function totals(month: string, group: Group) {
  const count = { D: 0, N: 0, OFF: 0 }
  for (const date of monthDates(month)) count[duty(date, group)]++
  return count
}
export function nextWork(date: string, group: Group) {
  let d = offsetDate(date, 1)
  while (duty(d, group) === 'OFF') d = offsetDate(d, 1)
  return d
}
export type Change = {
  cover?: import('./rosterSupport.ts').Cover
  slot: number
  revision: number
  seen?: boolean
  request?: { to: number; state: '검토 중' | '승인' | '반려' | '철회' }
}
export type Roster = Record<string, Change>
export const key = (date: string, id: string) => date + '_' + id
export function record(roster: Roster, date: string, p: Worker): Change {
  return (
    roster[key(date, p.id)] ?? {
      slot: p.position < 12 ? [6, 5, 7][p.position % 3] : 3 + (p.position % 2),
      revision: 1,
    }
  )
}
export function station(date: string, p: Worker) {
  const kind = duty(date, p.group)
  if (kind === 'OFF') return '휴무'
  if (p.position >= 12) return '선석 순회 · 교대 지원'
  const berth = p.position < 6 ? 1 : 2
  const no = kind === 'D' ? berth : 5 - berth
  return berth + '선석 · 가상해운' + pad(no) + '호 · ' + (berth === 1 ? '컨테이너' : '벌크')
}
export const clockAt = (type: Duty, slot: number) => pad(((type === 'D' ? 8 : 20) + slot) % 24) + ':00'
export function pauseLabel(type: Duty, slot: number) {
  return type === 'OFF'
    ? '—'
    : (type === 'N' && slot >= 4 ? '익일 ' : '') + clockAt(type, slot) + '–' + clockAt(type, slot + 1)
}
export const dutyClock = (type: Duty) =>
  type === 'OFF'
    ? '근무 시작 없음'
    : clocks[type].start + ' – ' + (type === 'N' ? '익일 ' : '') + clocks[type].end
export function role(p: Worker) {
  return p.position < 6
    ? '개별 번호·봉인 대조 · 예상 4점'
    : p.position < 12
      ? '수량·외관 대조 · 예상 3점'
      : '인계와 휴게 교대 지원'
}
export const slots = (p: Worker) => (p.position < 12 ? [5, 6, 7, 8] : [3, 4])
export function capacity(roster: Roster, date: string, p: Worker, slot: number) {
  const group = members(p.group)
  const workersOnBreak = group.filter(
    (a) => a.position < 12 && a.id !== p.id && record(roster, date, a).slot === slot,
  ).length
  const support = group.filter(
    (a) => a.position >= 12 && a.id !== p.id && record(roster, date, a).slot !== slot,
  ).length
  return support - workersOnBreak
}
export function available(roster: Roster, date: string, p: Worker, slot: number) {
  if (duty(date, p.group) === 'OFF' || !slots(p).includes(slot)) return false
  return p.position < 12 ? capacity(roster, date, p, slot) > 0 : capacity(roster, date, p, slot) >= 0
}

export type Action = { kind: '확인' | '철회' | '승인' | '반려' } | { kind: '요청' | '변경'; to: number }
export function change(roster: Roster, date: string, id: string, action: Action): Roster {
  const p = member(id)
  if (
    !p ||
    !rosterMonths.includes(date.slice(0, 7)) ||
    !monthDates(date.slice(0, 7)).includes(date) ||
    duty(date, p.group) === 'OFF'
  )
    return roster
  const old = record(roster, date, p),
    pending = old.request?.state === '검토 중'
  if (old.cover && action.kind !== '확인') return roster
  let value: Change
  if (action.kind === '확인') {
    if (old.seen) return roster
    value = { ...old, seen: true }
  } else if (action.kind === '요청' || action.kind === '변경') {
    if (pending || action.to === old.slot || !available(roster, date, p, action.to)) return roster
    value =
      action.kind === '요청'
        ? { ...old, request: { to: action.to, state: '검토 중' } }
        : { slot: action.to, revision: old.revision + 1 }
  } else {
    if (!old.request || !pending) return roster
    const to = old.request.to
    if (action.kind === '승인' && !available(roster, date, p, to)) return roster
    value = {
      ...(action.kind === '승인' ? { slot: to, revision: old.revision + 1 } : old),
      request: { to, state: action.kind },
    }
  }
  return { ...roster, [key(date, id)]: value }
}

export function shift(roster: Roster, date: string, p: Worker) {
  const type = duty(date, p.group),
    { slot, revision } = record(roster, date, p)
  const endDate = type === 'N' ? offsetDate(date, 1) : date
  const instant = (h: number) =>
    offsetDate(date, type === 'N' && h >= 4 ? 1 : 0) + 'T' + clockAt(type, h) + ':00+09:00'
  return {
    date,
    type,
    ...clocks[type],
    endDate,
    revision,
    shiftId: 'demo-' + p.id + '-' + date,
    rest: type === 'OFF' ? null : { startAt: instant(slot), endAt: instant(slot + 1) },
  }
}
// 한 사람의 근무표만 명시적으로 구성한다. 요청 사유와 건강 관련 자료는 포함하지 않는다.
export function packageForCoach(roster: Roster, month: string, p: Worker) {
  return {
    schema: 'swimpyo.roster.v1',
    demo: true,
    timeZone: 'Asia/Seoul',
    month,
    assignments: monthDates(month).map((date) => shift(roster, date, p)),
  }
}
export function rosterSheet(roster: Roster, month: string) {
  return [
    ['날짜', '요일', 'A조', 'B조', 'C조', '주간 인원', '야간 인원', '휴무 인원', '휴게 조정 대기'],
    ...monthDates(month).map((date) => {
      const counts = { D: 0, N: 0, OFF: 0 }
      for (const p of workers) counts[duty(date, p.group)]++
      return [
        date,
        '일월화수목금토'[weekday(date)],
        ...groups.map((g) => duties[duty(date, g)]),
        counts.D,
        counts.N,
        counts.OFF,
        workers.filter((p) => record(roster, date, p).request?.state === '검토 중').length,
      ]
    }),
  ]
}
export function personalSheet(roster: Roster, month: string, p: Worker) {
  return [
    ['근무 시작일', '근무', '시작', '종료일', '종료', '담당', '휴게 시작', '휴게 종료', '배정 차수'],
    ...monthDates(month).map((date) => {
      const s = shift(roster, date, p)
      return [
        date,
        duties[s.type],
        s.rest ? s.start : '',
        s.rest ? s.endDate : '',
        s.rest ? s.end : '',
        station(date, p),
        s.rest?.startAt ?? '',
        s.rest?.endAt ?? '',
        s.rest ? s.revision : '',
      ]
    }),
  ]
}
