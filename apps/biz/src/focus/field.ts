import {
  referenceDay,
  members,
  member,
  type Worker,
  record,
  myId,
  duty,
  monthDates,
  groups,
  pauseLabel,
} from '../roster.ts'
import { time } from '../model.ts'
export const date = referenceDay
export const next = '2026-12-22'
export const team = members('A')
export const coreId = 'swimpyo.shift.ops.v3'
export const mainTask = '04:00–06:00 표식 재확인'
export const defaultLead = myId
export const shipDays = [
  {
    ship: '가상해운08호',
    berth: '2',
    cargo: '벌크',
    eta: '12/21 13:10',
    ata: '12/21 12:53',
    etb: '12/21 14:00',
    atb: '12/21 13:32',
    etd: '12/21 20:00',
    atd: '12/21 20:37',
    start: '12/21 14:16',
    finish: '12/21 19:41',
  },
  {
    ship: '가상해운07호',
    berth: '1',
    cargo: '컨테이너',
    eta: '12/21 11:30',
    ata: '12/21 11:42',
    etb: '12/21 12:30',
    atb: '12/21 12:28',
    etd: '12/21 20:40',
    atd: '12/21 22:06',
    start: '12/21 13:05',
    finish: '12/21 21:26',
  },
  {
    ship: '가상해운04호',
    berth: '1',
    cargo: '컨테이너',
    eta: '12/21 20:30',
    ata: '12/21 21:42',
    etb: '12/21 21:00',
    atb: '12/21 22:23',
    etd: '12/22 07:30',
    atd: '',
    start: '12/21 23:00',
    finish: '',
  },
  {
    ship: '가상해운03호',
    berth: '2',
    cargo: '벌크',
    eta: '12/21 22:10',
    ata: '12/21 22:01',
    etb: '12/21 23:00',
    atb: '12/21 22:46',
    etd: '12/22 05:00',
    atd: '',
    start: '12/21 23:20',
    finish: '',
  },
  {
    ship: '가상해운05호',
    berth: '2',
    cargo: '벌크',
    eta: '12/22 06:15',
    ata: '',
    etb: '12/22 07:30',
    atb: '',
    etd: '12/22 18:00',
    atd: '',
    start: '',
    finish: '',
  },
  {
    ship: '가상해운06호',
    berth: '1',
    cargo: '컨테이너',
    eta: '12/22 10:00',
    ata: '',
    etb: '12/22 11:30',
    atb: '',
    etd: '12/23 01:30',
    atd: '',
    start: '',
    finish: '',
  },
]
type Transfer = { offer: string; unavailable: string[] }
export type Ops = {
  v: number
  request: 'none' | 'pending' | 'approved' | 'declined' | 'withdrawn'
  lead: string
  nextLead: string
  ack: boolean
  nextAck: boolean
  today: Transfer
  tomorrow: Transfer
  laterId: string
  support: boolean
  history: 'unconfirmed' | 'missed' | 'done'
}
const emptyTransfer = (): Transfer => ({ offer: '', unavailable: [] })
export function initial(): Ops {
  return {
    v: 0,
    request: 'none',
    lead: myId,
    nextLead: myId,
    ack: false,
    nextAck: false,
    today: emptyTransfer(),
    tomorrow: emptyTransfer(),
    laterId: '',
    support: false,
    history: 'unconfirmed',
  }
}
// 2026년 광양항 시나리오의 자정 이후 구간도 출근일 기준 분으로 통일한다.
export function minutesFromStart(stamp: string) {
  const [day, clock] = stamp.split(' ')
  const epoch = Date.parse('2026-' + day?.replace('/', '-') + 'T' + clock + ':00+09:00')
  return (epoch - Date.parse(date + 'T20:00:00+09:00')) / 60000
}
export const mark = (n: number) => time(n + 1200)
export function arrivalNote(ship: (typeof shipDays)[number]) {
  if (!ship.ata) return '입항 전'
  const delta = minutesFromStart(ship.ata) - minutesFromStart(ship.eta)
  return delta === 0
    ? '예정대로 입항'
    : '입항 ' + Math.abs(delta) + '분 ' + (delta > 0 ? '지연' : '일찍 도착')
}
export const current = minutesFromStart('12/22 01:40')
const priorEnd = minutesFromStart(shipDays[1].finish)
const countStart = minutesFromStart(shipDays[2].start)
export const timeLog = [
  { name: '인수인계', start: 0, end: 30 },
  { name: '앞선 화물 검수', start: 30, end: priorEnd },
  { name: '호출 대기', start: priorEnd, end: countStart },
  { name: '번호 대조', start: countStart, end: current },
].map((entry) => ({ ...entry, minutes: entry.end - entry.start }))
// 단위는 분. 실작업 합계, 호출 대기, 실작업 중 고강도 구간 순서다.
// 나머지 시간은 인계·이동·휴게 등이다. 타 선석의 재계수 계획과 별개다.

