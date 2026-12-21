import { offsetDate } from '../operations.ts'
import { clocks, duty, groups, members, monthDates, workers, type Group } from '../roster.ts'

export const periods = [
  { from: '2026-11-01', through: '2026-11-20', label: '11월 1–20일' },
  { from: '2026-12-01', through: '2026-12-20', label: '12월 1–20일' },
] as const
export const snapshot = Date.parse('2026-12-22T01:40:00+09:00')
export const intensiveMinutes = 90

export function completedNights(
  period: { from: string; through: string },
  group: Group,
  asOf = snapshot,
) {
  return monthDates(period.from.slice(0, 7)).filter((date) => {
    const end = offsetDate(date, 1) + 'T' + clocks.N.end + ':00+09:00'
    return (
      date >= period.from &&
      date <= period.through &&
      duty(date, group) === 'N' &&
      Date.parse(end) <= asOf
    )
  }).length
}

// 교대마다 1선석 6명, 2선석 6명, 순회·지원 4~5명을 교차 배치한 가상 집계.
// 해당 작업에 실작업 90분 이상 참여한 인원만 교대별로 1회씩 센다.
// 선석 간 지원은 중복 집계하지 않는다. 배열은 날짜·선박·개인에 대응하지 않는다.
const highWork = [
  {
    A: [3, 5, 6, 4, 6, 8],
    B: [5, 6, 7, 7, 9, 6, 5, 7],
    C: [5, 7, 6, 4, 7, 6],
  },
  {
    A: [7, 11, 8, 10, 10, 9],
    B: [6, 8, 4, 7, 5, 6, 8, 5],
    C: [5, 5, 7, 6, 6, 5],
  },
] as const

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)
const average = (values: readonly number[]) => Math.round(sum(values) / values.length)
const roundTenth = (value: number) => Math.round(value * 10) / 10

export const operationalPatterns = groups.map((group) => {
  const previous = operationalPeriod(group, 0)
  const current = operationalPeriod(group, 1)
  return { group, previous, current, change: roundTenth(current.percent - previous.percent) }
})

function operationalPeriod(group: Group, index: 0 | 1) {
  const nights = completedNights(periods[index], group)
  const shifts = nights * members(group).length
  const intensive = sum(highWork[index][group])
  return { nights, shifts, intensive, percent: roundTenth((intensive / shifts) * 100) }
}

// A조의 완료 교대별 1인 평균(분). 교대의 실제 작업량과 대기 소요가 다르다.
const timeSamples = [
  {
    work: [171, 200, 212, 184, 190, 225],
    waiting: [172, 142, 166, 181, 120, 161],
  },
  {
    work: [205, 294, 221, 267, 281, 242],
    waiting: [138, 84, 121, 143, 121, 103],
  },
] as const

export const leadTime = timeSamples.map(({ work, waiting }) => ({
  work: average(work),
  waiting: average(waiting),
}))

type ConditionAggregate = {
  participants: number
  sleepMinutesTotal: number
  fatigueTotal: number
  reverseInferenceRisk?: boolean
}

export function publishCondition(aggregate: ConditionAggregate) {
  const { participants, sleepMinutesTotal, fatigueTotal, reverseInferenceRisk } = aggregate
  if (
    reverseInferenceRisk ||
    !Number.isInteger(participants) ||
    participants < 10 ||
    participants > workers.length ||
    !Number.isFinite(sleepMinutesTotal) ||
    sleepMinutesTotal < 0 ||
    sleepMinutesTotal > participants * 1440 ||
    !Number.isFinite(fatigueTotal) ||
    fatigueTotal < participants ||
    fatigueTotal > participants * 5
  )
    return null
  return {
    participants,
    sleepHours: roundTenth(sleepMinutesTotal / participants / 60),
    fatigue: roundTenth(fatigueTotal / participants),
  }
}

// 동의 참여자별 기간 평균의 가상 합계. 개인 응답과 조별·일별 소계는 수집하지 않는다.
const conditionTotals: readonly ConditionAggregate[] = [
  { participants: 28, sleepMinutesTotal: 10584, fatigueTotal: 87 },
  { participants: 31, sleepMinutesTotal: 11346, fatigueTotal: 102 },
]

export const conditionPatterns = conditionTotals.map(publishCondition)
