import { arrivals } from './observed.ts'

// Every interval is half-open. Zero is 19:00 of the starting date in Korea.
export const endOfShift = 660
export const skies = ['맑음', '비', '안개', '강풍', '고온'] as const
// Scenario increments, in minutes. No fitted operational / safety coefficients.
export const effects = [
  { berth: 0, work: 0, note: '추가 지연 없음' },
  { berth: 0, work: 19, note: '젖은 표식 재대조' },
  { berth: 48, work: 0, note: '신규선 접안 순서 조정' },
  { berth: 32, work: 12, note: '접안 대기와 고박 재확인' },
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
  free: '이탈 가능',
}
export type Kind = keyof typeof category
export type Block = { a: number; b: number; kind: Kind; why: string }
type Vessel = {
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
    eta: ata + rnd(-95, 65),
    arrival: ata,
    berth: ata + rnd(30, 108),
    ready: 0,
    depart: 0,
    prior: true,
  }
  ships.push(prior)
  const firstWork = rnd(103, 252),
    prep = rnd(8, 24)
  prior.ready = prep
  add(prior, '전조 잔량', prep, firstWork, prep, true)
  // Include a follow-up hold if there are no early new calls, or a second lot is assigned.
  const follow = arrivals[n - 1].length === 0 || arrivals[n - 1][0] >= 360 || rnd(0, 9) < 4
  if (follow) {
    const resume = Math.max(prep + firstWork + 48, rnd(286, 529))
    add(prior, '다음 화물 구역', resume, rnd(82, 177), rnd(9, 18))
  }
  for (const [i, observed] of arrivals[n - 1].entries()) {
    const arrival = observed + (i === 0 ? o.shift || 0 : 0)
    const berth = arrival + rnd(24, 119) + effect.berth
    const ready = berth + rnd(12, 54)
    const ship = {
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
    if (o.relief && release > now && reliefAt === undefined) reliefAt = now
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
          : '남은 배정 없음 · 마감 전까지 이탈 가능',
      )
    }
    // Reconciliation tasks are tied to the paperwork and remain even with radio relief.
    for (const call of callbacks) {
      if (call.t < now || call.t + call.len > end) continue
      wait(call.t)
      put(call.t + call.len, 'check', call.reason)
    }
    wait(end)
  }
  const callbacks = Array.from({ length: rnd(0, 4) }, (_, i) => ({
    t: rnd(110, 612),
    len: rnd(7, 18),
    reason: ['수량 불일치 확인', '인수 서류 재대조', '화물 표식 재확인', '무전 후 실물 확인'][i],
  })).sort((a, b) => a.t - b.t)
  const wrap = rnd(10, 22)
  let assigned = false
  for (const t of tasks) {
    if (o.split && !assigned && !t.ship.prior && t.ready < endOfShift - wrap && now + t.prep > t.ready) {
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
    put(t.finish, 'inspect', t.ship.code + '선 ' + t.title + ' · 강도 ' + t.grade + '/5')
    put(t.finish + t.close, 'duty', t.ship.code + '선 수량 마감·보고')
  }
  gap(endOfShift - wrap)
  put(Math.max(now, endOfShift - wrap) + wrap, 'duty', '다음 조 인계·마감')
  for (const ship of ships) {
    const shipTasks = tasks.filter((t) => t.ship === ship)
    // Day crew start depends on handover. Their labour is never charged to the night worker.
    for (const t of shipTasks.filter((t) => t.handover)) {
      t.start = Math.max(now + t.prep, t.ready)
      t.finish = t.start + t.work
      t.queue = t.start - t.ready
    }
    ship.depart = Math.max(...shipTasks.map((t) => t.finish + t.close)) + rnd(33, 222)
  }
  const minutes = (k: Kind) => blocks.reduce((sum, b) => sum + (b.kind === k ? b.b - b.a : 0), 0)
  const free = minutes('free'),
    watch = minutes('watch'),
    inspect = minutes('inspect'),
    duty = minutes('duty'),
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
  const active = inspect + duty + check
  const status = classify(free, best, target)
  return {
    n,
    ships,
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
      check: total('check'),
      watch: total('watch'),
      free: total('free'),
      best,
    }
  })
}
