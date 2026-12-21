import {
  available,
  capacity,
  change,
  key,
  member,
  members,
  myId,
  record,
  referenceDay as day,
  type Roster,
} from './roster.ts'
import { time, type Store } from './model.ts'
export const who = member(myId)
export const nextNight = '2026-12-22'
export type Watch = {
  units?: number
  delay?: number
  recheck?: boolean
  minute?: number
  missedAt?: number
}
export const tick = (n: number) => time(1200 + n)
export const overlap = (a: number, b: number, c: number, d: number) =>
  Math.max(0, Math.min(b, d) - Math.max(a, c))
// 근무 시작부터 경과한 분. 1선석 담당 1건에 대한 가상 현장 시계.
export function job(data: Pick<Store, 'watch' | 'roster'>) {
  const s = data.watch ?? {},
    roster = data.roster ?? {},
    c = record(roster, day, who)
  const now = s.minute ?? 340,
    delay = s.delay ?? 90
  const units = s.units ?? 170,
    estimate = Math.ceil((units * 60) / 40)
  const arrival = 30 + delay,
    berth = 60 + delay,
    start = 90 + delay,
    finish = start + estimate + (s.recheck ? 30 : 0)
  const a = c.actual
  const clipped = (from: number, to: number) => Math.max(0, Math.min(to, now) - from)
  const spent = (from: number, to: number) =>
    clipped(from, to) - (a ? overlap(from, Math.min(to, now), a.start, a.end ?? now) : 0)
  const rest = a ? (a.end ?? now) - a.start : 0
  const checking = spent(start, finish),
    ordinary = spent(30, 90),
    standby = spent(90, start),
    work = ordinary + checking
  const other = now - rest - work - standby
  const at = c.slot * 60
  const clash = (slot: number) => overlap(start, finish, slot * 60, slot * 60 + 60)
  const pending = c.request?.state === '검토 중'
  const target = pending ? c.request!.to : 8
  const missed = !a && now >= at + 60
  const state = a?.end
    ? '이행 확인'
    : a
      ? '휴게 중'
      : missed
        ? '이행 미확인'
        : now >= at
          ? '시작 미확인'
          : clash(c.slot)
            ? '검수 겹침'
            : '휴게 예정'
  const free = capacity(roster, day, who, target)
  const canMove = (slot: number) =>
    !a && slot !== c.slot && slot * 60 >= now && available(roster, day, who, slot)
  const availableNow = canMove(target)
  return {
    c,
    now,
    delay,
    units,
    estimate,
    arrival,
    berth,
    start,
    finish,
    standby,
    work,
    checking,
    rest,
    other,
    clash,
    at,
    pending,
    target,
    missed,
    state,
    free,
    canMove,
    availableNow,
  }
}
export type WatchEvent =
  | '요청'
  | '승인'
  | '반려'
  | '철회'
  | '확인'
  | '미확인 재현'
  | '휴게 시작'
  | '복귀 확인'
