export type ShiftPlan = { demand: number[]; startFatigue: number; pause: number; handover: number }

// 시간대별 필요 작업량은 휴게를 옮겨도 유지한다.
export const initialPlan = (): ShiftPlan => ({
  demand: [30, 45, 60, 45, 30, 15, 0, 30, 45, 45, 45],
  startFatigue: 20,
  pause: 6,
  handover: 15,
})

export function shiftTotals(plan: ShiftPlan) {
  const rows = plan.demand.map((demand, i) => {
    const rest = i === plan.pause ? 60 : 0
    const handover = i === plan.demand.length - 1 ? plan.handover : 0
    const available = 60 - rest - handover
    const work = Math.min(demand, available)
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

// 시연용 시나리오 계수. 새벽 설문 회귀식의 계수나 임상 기준이 아니다.
export function fatigueSeries(kind: ShiftKind, plan: ShiftPlan) {
  const scores = [plan.startFatigue]
  for (const [i, r] of shiftTotals(plan).rows.entries()) {
    const night = kind === 'N' && i >= 5 && i < 11
    const delta =
      (5 * r.work + r.wait + 3 * r.handover - 8 * r.rest + (night ? 2 : 0) * (60 - r.rest)) / 60
    scores.push(Math.max(0, Math.min(100, scores[i] + delta)))
  }
  return scores.map((v) => Math.round(v * 10) / 10)
}

// 기존 모형에 없는 휴게·인계 또는 평균 작업량을 반올림해 끼워 넣지 않는다.
export function dawnWindow(plan: ShiftPlan, hours: number) {
  const rows = shiftTotals(plan).rows.slice(9, 9 + hours)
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
