import { monthDays, people, type Month } from './model.ts'

// 독립된 가상 패널. 운영 명단의 크기만 사용하고 사번·실제 응답은 연결하지 않는다.
export const measures = ['예측 컨디션', '자가진단', '반응 테스트']
export type Pair = { before: number; after: number }
const avg = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
const round = (x: number) => Math.round(x * 10) / 10
function mean(pairs: Pair[]): Pair {
  return { before: round(avg(pairs.map((p) => p.before))), after: round(avg(pairs.map((p) => p.after))) }
}

export function study(month: Month) {
  const size = people.length
  const end = monthDays(month)
  const periods = [
    [1, 7],
    [8, 14],
    [15, 21],
    [22, end],
  ]
  return measures.map((name, k) => {
    const rows = Array.from({ length: size }, (_, i) => {
      const baseline = 38 + ((i * 23 + k * 7 + month * 3) % 43)
      const lift = ((i * 13 + k * 7) % 22) - 5 + (month - 4) * 2
      const weeks = periods.map((_, w) => {
        const before = baseline + ((i * 7 + w * 5 + k) % 11) - 5 + [2, -2, 1, -3][w]
        const after = before + lift + [0, 2, 1, 5][w] + ((i * 3 + w + k) % 5) - 2
        return { before, after: Math.min(100, after) }
      })
      const score = mean(weeks)
      return { weeks, before: Math.round(score.before), after: Math.round(score.after) }
    })
    const bins = [
      [0, 40],
      [40, 61],
      [61, 101],
    ].map(([lo, hi]) => {
      const count = (key: keyof Pair) => rows.filter((r) => r[key] >= lo && r[key] < hi).length
      return {
        label: ['0–39', '40–60', '61–100'][lo === 0 ? 0 : lo === 40 ? 1 : 2],
        before: count('before'),
        after: count('after'),
      }
    })
    const improved = rows.filter((r) => r.after > r.before).length
    const same = rows.filter((r) => r.after === r.before).length
    return {
      name,
      size,
      improved,
      same,
      lower: size - improved - same,
      ...mean(rows),
      bins,
      rows,
      series: periods.map(([start, stop], w) => ({
        label: start + '–' + stop + '일',
        ...mean(rows.map((r) => r.weeks[w])),
      })),
    }
  })
}
