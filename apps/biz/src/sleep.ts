// 근로자 전용 가상 기기. 서버나 관리자 저장소에는 기록하지 않는다.
export type Interval = { start: number; end: number }
export type Personal = { sleep: Interval[]; noSleep?: boolean; before: number; after: number }
export const samplePersonal = (): Personal => ({
  sleep: [
    { start: 465, end: 645 },
    { start: 850, end: 970 },
  ],
  before: 2,
  after: 5,
})
export const sleepStore = 'swimpyo.personal.GM001.20260402.v1'
export const sleepGoal = 420 // 18~60세 시연 인물의 7시간 계획
// v1의 기존 빈 배열은 미기록이다. 명시적으로 선택한 경우에만 0시간이다.
export function isPersonal(value: unknown): value is Personal {
  if (!value || typeof value !== 'object') return false
  const { sleep, noSleep, before, after } = value as Partial<Personal>
  const rating = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 5
  return (
    rating(before) &&
    rating(after) &&
    Array.isArray(sleep) &&
    (noSleep === undefined || typeof noSleep === 'boolean') &&
    (!noSleep || sleep.length === 0) &&
    sleep.every(
      (x) =>
        Number.isInteger(x?.start) &&
        Number.isInteger(x?.end) &&
        x.start >= -300 &&
        x.end <= 1140 &&
        x.start < x.end &&
        x.end - x.start < 1440,
    )
  )
}

export function mergedSleep(intervals: Interval[], cut = 1140) {
  const sorted = intervals
    .map((s) => ({ start: Math.max(s.start, cut - 1440), end: Math.min(s.end, cut) }))
    .filter((s) => s.end > s.start)
    .sort((a, b) => a.start - b.start)
  const blocks: Interval[] = []
  for (const x of sorted) {
    const last = blocks.at(-1)
    if (last && x.start <= last.end) last.end = Math.max(last.end, x.end)
    else blocks.push({ ...x })
  }
  const lengths = blocks.map((i) => i.end - i.start)
  return { blocks, minutes: lengths.reduce((a, b) => a + b, 0), longest: Math.max(0, ...lengths) }
}
const sampleWeek = [
  '2026-03-30',
  '2026-03-31',
  '2026-04-01',
  '2026-04-02',
  '2026-04-03',
  '2026-04-04',
  '2026-04-05',
]
export function daySleep(staff: string, date: string): Interval[] {
  const day = sampleWeek.indexOf(date)
  if (staff === 'GM001' && day !== -1) {
    if (day === 3) return samplePersonal().sleep
    return [{ start: 540, end: 540 + [420, 360, 450, 300, 360, 450, 480][day] }]
  }
  const id = Number(staff.slice(2)),
    d = Date.parse(date) / 86400000
  const key = Math.imul(d + 41 * id, 2654435761) >>> 0
  const previous = new Date((d - 1) * 86400000)
  // 전날 야간 배정 여부는 생성 스크립트에서도 실제 기록과 대조한다.
  const y = previous.getUTCDate(),
    team = (y + 3) % 5,
    offset = Math.floor((y - 1) / 5) * 3
  const worked = Math.floor((id - 1) / 10) === team && (id - 1 - offset + 100) % 10 < 6
  const start = worked ? 450 + 15 * (key % 5) : [-75, -30, 0, 30, 60, 90, 120][key % 7]
  const length = 300 + 15 * ((key >>> 8) % 15)
  if ((key >>> 16) % 4 === 0) {
    return [
      { start, end: start + length - 90 },
      { start: 960, end: 1050 },
    ]
  }
  return [{ start, end: start + length }]
}
export function sleepWeek(diary: Personal) {
  const current = mergedSleep(diary.sleep)
  const minutes = current.minutes || (diary.noSleep ? 0 : null)
  const days = sampleWeek.map((date, i) =>
    i === 3 ? minutes : mergedSleep(daySleep('GM001', date)).minutes,
  )
  const recorded = days.filter((v) => v !== null)
  const mean = Math.round(recorded.reduce((sum, v) => sum + v, 0) / recorded.length)
  return { ...current, minutes, days, count: recorded.length, mean }
}

export function sleepPlan(end: number) {
  const start = end + 90
  return { start, end: start + sleepGoal }
}
