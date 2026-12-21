// 모든 분 단위 시각은 근무 시작일 00:00 KST 기준이다. 익일은 1440을 넘긴다.
import {
  burden,
  cargo,
  duration,
  iso,
  num,
  pad,
  person,
  people,
  raw,
  time,
  vesselNumber,
  siteWeather,
  type Entry,
} from './model.ts'
export const anchorDate = '2026-04-02'
export const anchorId = anchorDate + '_GM001'
export const windLog = raw[4].find((e) => e.id === anchorId)!
export const compact = (v: number) => (v < 60 ? v + '분' : duration(v))
export const clock = (n: number) => (n >= 1440 ? '익일 ' : '') + time(n)
export const offsetDate = (d: string, offset: number) =>
  new Date(Date.parse(d) + offset * 86400000).toISOString().slice(0, 10)
export const stamp = (date: string, n: number) =>
  offsetDate(date, Math.floor(n / 1440)) + 'T' + time(n - Math.floor(n / 1440) * 1440) + ':00+09:00'
const grade1 = windLog.expected,
  grade2 = 3,
  second = 1620,
  onDuty = 1140
// 현장 조건과 확인된 작업 변화를 분리한다. 아래 관측값은 시연용 설정이다.
export const wind = { name: '강풍', speed: 12, rain: 0, temp: 15, visibility: 8 }
export const weather = {
  clear: { name: '맑음', speed: 3, rain: 0, temp: 16, visibility: 12 },
  wind,
  rain: { name: '비', speed: 5, rain: 8, temp: 14, visibility: 3 },
  fog: { name: '안개', speed: 2, rain: 0, temp: 13, visibility: 0.4 },
  heat: { name: '고온', speed: 2, rain: 0, temp: 32, visibility: 10 },
}
export type Weather = keyof typeof weather
export type Scenario = {
  sky: Weather
  recheck: boolean
  first: number
  slip: number
  shortage: boolean
  split?: boolean
}
export const cases: Record<string, Scenario> = {
  '정상 입항': { sky: 'clear', recheck: false, first: 300, slip: 0, shortage: false },
  '강풍·재확인': { sky: 'wind', recheck: true, first: 300, slip: 0, shortage: false },
  '비·추가 대조': { sky: 'rain', recheck: false, first: 330, slip: 0, shortage: false },
  '안개·입항 지연': { sky: 'fog', recheck: false, first: 300, slip: 90, shortage: false },
  '고온·분할 작업': { sky: 'heat', recheck: false, first: 300, slip: 0, shortage: false, split: true },
  '입항 90분 지연': { sky: 'wind', recheck: true, first: 300, slip: 90, shortage: false },
  '휴게 공백': { sky: 'rain', recheck: true, first: 330, slip: 90, shortage: true },
}
export type Dispatch = {
  version: number
  conditions: Scenario
  seen: boolean
  requested: boolean
  cover?: string
  replies?: Partial<Record<string, import('./relay.ts').Reply>>
  field?: import('./relay.ts').FieldRecord
}
export const initialDispatch = (): Dispatch => ({
  version: 1,
  conditions: { ...cases['정상 입항'] },
  seen: false,
  requested: false,
})
// 배정 차수가 바뀌면 앞선 수신 및 교대 기록을 이월하지 않는다.
export function reviseDispatch(live: Dispatch, conditions: Scenario): Dispatch {
  return { version: live.version + 1, conditions: { ...conditions }, seen: false, requested: false }
}

export const coverCrew = people.filter(
  (p) =>
    p.team === person(windLog.staff).team &&
    !raw[4].some((e) => e.day === windLog.day && e.staff === p.id),
)
export const sameConditions = (a: Scenario, b: Scenario) =>
  a.sky === b.sky &&
  a.recheck === b.recheck &&
  a.slip === b.slip &&
  a.first === b.first &&
  a.shortage === b.shortage &&
  Boolean(a.split) === Boolean(b.split)

