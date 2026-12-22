import { groups, groupOn } from './rotation.ts'
// 운영 이력과 공개 가능한 집계만 합성한다. 개인별 피로 응답은 만들지 않는다.
export type Month = 4 | 5
export type Level = '높음' | '보통'
export const teams: string[] = [...groups]
export const levels: Level[] = ['높음', '보통']
export const pad = (n: number) => String(n).padStart(2, '0')
export const iso = (m: number, d: number) => `2026-${pad(m)}-${pad(d)}`
export const monthDays = (m: number) => new Date(2026, m, 0).getDate()
export const num = (n: number) => Number(n.toFixed(1)).toLocaleString('ko-KR')
export const pct = (n: number, base: number) => (base ? Math.round((n / base) * 1000) / 10 : 0)
export const duration = (v: number) =>
  Math.floor(v / 60) + '시간' + (v % 60 ? ' ' + (v % 60) + '분' : '')
export const time = (v: number) => {
  // 전날 잠든 기록은 자정 기준 음수다. 날짜 이동은 stamp에서 별도로 처리한다.
  const minutes = ((v % 1440) + 1440) % 1440
  return pad(Math.floor(minutes / 60)) + ':' + pad(minutes % 60)
}
export const people = (
  '김민수 이도현 박서윤 한태경 장윤호 유은수 서민재 김하늘 윤서진 최준혁 ' +
  '문건우 오지호 손현우 강민지 허재윤 박성호 차수빈 황예린 정다온 노준영 ' +
  '이시우 송도연 김지혁 전우진 이예은 조한결 신태호 유승현 한서준 고지우 ' +
  '김소연 강도윤 장혜진 양윤재 홍성진 윤시온 배주원 문정우 김예진 권지호 ' +
  '이현수 민채원 심은우 조유진 정시원 김세훈 송민준 최은재 이수현 박진우'
)
  .split(' ')
  .map((name, i) => ({
    name,
    id: 'GM' + String(i + 1).padStart(3, '0'),
    team: groups[Math.floor(i / 17)],
  }))
export type Person = (typeof people)[number]
export const person = (id: string) => people.find((p) => p.id === id)!
export type Entry = {
  id: string
  month: Month
  day: number
  staff: string
  level: Level
  expected: number
  actual: number
  first: number
  last: number
  rest: '정상' | '지연' | '누락'
  delay: number
  memo: string
}
export type Edit = Pick<Entry, 'actual' | 'first' | 'memo'>
export const burden = (e: Entry, planned = false) =>
  ((planned ? 300 : e.first) * (planned ? e.expected : e.actual) + 3 * e.last) / 60
// 하루 세 항차. 첫 작업 두 척은 선석이 다르며 두 번째 작업은 같은 배에서 만난다.
export function vesselNumber(e: Entry, second = false) {
  const n = (e.day + e.month) % 4
  if (e.day === 2 || e.day === 4) return second ? 2 : e.level === '높음' ? 1 : 3
  if (second) return e.day % 2 ? 9 : 10
  if (e.level === '높음') return [1, 4, 5, 6][n]
  return e.day === 1 ? 2 : [2, 3, 7, 8][n]
}
export const shipName = (e: Entry) => '가상해운' + pad(vesselNumber(e)) + '호'
export const cargo = (e: Entry) => (e.level === '높음' ? '컨테이너' : '벌크')
export const groupAt = (day: number, month = 5) => groupOn(iso(month, day), 'N')
export const isLate = (e: Entry) => e.rest === '지연'
export const missed = (e: Entry) => e.rest === '누락'

