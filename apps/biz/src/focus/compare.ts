import {
  mine,
  original,
  population,
  sample,
  sleepQuality,
  tasks,
  type AssignmentInput,
  type Health,
} from './estimate.ts'

// 공개 시뮬레이터는 저장된 근무표 대신 독립된 01:40 가상 근무를 기준으로 시작한다.
export const baseDuty: AssignmentInput = { ...original }
export type Case = { duty: AssignmentInput; health: Health | null }
export const names = ['12월 예보', '온화', '더위', '비', '바람', '추위']
export const endAt = (hours: number) => '0' + (4 + hours) + ':00'
export const points = (v: number) => v.toFixed(1)
export const difference = (now: number, base: number) =>
  Math.round((Number(points(now)) - Number(points(base))) * 10) / 10
export const minutes = (t: number) =>
  [t >= 60 ? Math.floor(t / 60) + '시간' : '', t % 60 ? (t % 60) + '분' : '']
    .filter(Boolean)
    .join(' ') || '0분'
export const examples = ['날씨 변화', '2시간 연장', '동료에게 인계']
export function example(i: number, personal: boolean) {
  const make = (weather: number, hours: number, task: number): Case => ({
    duty: { ...baseDuty, weather, hours, task },
    health: personal ? { ...sample } : null,
  })
  if (i === 1) return { ref: make(3, 2, 1), now: make(3, 4, 1) }
  if (i === 2) return { ref: make(3, 2, 1), now: make(3, 2, 3) }
  return { ref: make(0, 2, 1), now: make(3, 2, 1) }
}
export function withDuty(x: Case, patch: Partial<AssignmentInput>): Case {
  const duty = { ...x.duty, ...patch }
  duty.work = Math.min(duty.work, 310 - duty.wait)
  duty.focus = Math.min(duty.focus, duty.work)
  return { ...x, duty }
}
export function withHealth(x: Case, patch: Partial<Health>): Case {
  if (!x.health) return x
  const next = { ...x.health, ...patch }
  next.awake = next.wakes === 0 ? 0 : Math.max(next.wakes, next.awake)
  return { ...x, health: next }
}
export function readCase(x: Case) {
  const group = population(x.duty)
  if (!group) return null
  const fatigue = x.health ? mine(x.duty, x.health) : group.fatigue
  const quality = x.health ? sleepQuality(x.health) : null
  if (!fatigue || (x.health && !quality)) return null
  return { load: group.load, fatigue, quality }
}
export function scenarioName(x: Case) {
  const a = x.duty
  return (
    (a.forecast
      ? a.forecast.date.slice(5).replace('-', '/') + (a.forecast.saved ? ' 저장본' : ' 예보')
      : names[a.weather]) +
    ' · ' +
    tasks[a.task] +
    ' · ' +
    a.hours +
    '시간'
  )
}
export function changedFields(ref: Case, now: Case) {
  const r = ref.duty,
    n = now.duty,
    items: string[] = []
  if (r.forecast !== n.forecast || (!r.forecast && r.weather !== n.weather)) items.push('날씨')
  if (r.task !== n.task) items.push('업무')
  if (r.hours !== n.hours) items.push('종료 시각')
  if (n.task !== 3 && r.task !== 3 && r.pace !== n.pace) items.push('실작업 비중')
  if (
    r.wait !== n.wait ||
    r.work !== n.work ||
    r.focus !== n.focus ||
    r.delay !== n.delay ||
    r.second !== n.second
  )
    items.push('이전 근무')
  const a = ref.health,
    b = now.health
  if (a && b) {
    if (a.sleep !== b.sleep || a.onset !== b.onset || a.awake !== b.awake || a.wakes !== b.wakes)
      items.push('수면')
    if (a.rating !== b.rating || a.signals !== b.signals || a.reaction !== b.reaction)
      items.push('자가 점검')
  }
  return items
}

export const personalExamples = ['수면 +1시간', '중간 각성 0회', '검사 생략']
export function personalExample(duty: AssignmentInput, i: number | null) {
  const ref: Case = { duty, health: { ...sample } }
  const patch: Partial<Health> =
    i === 0 ? { sleep: sample.sleep + 60 } : i === 1 ? { wakes: 0 } : i === 2 ? { reaction: null } : {}
  return { ref, now: withHealth(ref, patch) }
}