export const shipLabel = (no: number) => '가상해운' + pad(no) + '호'
export function callInfo(
  date: string,
  no: number,
  leg: 'first' | 'second',
  kind: string,
  slip: number,
  minutes: number,
) {
  const last = leg === 'second'
  const code = 'AR' + pad(no)
  const planned = last ? second : onDuty
  const eta = planned - 120,
    arrival = eta + slip
  const berth = arrival + 45
  // 현장 준비 45분을 반영해도 예정 시각보다 이르면 작업을 앞당기지 않는다.
  const start = Math.max(planned, berth + 45)
  const finish = start + minutes
  const etaDay = offsetDate(date, Math.floor(eta / 1440))
  const voyage = etaDay.slice(5).replace('-', '') + (last ? 'B' : 'A')
  return {
    id: code + '-' + voyage,
    code,
    voyage,
    ship: shipLabel(no),
    date,
    kind,
    berthName: last ? '2선석' : kind === '컨테이너' ? '1선석' : '3선석',
    eta,
    arrival,
    plannedBerth: eta + 45,
    berth,
    planned,
    start,
    finish,
    plannedEnd: planned + (last ? 180 : 300),
    etd: planned + (last ? 180 : 300) + 60,
    departure: finish + 60,
  }
}
export type Call = ReturnType<typeof callInfo>
export type Part = {
  title: string
  start: number
  end: number
  type: 'work' | 'bulk' | 'wait' | 'pause'
}
export function segments(first: number, secondStart: number, rest: number, extra = 0): Part[] {
  const parts: Part[] = []
  if (extra) {
    const pauseAt = onDuty + 150
    parts.push(
      { title: '첫 검수', start: onDuty, end: pauseAt, type: 'work' },
      { title: '분할 휴식', start: pauseAt, end: pauseAt + extra, type: 'pause' },
      { title: '검수 재개', start: pauseAt + extra, end: onDuty + first + extra, type: 'work' },
    )
  } else parts.push({ title: '첫 검수', start: onDuty, end: onDuty + first, type: 'work' })
  const restAt = second - rest
  parts.push({ title: '현장 대기', start: onDuty + first + extra, end: restAt, type: 'wait' })
  if (rest) parts.push({ title: '휴게', start: restAt, end: second, type: 'pause' })
  if (secondStart > second)
    parts.push({ title: '입항 지연 대기', start: second, end: secondStart, type: 'wait' })
  parts.push({ title: '다음 검수', start: secondStart, end: secondStart + 180, type: 'bulk' })
  return parts.filter((p) => p.end > p.start)
}
export const standByWeight = 0.5
export const plannedWork = burden(windLog, true)
export const plannedLoad = plannedWork + 2 * standByWeight
export function simulate(s: Scenario, cover?: string) {
  // 작업 중 중단 30분은 첫 선박 체류에만 반영하고 실검수와 업무 부담에서 제외한다.
  const extra = s.split ? 30 : 0
  const one = callInfo(anchorDate, 1, 'first', '컨테이너', 0, s.first + extra)
  const two = callInfo(anchorDate, 2, 'second', '벌크', s.slip, 180)
  const grade = grade1 + Number(s.recheck)
  const work = (grade * s.first + grade2 * 180) / 60
  const scheduledRest = s.shortage && !cover ? 0 : 60
  const rest = scheduledRest + extra
  const duty = two.finish - onDuty
  const active = s.first + 180
  const waiting = duty - active - rest
  const standBy = (waiting * standByWeight) / 60
  const load = work + standBy
  const diff = Math.round((load / plannedLoad - 1) * 100)
  return {
    calls: [one, two],
    parts: segments(s.first, two.start, scheduledRest, extra),
    scheduledRest,
    extra,
    sky: weather[s.sky],
    grade,
    work,
    rest,
    duty,
    active,
    waiting,
    standBy,
    load,
    diff,
    late: two.start - second,
    end: two.finish,
  }
}
export type Simulation = ReturnType<typeof simulate>
export const deltaText = (n: number) => (n > 0 ? '+' : '') + num(n)
export const shiftRest = (e: Entry) => (e.rest === '누락' ? 0 : 60 - e.delay)
export const handover = (e: Entry) => vesselNumber(e, true)
export const operationalHeaders = [
  '근무 키',
  '검수원 코드',
  '근무조',
  '근무 시작',
  '근무 종료',
  '첫 항차',
  '두 번째 항차',
  '첫 실작업(분)',
  '다음 실작업(분)',
  '대기(분)',
  '휴게(분)',
  '휴게 상태',
  '휴게 시작',
  '첫 예상 강도',
  '첫 실제 강도',
  '다음 강도',
  '예상(점·시간)',
  '실제(점·시간)',
  '날씨',
  '평균 풍속(m/s)',
  '시간당 강수(mm)',
  '예상 작업 근거',
  '시연 원본 작업일지',
  '06시 이후 추가 대기(분)',
]
export const callHeaders = [
  '항차 키',
  '선박 코드',
  '선박명',
  '화물',
  '선석',
  '예정 입항',
  '실제 입항',
  '예정 접안',
  '실제 접안',
  '검수 예정 시작',
  '검수 시작',
  '검수 종료',
  '예정 출항',
  '실제 출항',
  '검수원 수',
]
// 두 번째 항차가 준비 여유를 넘긴 가상 사례. 검수 소요시간과 휴게는 고정한다.
const longDelays: Record<string, number> = {
  '2026-04-09': 90,
  '2026-04-16': 45,
  '2026-04-21': 60,
  '2026-04-25': 75,
  '2026-04-28': 45,
  '2026-05-05': 45,
  '2026-05-08': 60,
  '2026-05-13': 90,
  '2026-05-21': 45,
}
export function shiftEnd(e: Entry) {
  return 1800 + Math.max(0, (longDelays[iso(e.month, e.day)] ?? 0) - 30)
}
export function buildHistory(rows: Entry[]) {
  const calls = new Map<string, Call & { count: number }>()
  const shifts = rows.map((e) => {
    const date = iso(e.month, e.day)
    const fixed = e.day === 2 || e.day === 4
    const sky = weather[siteWeather(e.month, e.day)]
    function attach(n: number, leg: 'first' | 'second', kind: string, minutes: number) {
      const drift = fixed ? 0 : [-15, 0, 15, 30][(n + e.day + e.month) % 4]
      const lateness = leg === 'second' ? (longDelays[date] ?? drift) : drift
      const c = callInfo(date, n, leg, kind, lateness, minutes)
      const prior = calls.get(c.id)
      calls.set(c.id, {
        ...(!prior || prior.finish < c.finish ? c : prior),
        count: (prior?.count || 0) + 1,
      })
      return c.id
    }
    const first = attach(vesselNumber(e), 'first', cargo(e), e.first)
    const last = attach(handover(e), 'second', '벌크', e.last)
    const rest = shiftRest(e),
      end = shiftEnd(e),
      wait = end - onDuty - e.first - e.last - rest
    return { date, e, sky, first, last, rest, wait, end }
  })
  return {
    shifts,
    calls: [...calls.values()].sort((a, b) => a.date.localeCompare(b.date) || a.eta - b.eta),
  }
}
export type History = ReturnType<typeof buildHistory>
export function shiftTable(h: History) {
  return [
    operationalHeaders,
    ...h.shifts.map(({ date, e, sky, first, last, rest, wait, end }) => [
      e.id,
      e.staff,
      person(e.staff).team,
      stamp(date, onDuty),
      stamp(date, end),
      first,
      last,
      e.first,
      e.last,
      wait,
      rest,
      e.rest,
      rest ? stamp(date, second - rest) : '',
      e.expected,
      e.actual,
      3,
      burden(e, true),
      burden(e),
      sky.name,
      sky.speed,
      sky.rain,
      e.expected === 4 ? '컨테이너 번호·봉인 대조' : '벌크 수량·외관 대조',
      raw[e.month].find((r) => r.id === e.id)?.memo ?? '',
      end - 1800,
    ]),
  ]
}
export function callTable(h: History) {
  return [
    callHeaders,
    ...h.calls.map((c) => [
      c.id,
      c.code,
      c.ship,
      c.kind,
      c.berthName,
      ...[
        c.eta,
        c.arrival,
        c.plannedBerth,
        c.berth,
        c.planned,
        c.start,
        c.finish,
        c.etd,
        c.departure,
      ].map((t) => stamp(c.date, t)),
      c.count,
    ]),
  ]
}