// 실제 강도를 바꿔도 관측 날씨가 달라지지 않도록 날짜에서 먼저 정한다.
export function siteWeather(month: Month, day: number) {
  if ((month === 4 ? [9, 16, 25] : [5, 13]).includes(day)) return 'fog'
  if (month === 5 && [19, 22, 30].includes(day)) return 'heat'
  if (day === 2 || day === 4 || (day * 7 + month) % 9 === 0) return 'wind'
  return (day + month) % 3 === 0 ? 'rain' : 'clear'
}
// 월간 편성 및 정정 수업 전용 고정 표본. 아래 휴게 이행 건수는 교육 예시로만 유지한다.
// 변동 시뮬레이션과 61일 자료는 flow/night.ts의 업무 구간으로 독립 계산한다.
function seed(month: Month) {
  const rows: Entry[] = []
  const turns = new Map<string, number>()
  // 매일 6명씩 순환한다. 한 사람이 두 선박을 검수해도 근무는 한 건이다.
  for (let d = 1; d <= monthDays(month); d++) {
    const group = groupAt(d, month)
    const team = people.filter((p) => p.team === group)
    // 4월 2일 첫 검수원은 기존 시연의 김민수로 유지한다.
    const start = turns.get(group) ?? (group === 'A' && groupAt(1, month) === 'A' ? team.length - 6 : 0)
    turns.set(group, (start + 6) % team.length)
    for (let k = 0; k < 6; k++) {
      const staff = team[(start + k) % team.length].id
      // 이번 시연의 작업 지시서에서만 개별 번호·봉인 확인을 4점으로 놓는다.
      const itemCheck = k < (d > 30 ? 0 : d % 3 ? 3 : 2)
      const expected = itemCheck ? 4 : 3
      const high = expected >= 4
      const anchor = d === 2 && k === 0
      // 기존 날짜별 물량·재확인 사례는 조 배치와 독립적으로 유지한다.
      const variance = (d * 7 + k * 3 + month) % 10
      const scenario = (d + 3) % 5
      const delta =
        variance < [8, 4, 6, 1, 3][scenario] ? 1 : variance >= 10 - [0, 2, 1, 5, 1][scenario] ? -1 : 0
      const verified = d === 4 && k === 1 ? 0 : anchor ? 1 : delta
      // 가상 작업일지의 예외는 한 구간에 한 번만 반영한다. 횟수에 비례해 더하지 않는다.
      const checks = verified === 1 ? 2 + ((month + d * 3 + k) % 5) : 0
      const reduced = verified === -1
      const actual = expected + Number(checks > 0) - Number(reduced)
      const first = anchor || scenario === 0 ? 300 : 300 - ((d + k * 3) % 4) * 15
      const note =
        actual === 5
          ? {
              wind: '강풍으로 화물 표식 재확인',
              fog: '저시정 중 화물 번호 추가 대조',
              heat: '분할 검수 인계 시 번호 재대조',
              rain: '비에 젖은 표식 재확인',
              clear: '화물 번호 추가 대조',
            }[siteWeather(month, d)]
          : actual > expected
            ? ['목록과 수량 재대조', '화물 표기 재확인', '인수 전 수량 재집계'][(d + k) % 3]
            : actual < expected
              ? '물량 감소로 일부 구간만 검수'
              : '일지 확인'
      const memo = checks ? note + ' ' + checks + '회' : note
      rows.push({
        id: iso(month, d) + '_' + staff,
        month,
        day: d,
        staff,
        level: high ? '높음' : '보통',
        expected,
        actual,
        first,
        last: 180,
        rest: '정상',
        delay: 0,
        memo,
      })
    }
  }
  for (const level of levels) {
    const selection = rows.filter((e) => e.level === level)
    const count = month === 4 ? (level === '높음' ? 16 : 10) : level === '높음' ? 8 : 9
    const late = level === '높음' ? (month === 4 ? 12 : 9) : 8
    selection.forEach((e, i) => {
      const order = (i * 37 + 13) % selection.length
      if (order < count) e.rest = '누락'
      else if (order < count + late) {
        e.rest = '지연'
        e.delay = 15 * ((order % 3) + 1)
      }
    })
  }
  return rows
}
export const raw: Record<Month, Entry[]> = { 4: seed(4), 5: seed(5) }
export const records = (month: Month, edits: Record<string, Edit>) =>
  raw[month].map((e) => ({ ...e, ...edits[e.id] }))

