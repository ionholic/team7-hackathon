export type ShiftPlan = { demand: number[]; pause: number; handover: number }

// 시간대별 필요 작업량은 휴게를 옮겨도 유지한다.
export const initialPlan = (): ShiftPlan => ({
  demand: [30, 45, 60, 45, 30, 15, 0, 30, 45, 45, 30, 30],
  pause: 6,
  handover: 15,
})

export function shiftTotals(plan: ShiftPlan) {
  const rows = plan.demand.map((demand, i) => {
    const rest = i === plan.pause ? 60 : 0
    const handover = i === 11 ? plan.handover : 0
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