export const actual = [
  [timeLog[1].minutes + timeLog[3].minutes, timeLog[2].minutes, timeLog[3].minutes],
  [226, 54, 144],
  [195, 90, 128],
  [206, 74, 137],
  [186, 86, 115],
  [254, 46, 150],
  [232, 55, 62],
  [220, 51, 40],
  [186, 82, 35],
  [263, 37, 52],
  [191, 90, 44],
  [240, 52, 68],
  [121, 64, 60],
  [117, 57, 90],
  [138, 82, 45],
  [124, 61, 75],
  [151, 54, 80],
] as const
const planned = [
  minutesFromStart('12/22 02:00') - countStart,
  234,
  216,
  211,
  198,
  249,
  120,
  95,
  84,
  114,
  74,
  137,
  60,
  90,
  45,
  75,
  80,
]
export const load = (p: Worker, lead: string) => planned[p.position] + (p.id === lead ? 120 : 0)
export const role = (p: Worker) => (p.position < 6 ? '1선석' : p.position < 12 ? '2선석' : '교대 지원')
export const hm = (m: number) =>
  m === 0
    ? '0분'
    : (m >= 60 ? Math.floor(m / 60) + '시간' : '') +
      (m % 60 ? (m >= 60 ? ' ' : '') + (m % 60) + '분' : '')
export const ordered = (s: Ops) => team.slice().sort((a, b) => load(b, s.lead) - load(a, s.lead))
export function candidates(day: string) {
  if (day !== date && day !== next) return []
  return team
    .slice(12)
    .map((p, i) => {
      const reason =
        day === date
          ? ['', '', '2선석 교대 중', '표식 확인 자격 미등록', '다른 검수 배정'][i]
          : ['다른 검수 배정', '', '', '표식 확인 자격 미등록', '예정된 인수인계'][i]
      return { p, reason, minutes: day === date ? planned[p.position] : [120, 90, 60, 90, 75][i] }
    })
    .sort((a, b) => Number(!!a.reason) - Number(!!b.reason) || a.minutes - b.minutes)
}
export const transfer = (s: Ops, day = date) => (day === next ? s.tomorrow : s.today)
export const acknowledged = (s: Ops, day = date) => (day === next ? s.nextAck : s.ack)
export const civilDay = (day: string) => (day === next ? '12월 23일' : '12월 22일')
export const responders = team.filter((p) =>
  [date, next].some((d) => candidates(d).some((c) => c.p.id === p.id && !c.reason)),
)
export const candidateName = (id: string) => responders.find((p) => p.id === id)?.name ?? ''
export const choices = (s: Ops, day = date) =>
  candidates(day).map((x) => ({
    ...x,
    reason: transfer(s, day).unavailable.includes(x.p.id) ? '인수 불가 회신' : x.reason,
  }))
