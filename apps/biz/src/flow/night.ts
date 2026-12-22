import { noPrior, reserve, outside, scopeOn, planFollowup } from './cargo.ts'
import { arrivals } from './observed.ts'

// Every interval is half-open. Zero is 19:00 of the starting date in Korea.
export const endOfShift = 660
export const skies = ['맑음', '비', '안개', '강풍', '고온'] as const
// Scenario increments, in minutes. No fitted operational / safety coefficients.
export const effects = [
  { berth: 0, work: 0, note: '추가 지연 없음' },
  { berth: 0, work: 19, note: '젖은 표식 재대조' },
  { berth: 48, work: 0, note: '신규선 접안 순서 조정' },
  { berth: 32, work: 12, note: '접안 대기와 작업 재개 전 표식 대조' },
  { berth: 0, work: 14, note: '분할 작업 인계·재대조' },
]
export type Options = {
  sky?: number
  extra?: number
  early?: boolean
  split?: boolean
  relief?: boolean
  target?: number
  shift?: number
  scope?: number
  reply?: number
  pass?: boolean
  support?: number
  hold?: boolean
  noCarry?: boolean
}
export const pad = (n: number) => String(n).padStart(2, '0')
export const label = (n: number) => (n <= 30 ? '4/' + n : '5/' + (n - 30))
export const dateKey = (n: number) => '2026-' + (n <= 30 ? '04-' + pad(n) : '05-' + pad(n - 30))
export function clock(t: number) {
  const m = (t + 1140 + 1440) % 1440
  return pad(Math.floor(m / 60)) + ':' + pad(m % 60)
}
export function stamp(t: number) {
  const d = Math.floor((t + 1140) / 1440)
  return (d === 0 ? '' : d === 1 ? '익일 ' : d + '일 후 ') + clock(t)
}
function random(n: number) {
  let seed = n * 971 + 6321
  return (min: number, max: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return min + Math.floor((seed / 4294967296) * (max - min + 1))
  }
}
export const category = {
  inspect: '검수',
  duty: '인계·정리·이동',
  check: '호출 재확인',
  watch: '즉시 호출 대기',
  desk: '추가 대조·서류',
  idle: '이탈 미확인',
  free: '이탈 가능',
}
export type Kind = keyof typeof category
export type Block = { a: number; b: number; kind: Kind; why: string }
export type Vessel = {
  carry?: boolean
  excluded?: boolean
  cargoEnd: number
  operation: string
  code: string
  eta: number
  arrival: number
  berth: number
  ready: number
  depart: number
  prior: boolean
  observed?: number
}
type Task = {
  ship: Vessel
  title: string
  ready: number
  prep: number
  work: number
  close: number
  notice: number
  grade: number
  start: number
  finish: number
  queue: number
  handover: boolean
  backup: boolean
}
export function classify(total: number, best: number, target: number) {
  return best >= target
    ? '연속 가능'
    : total >= target
      ? '분할만 가능'
      : total
        ? '총량 부족'
        : '이탈 여지 없음'
}
export function runNight(n: number, o: Options = {}) {
  if (!Number.isInteger(n) || n < 1 || n > arrivals.length) throw new Error('근무 시작일 범위 오류')
  const rnd = random(n)
  const scope = o.scope || scopeOn(n)
  const canHelp = !o.support
  const hasPrior = !noPrior(n) && !o.noCarry
  const operation = scope >= 3 ? '양하' : '선적'
  const noOrders = !hasPrior && arrivals[n - 1].every((_, i) => outside(n, i))
  const previousOnly = noOrders && !o.noCarry
  const defaultSky = [0, 0, 0, 0, 0, 1, 1, 2, 3, 4][rnd(0, 9)]
  const sky = o.sky ?? defaultSky
  const effect = effects[sky]
  const target = o.target ?? 60
  const ships: Vessel[] = [],
    tasks: Task[] = []
  function add(ship: Vessel, title: string, ready: number, work: number, prep: number, first = false) {
    const confirmLead = rnd(0, 9) < 5 ? rnd(12, 65) : rnd(100, 245)
    const grade = rnd(0, 9) < 5 ? 3 : 4
    tasks.push({
      ship,
      title,
      ready,
      prep,
      work: work + effect.work + (first ? o.extra || 0 : 0),
      close: rnd(9, 26),
      grade: Math.min(5, grade + Number(effect.work > 0 || !!(first && o.extra))),
      notice: ready - prep - confirmLead,
      start: 0,
      finish: 0,
      queue: 0,
      handover: false,
      backup: false,
    })
  }
  // A continuing shift on a prior vessel is a scenario assumption, including on nights with zero calls.
  const ata = -rnd(180, 690)
  const prior = {
    code: 'A',
    cargoEnd: 0,
    operation,
    eta: ata + rnd(-95, 65),
    arrival: ata,
    berth: ata + rnd(30, 108),
    ready: 0,
    depart: 0,
    prior: true,
  }
  if (hasPrior) ships.push(prior)
  if (previousOnly)
    ships.push({
      ...prior,
      code: 'P',
      carry: true,
      cargoEnd: -112,
      depart: -48,
      ready: -140,
      berth: -220,
      arrival: -290,
      eta: -310,
    })
  const firstWork = rnd(103, 252),
    prep = rnd(8, 24)
  prior.ready = prep
  add(prior, '전조 잔량', prep, firstWork, prep, true)
  // Include a follow-up hold if there are no early new calls, or a second lot is assigned.
  const follow = arrivals[n - 1].length === 0 || arrivals[n - 1][0] >= 360 || rnd(0, 9) < 4
  if (follow && ![9, 22, 28, 33, 41, 44, 55, 61].includes(n)) {
    const resume = Math.max(prep + firstWork + 48, rnd(286, 529))
    add(prior, '다음 화물 구역', resume, rnd(82, 177), rnd(9, 18))
  }
  for (const [i, observed] of arrivals[n - 1].entries()) {
    const arrival = observed + (i === 0 ? o.shift || 0 : 0)
    const berth = arrival + rnd(24, 119) + effect.berth
    const ready = berth + rnd(12, 54)
    const excluded = outside(n, i)
    const ship = {
      excluded,
      cargoEnd: 0,
      operation: excluded ? '의뢰 외' : hasPrior || i > 0 ? '선적' : operation,
      code: String.fromCharCode(66 + i),
      eta: observed + rnd(-102, 61),
      arrival,
      berth,
      ready,
      depart: 0,
      prior: false,
      observed,
    }
    ships.push(ship)
    add(ship, '신규선 검수', ready, rnd(78, 186), rnd(14, 31))
  }
  for (let i = tasks.length - 1; i >= 0; i--) {
    const t = tasks[i]
    if (t.ship.excluded || (!hasPrior && t.ship.prior)) tasks.splice(i, 1)
  }
  tasks.sort((a, b) => a.ready - b.ready)
  const blocks: Block[] = []
  let now = 0
  function put(b: number, kind: Kind, why: string) {
    if (b > now) {
      blocks.push({ a: now, b, kind, why })
      now = b
    }
  }
  let reliefAt: number | undefined
  function gap(end: number, next?: Task) {
    if (end <= now) return
    // Until the next slot is confirmed, the duty stays with this worker unless handed over.
    const release = next ? Math.min(end, Math.max(now, next.notice - (o.early ? 90 : 0))) : now
    if (o.relief && canHelp && release > now && reliefAt === undefined) reliefAt = now
    const wait = (until: number) => {
      if (reliefAt !== undefined)
        put(Math.min(until, release, reliefAt + 90), 'free', '지원자가 무전 인수 · 이탈 가능')
      put(Math.min(until, release), 'watch', '재개 시각 미확정 · 즉시 응답 담당')
      put(
        until,
        'free',
        next
          ? o.early
            ? '재개 시각 조기 확정'
            : '재개 통보 완료 · 준비 전까지 이탈 가능'
          : '반장 이탈 승인 가정 · 인계 전까지',
      )
    }
    // Reconciliation tasks are tied to the paperwork and remain even with radio relief.
    for (const call of callbacks) {
      if (call.t < now || call.t + call.len > end) continue
      call.done = true
      wait(call.t)
      put(call.t + call.len, 'check', call.reason)
    }
    wait(end)
  }
  const candidates = Array.from({ length: rnd(0, 4) }, (_, i) => ({
    t: rnd(110, 612),
    len: rnd(7, 18),
    reason: ['수량 불일치 확인', '인수 서류 재대조', '화물 표식 기록 재확인', '무전 후 목록 재대조'][i],
  })).sort((a, b) => a.t - b.t)
  const wrap = rnd(10, 22)
  const cutoff = endOfShift - wrap
  const callbacks = noOrders ? [] : candidates.map((c) => ({ ...c, done: false }))
  let assigned = false
  if (!hasPrior) {
    put(8, 'duty', '전조 기록·의뢰 범위 인수')
    if (noOrders) {
      if (previousOnly) put(26, 'desk', '전조 검수표 접수·기록 확인')
      put(cutoff, 'free', '사전 승인 구간')
    } else {
      const first = tasks[0]
      put(
        Math.min(40, first.ready - first.prep, first.ship.arrival),
        'desk',
        first.ship.code + '선 입항 전 의뢰·목록 대조',
      )
    }
  }
  for (const t of tasks) {
    if (
      o.split &&
      canHelp &&
      !assigned &&
      !t.ship.prior &&
      t.ready < endOfShift - wrap &&
      t.ready + t.work + t.close <= 780 &&
      now + t.prep > t.ready
    ) {
      assigned = t.backup = true
      t.start = t.ready
      t.finish = t.start + t.work
      continue
    }
    const earliest = Math.max(t.ready, now + t.prep)
    // A job that cannot start by handover is left with another shift, never double-booked.
    t.handover = earliest >= endOfShift - wrap
    t.start = earliest
    t.finish = t.start + t.work
    t.queue = t.start - t.ready
    if (t.handover) continue
    gap(t.start - t.prep, t)
    put(t.start, 'duty', t.ship.code + (t === tasks[0] ? '선 인수·준비' : '선 이동·준비'))
    put(
      t.finish,
      'inspect',
      t.ship.code + '선 ' + t.ship.operation + ' ' + t.title + ' · 강도 ' + t.grade + '/5',
    )
    put(t.finish + t.close, 'duty', t.ship.code + '선 구간 계수 마감·검수표 전달')
  }
  gap(endOfShift - wrap)
  // One assumed incoming position, available at 07:00, cannot process concurrent lots.
  // Vessel operations (not bookkeeping) constrain the departure estimate.
  let nextAvailable = Math.max(720, now + wrap)
  for (const t of tasks.filter((t) => t.handover)) {
    t.start = Math.max(nextAvailable + t.prep, t.ready)
    t.finish = t.start + t.work
    t.queue = t.start - t.ready
    nextAvailable = t.finish + t.close
  }
  for (const ship of ships) {
    const berthTail = rnd(33, 222)
    if (ship.carry) continue
    const ownTasks = tasks.filter((t) => t.ship === ship)
    ship.cargoEnd = ship.excluded ? ship.ready + 150 : Math.max(...ownTasks.map((t) => t.finish))
    ship.depart = ship.cargoEnd + (n === 4 && ship.prior ? 60 : berthTail)
  }
  // Without a confirmed subsequent job, the rest of a long unassigned span is not automatically time off.
  if (!hasPrior || tasks.length === 1) {
    reserve(blocks, 0, 180, '배정 대기 · 이탈 승인 미확인')
    reserve(blocks, 240, 420, '배정 대기 · 이탈 승인 미확인')
    reserve(blocks, 465, cutoff, '배정 대기 · 이탈 승인 미확인')
    for (const b of blocks) if (b.kind === 'free') b.why = '반장이 승인한 이탈 구간 가정'
  }
  const subject = ships.find((s) => !s.excluded)
  const followup = planFollowup(n, o, subject, blocks, cutoff, scope, canHelp)
  now = followup.end
  put(now + wrap, 'duty', followup.pending ? '미결 사항 등록·반장에게 보고' : '야간 기록 마감·인계 준비')
  if (o.hold || (noOrders && !previousOnly))
    for (const b of blocks)
      if (b.kind === 'free') {
        b.kind = 'idle'
        b.why = '이탈 승인 미확인 · 잔여 배정 확인'
      }
  const routed = callbacks.filter((c) => !c.done)
  const preCheck =
    subject && !subject.carry && !hasPrior
      ? blocks.find((b) => b.kind === 'desk' && b.why.includes('입항 전'))
      : undefined
  const minutes = (k: Kind) => blocks.reduce((sum, b) => sum + (b.kind === k ? b.b - b.a : 0), 0)
  const free = minutes('free'),
    watch = minutes('watch'),
    inspect = minutes('inspect'),
    duty = minutes('duty'),
    desk = minutes('desk'),
    idle = minutes('idle'),
    check = minutes('check')
  const windows: Block[] = []
  for (const b of blocks) {
    if (b.kind !== 'free') continue
    const last = windows.at(-1)
    if (last && last.b === b.a) last.b = b.b
    else windows.push({ ...b })
  }
  const longest = windows.reduce<Block | undefined>(
    (a, b) => (!a || b.b - b.a > a.b - a.a ? b : a),
    undefined,
  )
  const best = longest ? longest.b - longest.a : 0
  const mine = tasks.filter((t) => !t.handover && !t.backup)
  const high = mine.filter((t) => t.grade >= 4).reduce((sum, t) => sum + t.work, 0)
  const queue = mine.reduce((sum, t) => sum + t.queue, 0)
  const active = inspect + duty + check + desk
  const status = classify(free, best, target)
  return {
    n,
    ships,
    hasPrior,
    scope,
    canHelp,
    followup,
    routed,
    preCheck,
    desk,
    idle,
    previousOnly,
    tasks,
    blocks,
    windows,
    mine,
    sky,
    defaultSky,
    target,
    inspect,
    duty,
    check,
    watch,
    free,
    best,
    longest,
    high,
    active,
    queue,
    status,
    reliefAt,
    assigned,
    end: now,
    overtime: now - endOfShift,
    sleep: now + 90,
    opportunity: Math.max(0, 1440 - 90 - (now + 90)),
  }
}
export type Night = ReturnType<typeof runNight>
export const series = (o: Options = {}) => arrivals.map((_, i) => runNight(i + 1, o))

// Only compare work by the same inspector. Do not include other shifts or post-shift time.
export function betweenInspections(r: Night) {
  return r.mine.slice(1).map((next, i) => {
    const prev = r.mine[i]
    const a = prev.finish,
      b = next.start
    const blocks = r.blocks.filter((block) => block.a >= a && block.b <= b)
    const total = (k: Kind) => blocks.reduce((sum, x) => sum + (x.kind === k ? x.b - x.a : 0), 0)
    const best = Math.max(0, ...r.windows.filter((x) => x.a >= a && x.b <= b).map((x) => x.b - x.a))
    return {
      a,
      b,
      from: prev.ship.code,
      to: next.ship.code,
      span: b - a,
      duty: total('duty'),
      desk: total('desk'),
      idle: total('idle'),
      check: total('check'),
      watch: total('watch'),
      free: total('free'),
      best,
    }
  })
}
