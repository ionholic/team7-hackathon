import { sleepQuality, weatherAt, type AssignmentInput } from './estimate.ts'
import type { Case } from './compare.ts'
import type { Conditions } from './forecast.ts'
export type ShiftPlan = { demand: number[]; startFatigue: number; pause: number; handover: number }

// 시간대별 필요 작업량은 휴게를 옮겨도 유지한다.
export const initialPlan = (): ShiftPlan => ({
  demand: [30, 45, 60, 45, 30, 15, 0, 30, 45, 45, 45],
  startFatigue: 20,
  pause: 6,
  handover: 15,
})

export function shiftTotals(plan: ShiftPlan, task = 1) {
  const rows = plan.demand.map((demand, i) => {
    const rest = i === plan.pause ? 60 : 0
    const handover = i === plan.demand.length - 1 ? plan.handover : 0
    const available = 60 - rest - handover
    const work = task === 3 ? 0 : Math.min(demand, available)
    return { work, wait: available - work, rest, handover, cover: demand - work }
  })
  const sum = (key: keyof (typeof rows)[number]) => rows.reduce((n, row) => n + row[key], 0)
  return {
    rows,
    work: sum('work'),
    wait: sum('wait'),
    rest: sum('rest'),
    handover: sum('handover'),
    cover: sum('cover'),
  }
}

export type ShiftKind = 'D' | 'N'

export function shiftWeather(kind: ShiftKind, duty: AssignmentInput) {
  if (duty.forecast) return duty.forecast.shifts?.[kind]
  return Array<Conditions>(11).fill(weatherAt({ ...duty, hours: 4 }))
}

// 11시간 지수의 추가 가중치는 비교용 가정이다. 새벽 회귀식을 시간마다 반복하지 않는다.
export function shiftEstimate(kind: ShiftKind, plan: ShiftPlan, scenario?: Case) {
  const task = scenario?.duty.task ?? 1
  const weather = scenario && shiftWeather(kind, scenario.duty)
  const quality = scenario?.health ? sleepQuality(scenario.health)?.mean : undefined
  const sleep = quality == null ? 0 : Math.max(0, 80 - quality) / 5
  const scores = [plan.startFatigue]
  const factors = shiftTotals(plan, task).rows.map((r, i) => {
    const night = kind === 'N' && i >= 5 && i < 11
    const duty = (60 - r.rest) / 60
    const w = weather?.[i]
    const exposure = ([0.6, 1, 1, 0][task] * r.work + 0.16 * r.wait) / 60
    const climate = w
      ? exposure *
        Math.min(
          4,
          0.12 * (Math.max(0, 8 - w.temp) + Math.max(0, w.temp - 23)) +
            0.1 * w.wind +
            Math.log1p(w.rain),
        )
      : 0
    const base = (5 * r.work + r.wait + 3 * r.handover - 8 * r.rest) / 60 + (night ? 2 : 0) * duty
    const job = ([-1, 0, 1, 0][task] * r.work) / 60
    const second = kind === 'N' && scenario?.duty.second ? 0.5 * duty : 0
    const fatigue = (sleep * duty) / 10
    const delta = base + job + climate + second + fatigue
    scores.push(Math.max(0, Math.min(100, scores[i] + delta)))
    return { job, climate, second, fatigue, base, weather: w }
  })
  return { scores: scores.map((v) => Math.round(v * 10) / 10), factors, quality }
}

export function fatigueSeries(kind: ShiftKind, plan: ShiftPlan, scenario?: Case) {
  return shiftEstimate(kind, plan, scenario).scores
}

// 기존 모형에 없는 휴게·인계 또는 평균 작업량을 반올림해 끼워 넣지 않는다.
export function dawnWindow(plan: ShiftPlan, hours: number, task = 1) {
  const rows = shiftTotals(plan, task).rows.slice(9, 9 + hours)
  const active = rows.reduce((n, r) => n + r.work, 0)
  const pace = active / hours
  const reason = rows.length < hours ? '근무 종료 이후 포함' : rows.some((r) => r.rest)
    ? '휴게 포함'
    : rows.some((r) => r.handover)
      ? '인계 포함'
      : ![0, 30, 45, 60].includes(pace)
        ? '평균 작업량 범위 밖'
        : null
  return { active, pace, reason }
}