// 전후 응답이 모두 있는 근무 건수와 그중 2점 이상 상승한 건수.
// 공개 인원은 중복 제거된 월별 참여자 수다. 인원과 응답 건수를 구별한다.
export type Totals = { unique: number; pairs: number; up: number }
const aggregates: Record<Month, Totals[]> = {
  4: [
    { unique: 38, pairs: 60, up: 24 },
    { unique: 42, pairs: 80, up: 16 },
  ],
  5: [
    { unique: 40, pairs: 66, up: 20 },
    { unique: 43, pairs: 86, up: 17 },
  ],
}
export function release(groups: Totals[], workCounts: number[], min = 10) {
  // 한 쪽이 작으면 합계나 다른 쪽 수치로 역산하지 못하도록 묶어서 보류한다.
  if (
    groups.length !== workCounts.length ||
    groups.some(
      ({ unique, pairs, up }, i) =>
        ![unique, pairs, up].every(Number.isInteger) ||
        unique < min ||
        unique > pairs ||
        pairs > workCounts[i] ||
        up < 0 ||
        up > pairs,
    )
  )
    return null
  return groups.map(({ pairs, up }) => ({ pairs, up, rate: pct(up, pairs) }))
}
export function report(month: Month, logs: Entry[], team = '') {
  const sample = team ? logs.filter((e) => person(e.staff).team === team) : logs
  const sections = levels.map((level) => sample.filter((e) => e.level === level))
  // 조 단위의 동의 인원과 비공개 보완 집계는 이 시연본에 제공되지 않는다.
  const safe = team
    ? null
    : release(
        aggregates[month],
        sections.map((s) => s.length),
      )
  const groups = sections.map((list, i) => ({
    level: levels[i],
    size: list.length,
    lost: list.filter(missed).length,
    late: list.filter(isLate).length,
    rate: pct(list.filter(missed).length, list.length),
    survey: safe?.[i] ?? null,
  }))
  const pairs = safe?.reduce((n, g) => n + g.pairs, 0) ?? 0
  const up = safe?.reduce((n, g) => n + g.up, 0) ?? 0
  return {
    groups,
    size: sample.length,
    workers: new Set(sample.map((e) => e.staff)).size,
    lost: sample.filter(missed).length,
    late: sample.filter(isLate).length,
    survey: safe ? { pairs, up, rate: pct(up, pairs) } : null,
  }
}
export type Report = ReturnType<typeof report>
export function staffSummary(logs: Entry[], staff: string) {
  const rows = logs.filter((e) => e.staff === staff)
  const actual = rows.reduce((n, e) => n + burden(e), 0)
  const expected = rows.reduce((n, e) => n + burden(e, true), 0)
  return {
    rows,
    actual,
    expected,
    high: rows.filter((r) => r.actual >= 4).length,
    minutes: rows.reduce((n, e) => n + e.first + e.last, 0),
    lost: rows.filter(missed).length,
    late: rows.filter(isLate).length,
  }
}

export type Sailing = {
  code: string
  voyage: string
  vessel: string
  cargo: string
  berth: string
  date: string
  start: string
  end: string
  grade: number
  team: string
  need: number
  crew: string[]
  confirmed: boolean
}
export const keyOf = (s: Sailing) => s.code.toUpperCase() + '-' + s.voyage.toUpperCase()
export const minute = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3))
export const dayNum = (s: string) => Number(s.slice(-2))
export function interval(s: Sailing) {
  const start = Date.parse(s.date) / 60000 + minute(s.start)
  const duration = (minute(s.end) - minute(s.start) + 1440) % 1440
  return [start, start + duration]
}
export const overlap = (a: Sailing, b: Sailing) => {
  const [x, y] = interval(a),
    [u, v] = interval(b)
  return x < v && u < y
}
// 각 검수의 시작 지점에서 동시 수요를 구한다. 앞 작업의 종료와 다음 시작이 같으면 겹치지 않는다.
export function staffingGap(s: Sailing, data: Store) {
  const assigned = Object.values(data.actions)
    .flat()
    .filter((a) => person(a.cover).team === s.team)
  const spans = [
    ...Object.values(data.plans)
      .flat()
      .filter((t) => t.team === s.team),
    ...assigned.map((a) => relief(a.date)),
  ]
    .filter((t) => overlap(s, t))
    .map((t) => ({ span: interval(t), need: t.need }))
  const [start] = interval(s)
  const capacity = people.filter((p) => p.team === s.team).length
  const starts = [...new Set(spans.map((t) => Math.max(t.span[0], start)))].sort((a, b) => a - b)
  const demands = starts.map((at) => ({
    at,
    required: spans.reduce((n, t) => n + (t.span[0] <= at && at < t.span[1] ? t.need : 0), 0),
  }))
  const peak = demands.sort((a, b) => b.required - a.required)[0]
  if (!peak || peak.required <= capacity) return null
  return {
    at: (peak.at >= Date.parse(s.date) / 60000 + 1440 ? '익일 ' : '') + time(peak.at),
    required: peak.required,
    capacity,
  }
}
export const suggested = (cargo: string) =>
  (({ 컨테이너: 6, 벌크: 4, 철재: 5 }) as Record<string, number>)[cargo] ?? 0