export function processWatch(data: Store, action: WatchEvent): Store {
  const j = job(data),
    c = j.c,
    roster = data.roster ?? {},
    watch = data.watch ?? {}
  if (action === '미확인 재현') {
    if (j.now !== 340 || c.slot !== 6 || c.actual || j.pending) return data
    return { ...data, watch: { ...watch, minute: 420, missedAt: 420 } }
  }
  if (action === '휴게 시작' || action === '복귀 확인') {
    if (j.pending || !c.seen) return data
    if (action === '휴게 시작' && (c.actual || j.now > j.at || !available(roster, day, who, c.slot)))
      return data
    if (action === '복귀 확인' && (!c.actual || c.actual.end)) return data
    const minute = action === '휴게 시작' ? j.at : c.actual!.start + 60
    const actual = action === '휴게 시작' ? { start: minute } : { start: c.actual!.start, end: minute }
    return {
      ...data,
      watch: { ...watch, minute },
      roster: { ...roster, [key(day, myId)]: { ...c, actual } },
    }
  }
  if ((action === '요청' || action === '승인') && !j.availableNow) return data
  const next = change(roster, day, myId, action === '요청' ? { kind: action, to: 8 } : { kind: action })
  return next === roster ? data : { ...data, roster: next }
}
export function resetNight(data: Store): Store {
  const roster = { ...data.roster }
  if (!available(roster, day, who, 6)) return data
  delete roster[key(day, myId)]
  for (const p of team) {
    const id = key(nextNight, p.id)
    if (
      roster[id]?.distributed &&
      !roster[id].request &&
      !roster[id].actual &&
      available(roster, nextNight, p, record({}, nextNight, p).slot)
    )
      delete roster[id]
  }
  return { ...data, watch: {}, roster }
}
export type Summary = { n: number; minutes: number; fatigue: number }
export function publicMean(row: Summary) {
  if (
    !Number.isInteger(row.n) ||
    row.n < 10 ||
    row.n > 17 ||
    !Number.isFinite(row.minutes) ||
    row.minutes < 0 ||
    row.minutes > 1440 * row.n ||
    !Number.isFinite(row.fatigue) ||
    row.fatigue < row.n ||
    row.fatigue > 5 * row.n
  )
    return null
  return {
    n: row.n,
    sleep: Math.round(row.minutes / row.n),
    tired: Math.round((10 * row.fatigue) / row.n) / 10,
  }
}
// 사전에 집계된 가상 표본. 동의한 서로 다른 참여자당 1개 값만 반영한다.
export const periods = [
  { label: '11.24–30', mean: publicMean({ n: 15, minutes: 6300, fatigue: 42 }) },
  { label: '12.01–07', mean: null },
  { label: '12.08–14', mean: publicMean({ n: 15, minutes: 6150, fatigue: 45 }) },
  { label: '12.15–21', mean: publicMean({ n: 14, minutes: 5180, fatigue: 50 }) },
]
export const team = members('A')
export function slotsLoad(roster: Roster, date: string) {
  return [4, 5, 6, 7, 8].map((slot) => {
    const resting = team.filter((p) => record(roster, date, p).slot === slot)
    const count = resting.filter((p) => p.position < 12).length
    const support = 5 - resting.filter((p) => p.position >= 12).length
    return { slot, count, support, free: support - count }
  })
}
// 다음 야간의 01~04시 지원 여유를 비교한다. 편성 이력이나 요청이 있는 사람은 보존한다.
export function spread(roster: Roster) {
  let proposed = roster
  const changes: { name: string; slot: number; to: number }[] = []
  const before = slotsLoad(roster, nextNight)
  for (const slot of [5, 6, 7]) {
    if (before.find((row) => row.slot === slot)!.count <= 3) continue
    // 01·02시는 앞당기고 03시는 1시간만 이동한다. 추가 교대 1명 이상을 남긴다.
    const to = slot === 7 ? 8 : 4
    if (slotsLoad(proposed, nextNight).find((r) => r.slot === to)!.free < 2) continue
    const w = team.find(
      (p) =>
        p.position < 12 &&
        !roster[key(nextNight, p.id)] &&
        record(roster, nextNight, p).slot === slot &&
        available(proposed, nextNight, p, to),
    )
    if (!w) continue
    const next = change(proposed, nextNight, w.id, { kind: '변경', to })
    if (next !== proposed) next[key(nextNight, w.id)].distributed = true
    if (next !== proposed) {
      proposed = next
      changes.push({ name: w.name, slot, to })
    }
  }
  return { proposed, before, after: slotsLoad(proposed, nextNight), changes }
}
export type NightSleep = {
  from: string
  until: string
  mode: 'period' | 'none' | 'blank'
  rating: number | null
}
export const sampleRest: NightSleep = { from: '01:00', until: '06:30', mode: 'period', rating: 4 }
export function nightHours(x: NightSleep) {
  if (x.mode === 'blank') return null
  if (x.mode === 'none') return 0
  const asMinutes = (s: string) =>
    /^[0-2]\d:[0-5]\d$/.test(s) && +s.slice(0, 2) < 24 ? +s.slice(0, 2) * 60 + +s.slice(3) : NaN
  const start = asMinutes(x.from),
    end = asMinutes(x.until)
  // 12/20 20시부터 근무 시작인 12/21 20시까지 한 구간을 기록한다.
  const delta = end + (end <= 1200 ? 1440 : 0) - (start >= 1200 ? start : 1440 + start)
  return Number.isFinite(delta) && delta > 0 && delta < 1440 ? delta : null
}
export function weekly(x: NightSleep) {
  const today = nightHours(x)
  const days = [405, 435, 330, 390, 465, 440, today]
  const known = days.filter((v): v is number => v !== null)
  return {
    today,
    days,
    mean: Math.round(known.reduce((a, b) => a + b, 0) / known.length),
    count: known.length,
  }
}

