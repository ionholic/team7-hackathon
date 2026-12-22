// 시연 가정. 월요일 기준 주 5회 출근, 화요일은 한 조가 주간 지원을 맡는다.
export const groups = ['A', 'B', 'C'] as const
export type Group = (typeof groups)[number]
export type Duty = 'D' | 'N' | 'OFF'
const cycle = 'NNODDNO' + 'ODNNNOD' + 'DDDOODN'
function index(date: string, group: Group) {
  const day = (Date.parse(date) - Date.parse('2026-12-21')) / 86400000
  const i = day + groups.indexOf(group) * 7
  return ((i % cycle.length) + cycle.length) % cycle.length
}
export function duty(date: string, group: Group): Duty {
  const code = cycle[index(date, group)]
  return code === 'N' ? 'N' : code === 'D' ? 'D' : 'OFF'
}
export const isSupport = (date: string, group: Group) => index(date, group) === 15
export function groupOn(date: string, kind: 'D' | 'N') {
  return groups.find((g) => duty(date, g) === kind && !isSupport(date, g))!
}