export function schedule(month: number): Sailing[] {
  const list: Sailing[] = []
  for (let d = 1; d <= monthDays(month); d++) {
    const team = groupAt(d, month),
      first = d % 3 !== 0
    const type = first ? '컨테이너' : '벌크'
    const confirmed = d <= 5
    const need = suggested(type)
    const crew = people
      .filter((p) => p.team === team)
      .slice(0, need)
      .map((p) => p.id)
    list.push({
      code: first ? 'AR01' : 'AR02',
      voyage: pad(month) + pad(d),
      vessel: first ? '가상해운01호' : '가상해운02호',
      date: iso(month, d),
      cargo: type,
      berth: first ? '1선석' : '3선석',
      start: '19:00',
      end: '06:00',
      team,
      grade: first ? 4 : 3,
      crew: confirmed ? crew : [],
      confirmed,
      need,
    })
  }
  return list
}
export type Action = {
  key: string
  cover: string
  date: string
  owner: string
  due: string
  note: string
  done: boolean
}
export type Decision = { status: '승인' | '반려'; reason: string; at?: string; before?: Edit }
export type ReviewNote = { reason: string; at: string }
export type Ticket = {
  requestId: string
  log: Entry
  field: string
  proposal: Pick<Edit, 'first' | 'actual'>
  memo: string
}
export type Walkthrough = {
  job: Sailing
  ticket?: Ticket
  priorEdit?: Edit
  priorPlan?: { job: Sailing; action?: Action }
}
export type Store = {
  threeCrews?: boolean
  monthlyOps?: Record<string, import('./monthOps.ts').Book>
  released?: Record<string, Record<string, number>>
  appliedComparisons?: Partial<Record<number, import('./planComparison.ts').AppliedComparison>>
  roster?: import('./roster.ts').Roster
  exchanges?: import('./exchange.ts').Exchange[]
  edits: Record<string, Edit>
  holds?: Record<string, ReviewNote>
  decisions: Record<string, Decision>
  plans: Record<number, Sailing[]>
  actions: Record<number, Action[]>
  demo?: Walkthrough
}
export const empty = (): Store => ({
  threeCrews: true,
  edits: {},
  decisions: {},
  plans: { 5: schedule(5), 6: schedule(6) },
  actions: { 5: [], 6: [] },
})
// 기존 시연 일정 중 변경하지 않은 기본 배정만 새 편성으로 교체한다.
export function upgradeCrews(data: Store): Store {
  if (data.threeCrews) return data
  const plans = { ...data.plans }
  for (const month of [5, 6]) {
    const defaults = schedule(month)
    plans[month] = plans[month].map((job) => {
      const day = Number(job.date.slice(-2))
      const sample = defaults[day - 1]
      const old = (day + 3) % 5
      const legacy = sample && {
        ...sample,
        team: 'ABCDE'[old],
        crew: sample.crew.map((_, i) => people[old * 10 + i].id),
      }
      const linked =
        data.exchanges?.some((x) => x.key === keyOf(job)) ||
        data.actions[month]?.some((a) => a.key === keyOf(job)) ||
        data.appliedComparisons?.[month]
      if (!linked && legacy && JSON.stringify(legacy) === JSON.stringify(job)) return sample
      if (teams.includes(job.team)) return job
      const assigned = people.filter((p) => job.crew.includes(p.id))
      return { ...job, team: assigned[0]?.team ?? groupOn(job.date, 'N') }
    })
  }
  return { ...data, plans, threeCrews: true }
}
export function candidates(
  sailing: Sailing,
  logs: Entry[],
  plans: Sailing[],
  actions: Action[],
  planMonth = sailing.date.slice(0, 7),
) {
  // 시간 충돌은 전월과 익월까지 확인하고, 횟수는 원래 편성 월에만 합산한다.
  const others = plans.filter((s) => s.date !== sailing.date || keyOf(s) !== keyOf(sailing))
  const monthly = others.filter((s) => s.confirmed && s.date.startsWith(planMonth))
  return people
    .filter((p) => p.team === sailing.team)
    .map((p) => {
      const busy = others.some((s) => s.crew.includes(p.id) && overlap(s, sailing))
      const cover = actions.some((a) => a.cover === p.id && overlap(sailing, relief(a.date)))
      const assigned = monthly.filter((s) => s.crew.includes(p.id))
      const shifts =
        assigned.length + actions.filter((a) => a.cover === p.id && a.date.startsWith(planMonth)).length
      const heavy = assigned.filter((s) => s.grade >= 4).length
      return {
        ...p,
        ...staffSummary(logs, p.id),
        shifts,
        heavy,
        blocked: busy ? '다른 선박 배정' : cover ? '휴게 지원 배정' : '',
      }
    })
    .sort(
      (a, b) =>
        a.shifts - b.shifts || a.heavy - b.heavy || a.actual - b.actual || a.id.localeCompare(b.id),
    )
}
export function relief(date: string): Sailing {
  const tomorrow = new Date(date + 'T00:00:00Z')
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1)
  return {
    date: tomorrow.toISOString().slice(0, 10),
    start: '02:00',
    end: '03:00',
    crew: [],
    code: '지원',
    voyage: date,
    vessel: '휴게 지원',
    cargo: '',
    berth: '',
    grade: 0,
    team: '',
    need: 1,
    confirmed: true,
  }
}
export function coverOptions(s: Sailing, logs: Entry[], plans: Sailing[], actions: Action[]) {
  const support = { ...relief(s.date), team: s.team }
  return candidates(
    support,
    logs,
    plans,
    actions.filter((a) => a.date !== s.date || a.key !== keyOf(s)),
    s.date.slice(0, 7),
  ).filter((x) => !x.blocked && !s.crew.includes(x.id))
}
export function requests(month: Month, data?: Store): Ticket[] {
  const [a, b, c] = [raw[month][7], raw[month][19], raw[month][43]]
  const seeded = [a, b, c].map((e, i) => ({
    log: e,
    requestId: 'Q' + e.id,
    field: i === 1 ? '실제 강도' : '실작업 시간',
    memo: [
      '서류 인계 전 검수 종료 시각을 현장 일지와 대조해 주세요.',
      '강풍으로 표식 확인을 반복한 기록이 누락됐습니다.',
      '실제 검수가 끝난 시점부터 대기로 분리해 주세요.',
    ][i],
    proposal:
      i === 1
        ? { actual: Math.min(5, e.actual + 1), first: e.first }
        : { actual: e.actual, first: e.first - 30 },
  }))
  const ticket = data?.demo?.ticket
  return ticket?.log.month === month ? [ticket, ...seeded] : seeded
}

