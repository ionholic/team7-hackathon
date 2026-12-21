import assert from 'node:assert/strict'
import test from 'node:test'
import {
  completedNights,
  conditionPatterns,
  leadTime,
  operationalPatterns,
  periods,
  publishCondition,
} from '../src/focus/patterns.ts'

test('같은 기간을 비교하며 다음날 종료 전인 야간도 완료 근무에서 제외한다', () => {
  assert.deepEqual(
    periods.map(({ from, through }) => [from, through]),
    [
      ['2026-11-01', '2026-11-20'],
      ['2026-12-01', '2026-12-20'],
    ],
  )
  const including21st = { ...periods[1], through: '2026-12-21' }
  assert.equal(completedNights(including21st, 'A'), 6)
  assert.equal(completedNights(including21st, 'A', Date.parse('2026-12-22T08:00:00+09:00')), 7)
})

test('조별 비율 분모는 교대 수도 항차 수도 아닌 완료한 인원별 근무 횟수다', () => {
  assert.deepEqual(
    operationalPatterns.map(({ group, previous, current }) => [
      group,
      previous.shifts,
      current.shifts,
      previous.intensive,
      current.intensive,
    ]),
    [
      ['A', 102, 102, 32, 55],
      ['B', 136, 136, 52, 49],
      ['C', 96, 96, 35, 34],
    ],
  )
  assert.equal(operationalPatterns[0].change, 22.5)
  assert.deepEqual(leadTime, [
    { work: 197, waiting: 157 },
    { work: 252, waiting: 118 },
  ])
})

test('동의 참여자 집계는 10명부터 공개하고 소수 응답을 역산할 수 있으면 숨긴다', () => {
  const sample = { participants: 10, sleepMinutesTotal: 3600, fatigueTotal: 28 }
  assert.equal(publishCondition({ ...sample, participants: 9 }), null)
  assert.equal(publishCondition({ ...sample, reverseInferenceRisk: true }), null)
  assert.equal(publishCondition({ ...sample, fatigueTotal: 51 }), null)
  assert.deepEqual(publishCondition(sample), { participants: 10, sleepHours: 6.0, fatigue: 2.8 })
  assert.deepEqual(conditionPatterns.map(Object.keys), [
    ['participants', 'sleepHours', 'fatigue'],
    ['participants', 'sleepHours', 'fatigue'],
  ])
})