export const workMins = (p: Worker, day: string, lead: string) => {
  if (day === date) return load(p, lead)
  const base = p.id === myId ? 180 : candidates(next).find((c) => c.p.id === p.id)?.minutes
  if (base === undefined) throw Error('다음 날 교대 지원자 정보가 없습니다')
  return base + (p.id === lead ? 120 : 0)
}
export const peak = (lead: string) => Math.max(...team.map((p) => load(p, lead)))
export function changeStats(s: Ops) {
  const p = owner(s)
  const total = (lead: string) => load(team[0], lead) + load(p, lead)
  return {
    totalBefore: total(myId),
    totalAfter: total(s.lead),
    maxBefore: peak(myId),
    maxAfter: peak(s.lead),
  }
}
export const reliefChoices = team.filter((p) => p.position < 12 && record({}, date, p).slot === 6)
export type Event =
  | 'ask'
  | 'withdraw'
  | 'decline'
  | 'ack'
  | 'next-ack'
  | 'support'
  | 'no-break'
  | 'taken'
  | { kind: 'cover'; id: string }
  | { kind: 'propose' | 'accept' | 'refuse' | 'cancel'; day: string; id: string }

export function update(s: Ops, event: Event): Ops {
  const patch = (fields: Partial<Ops>) => ({ ...s, ...fields, v: s.v + 1 })
  if (event === 'ask' && s.lead === myId && !s.today.offer && s.request !== 'pending')
    return patch({ request: 'pending' })
  if (s.request === 'pending') {
    if (event === 'withdraw') return patch({ request: 'withdrawn', today: { ...s.today, offer: '' } })
    if (event === 'decline' && !s.today.offer) return patch({ request: 'declined' })
  }
  if (event === 'ack' && !s.ack && s.lead !== myId) return patch({ ack: true })
  if (event === 'next-ack' && !s.nextAck && s.nextLead !== myId) return patch({ nextAck: true })
  if (event === 'support' && !s.laterId && !s.support) return patch({ support: true })
  if (event === 'no-break' && s.history === 'unconfirmed') return patch({ history: 'missed' })
  if (event === 'taken' && s.history === 'unconfirmed') return patch({ history: 'done' })
  if (typeof event !== 'object' || !event) return s
  if (event.kind === 'cover') {
    if (s.laterId || !reliefChoices.some((p) => p.id === event.id)) return s
    return patch({ laterId: event.id, support: false })
  }
  const { kind, id, day } = event
  if (
    ![date, next].includes(day) ||
    assigned(s, day) ||
    !choices(s, day).some((x) => x.p.id === id && !x.reason)
  )
    return s
  const key = day === next ? 'tomorrow' : 'today'
  const t = s[key]
  if (kind === 'propose' && !t.offer) return patch({ [key]: { ...t, offer: id } })
  if (t.offer !== id) return s
  if (kind === 'refuse' || kind === 'cancel')
    return patch({
      [key]: { offer: '', unavailable: kind === 'refuse' ? [...t.unavailable, id] : t.unavailable },
    })
  if (kind !== 'accept') return s
  const accepted = { ...t, offer: '' }
  if (day === date)
    return patch({
      today: accepted,
      lead: id,
      request: s.request === 'pending' ? 'approved' : 'none',
      ack: false,
    })
  return patch({ tomorrow: accepted, nextLead: id, nextAck: false })
}
// 불러올 때도 배정과 회신의 조합을 검사하고 개인 기록이나 알 수 없는 필드는 버린다.
export function read(raw: string | null): Ops {
  try {
    const a = JSON.parse(raw || 'null')
    if (
      !a ||
      !Number.isSafeInteger(a.v) ||
      a.v < 0 ||
      !['none', 'pending', 'approved', 'declined', 'withdrawn'].includes(a.request) ||
      !['unconfirmed', 'missed', 'done'].includes(a.history) ||
      typeof a.support !== 'boolean' ||
      (a.laterId !== '' && (!reliefChoices.some((p) => p.id === a.laterId) || a.support))
    )
      return initial()
    function checked(day: string, t: Transfer, lead: string, ack: boolean): Transfer {
      const valid = (id: string) => candidates(day).some((x) => !x.reason && x.p.id === id)
      if (
        typeof ack !== 'boolean' ||
        (lead === myId && ack) ||
        (lead !== myId && !valid(lead)) ||
        (t.offer !== '' && (!valid(t.offer) || lead !== myId)) ||
        !Array.isArray(t.unavailable) ||
        !t.unavailable.every(valid) ||
        new Set(t.unavailable).size !== t.unavailable.length ||
        t.unavailable.includes(lead) ||
        t.unavailable.includes(t.offer)
      )
        throw Error('유효하지 않은 인수 상태')
      return { offer: t.offer, unavailable: [...t.unavailable] }
    }
    if (a.lead === myId ? a.request === 'approved' : !['approved', 'none'].includes(a.request))
      return initial()
    return {
      v: a.v,
      lead: a.lead,
      nextLead: a.nextLead,
      request: a.request,
      ack: a.ack,
      nextAck: a.nextAck,
      today: checked(date, a.today, a.lead, a.ack),
      tomorrow: checked(next, a.tomorrow, a.nextLead, a.nextAck),
      laterId: a.laterId,
      support: a.support,
      history: a.history,
    }
  } catch {
    return initial()
  }
}
export const owner = (s: Ops, d = date) => member(d === next ? s.nextLead : s.lead)
export const assigned = (s: Ops, d = date) => owner(s, d).id !== myId
// 원래 계획과 추가 작업을 분리한다. 대상과 지원자의 휴게·재계수·이동까지 같은 시간축에서 비교한다.
export const recount = {
  vessel: shipDays[3],
  from: 360,
  minutes: 20,
  walk: 10,
  staff: [team[15], team[16]],
}
export function coverageAt(minute: number, laterId: string, extra = recount) {
  const available = extra.from + extra.minutes + extra.walk
  const working = (p: Worker) => {
    const start = p.id === laterId ? available : record({}, date, p).slot * 60
    return minute < start || minute >= start + 60
  }
  const pool = team.filter((p) => p.position >= 12 && working(p))
  const busy = pool.filter(
    (p) => extra.staff.some((q) => q.id === p.id) && minute >= extra.from && minute < available,
  ).length
  const scheduled = team.filter((p) => p.position < 12 && !working(p)).length
  const free = pool.length - busy
  return {
    scheduled,
    pool: pool.length,
    busy,
    free,
    short: Math.max(0, scheduled - free),
    reserve: free - scheduled,
  }
}
export const delayStart = recount.from + recount.minutes + recount.walk
export const shiftedRest = mark(delayStart) + '–' + mark(delayStart + 60)
export const coverSummary = (s: Ops) =>
  s.laterId
    ? member(s.laterId).name +
      ' · ' +
      shiftedRest +
      ' 휴게 예정 · ' +
      recount.staff[0].name +
      ' 인계 예정'
    : s.support
      ? '추가 지원 요청 중 · 02시 교대 1명 미확보'
      : '02시 교대 1명 부족 · 2선석 재계수 예정'