export function holdReview(data: Store, id: string, reason: string): Store {
  if (!reason.trim() || data.decisions[id]) return data
  return {
    ...data,
    holds: { ...data.holds, [id]: { reason: reason.trim(), at: new Date().toISOString() } },
  }
}

export function correctionReview(data: Store, q: Ticket) {
  const e = q.log
  const { first, actual, memo } = data.edits[e.id] ?? e
  const before = { first, actual, memo }
  const current = { ...e, ...before }
  const after = { ...current, ...q.proposal }
  const same = first === after.first && actual === after.actual
  const stale = first !== e.first || actual !== e.actual || memo !== e.memo
  return { before, current, after, same, stale }
}

export function decide(data: Store, q: Ticket, status: Decision['status'], reason: string): Store {
  if (data.decisions[q.requestId] || !reason.trim()) return data
  const { before, stale, same } = correctionReview(data, q)
  if (status === '승인' && (stale || same)) return data
  const decision = { status, reason: reason.trim(), before, at: new Date().toISOString() }
  // 현장 메모와 관리자 판단은 별도로 보존한다.
  const edits =
    status === '승인' ? { ...data.edits, [q.log.id]: { ...q.proposal, memo: before.memo } } : data.edits
  return { ...data, edits, decisions: { ...data.decisions, [q.requestId]: decision } }
}