// 그 시각까지 인계일지가 있는 가상 배정만 이행으로 센다. 정정이 있으면 이전 기록을 이월하지 않는다.
export function ledger(data: Store) {
  const current = job(data)
  return team.map((p) => {
    const c = record(data.roster ?? {}, day, p)
    const start = c.slot * 60
    const primary = p.id === myId
    const logged = !primary && c.revision === 1 && current.now >= start + 60
    const state = primary
      ? current.state
      : logged
        ? '이행 기록'
        : current.now >= start + 60
          ? '이행 미확인'
          : current.now >= start
            ? '인계 확인 필요'
            : '예정'
    return {
      id: p.id,
      name: p.name,
      location: p.position >= 12 ? '지원' : p.position >= 6 ? '2선석' : '1선석',
      start,
      revision: c.revision,
      state,
      done: !!c.actual?.end || logged,
      source: primary ? '직접 시연' : logged ? '가상 인계일지' : '기록 없음',
      began: logged ? start : c.actual?.start,
      ended: logged ? start + 60 : c.actual?.end,
      level:
        p.position >= 12
          ? '지원'
          : p.position >= 6
            ? '3단계'
            : primary && data.watch?.recheck
              ? '4단계 + 재확인 5단계'
              : '4단계',
      request: c.request?.state ?? '',
    }
  })
}
export function ledgerCsv(data: Store) {
  const j = job(data)
  const stamp = (n: number | undefined) =>
    typeof n === 'number' ? (n >= 240 ? nextNight : day) + ' ' + tick(n) : ''
  return [
    [
      '시연용',
      '근무 시작일',
      '기준 시각',
      '직원 코드',
      '배치',
      '작업 난도 예시',
      '배정 차수',
      '예정 휴게 시작',
      '조정 상태',
      '이행 상태',
      '이행 근거',
      '기록 시작',
      '기록 복귀',
      '실작업 분',
      '고강도 분',
      '대기 분',
      '시연 물량 건',
      '처리 가정 건/시간',
      '입항 기록',
      '접안 기록',
      '검수 시작',
      '검수 종료 예상',
      '재확인 추가 분',
      '이전 미확인 시각',
    ],
    ...ledger(data).map((r) => [
      '가상',
      day,
      stamp(j.now),
      r.id,
      r.location,
      r.level,
      r.revision,
      stamp(r.start),
      r.request,
      r.state,
      r.source,
      stamp(r.began),
      stamp(r.ended),
      ...(r.id === myId
        ? [
            j.work,
            j.checking,
            j.standby,
            j.units,
            40,
            stamp(j.arrival),
            stamp(j.berth),
            stamp(j.start),
            stamp(j.finish),
            data.watch?.recheck ? 30 : 0,
            stamp(data.watch?.missedAt),
          ]
        : Array(11).fill('')),
    ]),
  ]
}
export function reviewSignal(
  previous: ReturnType<typeof publicMean>,
  current: ReturnType<typeof publicMean>,
) {
  if (!previous || !current) return '비교 보류'
  return current.sleep < previous.sleep && current.tired > previous.tired
    ? '교대 여력 우선 검토'
    : '교대 여력 점검'
}