export function relief(s: Ops) {
  return {
    ...coverageAt(recount.from, s.laterId),
    time: s.laterId === myId ? shiftedRest : '02:00–03:00',
  }
}
export function pauseTime(p: Worker, day: string, s: Ops) {
  if (p.id === s.laterId && day === date) return '익일 ' + shiftedRest
  return pauseLabel(duty(day, p.group), record({}, day, p).slot)
}
export function rosterRows(s: Ops, month: string) {
  return [
    [
      '근무일',
      '주간',
      '야간',
      '휴무',
      '04~06 재확인 담당(익일)',
      '김민수 휴게 계획',
      '야간 교대 변경',
      '인수 상태',
    ],
    ...monthDates(month).map((d) => [
      d,
      ...(['D', 'N', 'OFF'] as const).map((t) => groups.find((g) => duty(d, g) === t) + '조'),
      [date, next].includes(d) ? owner(s, d).name : '',
      pauseTime(member(myId), d, s),
      d === date ? coverSummary(s) : '',
      [date, next].includes(d)
        ? transfer(s, d).offer
          ? candidateName(transfer(s, d).offer) + ' 회신 대기'
          : assigned(s, d)
            ? acknowledged(s, d)
              ? '인수 수락 · 변경 확인 완료'
              : '인수 수락 · 변경 확인 대기'
            : '기존 배정'
        : '',
    ]),
  ]
}