export const trainingLog = raw[4].find((e) => e.day === 4 && e.level === '높음' && e.first === 270)!.id
export const trainingPlan = 'AR01-0507'
export function aprilAssignment(): Sailing {
  const shift = raw[4].filter((e) => e.day === 4 && e.level === '높음')
  return {
    ...schedule(4)[3],
    end: '00:00',
    crew: shift.map((e) => e.staff),
    need: shift.length,
    confirmed: true,
  }
}

export function sendCorrection(data: Store, first: number, actual: number, memo: string): Store {
  const demo = data.demo
  const log = records(4, data.edits).find((e) => e.id === trainingLog)!
  if (
    !demo?.job.crew.includes(log.staff) ||
    demo.ticket ||
    !memo.trim() ||
    !Number.isInteger(first) ||
    first < 195 ||
    first > 300 ||
    first % 15 ||
    !Number.isInteger(actual) ||
    actual < 1 ||
    actual > 5 ||
    (first === log.first && actual === log.actual)
  )
    return data
  const ticket = {
    requestId: 'D' + log.id,
    log,
    proposal: { first, actual },
    memo: memo.trim(),
    field: first === log.first ? '실제 강도' : actual === log.actual ? '실작업 시간' : '시간·강도',
  }
  return { ...data, demo: { ...demo, ticket, priorEdit: data.edits[log.id] } }
}

// 이 네 장면에서 바꾼 근무 한 건과 휴게 편성 한 건만 돌린다.
export function restartDemo(data: Store): Store {
  const { demo, ...rest } = data
  if (!demo) return data
  const { ticket, priorEdit, priorPlan } = demo
  if (ticket) {
    const decision = data.decisions[ticket.requestId]
    const current = data.edits[ticket.log.id]
    if (
      decision?.status === '승인' &&
      current?.memo === (decision.before?.memo ?? decision.reason) &&
      current.first === ticket.proposal.first &&
      current.actual === ticket.proposal.actual
    ) {
      rest.edits = { ...data.edits }
      if (priorEdit) rest.edits[ticket.log.id] = priorEdit
      else delete rest.edits[ticket.log.id]
    }
    if (data.holds) {
      rest.holds = { ...data.holds }
      delete rest.holds[ticket.requestId]
    }
    rest.decisions = { ...data.decisions }
    delete rest.decisions[ticket.requestId]
  }
  if (priorPlan) {
    rest.plans = {
      ...data.plans,
      5: data.plans[5].map((s) => (keyOf(s) === trainingPlan ? priorPlan.job : s)),
    }
    const actions = data.actions[5].filter((a) => a.key !== trainingPlan)
    if (priorPlan.action) actions.push(priorPlan.action)
    rest.actions = { ...data.actions, 5: actions }
  }
  return rest
}

// 저장된 근무·편성은 유지하고 시연에 쓰는 요청의 처리 상태만 다시 연다.
export function resetDemoProgress(data: Store): Store {
  const ids = new Set([4, 5].flatMap((month) => requests(month as Month, data).map((q) => q.requestId)))
  const decisions = Object.fromEntries(Object.entries(data.decisions).filter(([id]) => !ids.has(id)))
  const { demo: _demo, ...saved } = data
  if (data.holds)
    saved.holds = Object.fromEntries(Object.entries(data.holds).filter(([id]) => !ids.has(id)))
  return { ...saved, decisions }
}
