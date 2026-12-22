import test from 'node:test'
import assert from 'node:assert/strict'
import { initialPlan, shiftTotals, fatigueSeries, dawnWindow } from '../src/focus/shiftPlan.ts'
import { pauseLabel } from '../src/roster.ts'

test('주야간 교대 경계와 자정 이후 표기', () => {
  assert.equal(pauseLabel('D', 11), '19:00–20:00')
  assert.equal(pauseLabel('N', 4), '익일 00:00–01:00')
  assert.equal(pauseLabel('N', 11), '익일 07:00–08:00')
})
test('휴게와 인계 중 대체 작업은 본인 시간에서 제외하고 총 필요량은 보존한다', () => {
  for (const pause of [5, 6, 7, 8])
    for (const handover of [0, 15, 30])
      for (const n of [0, 15, 30, 45, 60]) {
        const t = shiftTotals({ ...initialPlan(), pause, handover, demand: Array(12).fill(n) })
        assert.equal(t.work + t.wait + t.rest + t.handover, 720)
        assert.equal(t.work + t.cover, n * 12)
        assert.equal(t.cover, n + Math.max(0, n + handover - 60))
        assert.equal(t.rows[pause].wait, 0)
        assert.equal(t.rows[pause].work, 0)
      }
  assert.equal(shiftTotals(initialPlan()).cover, 0)
})
test('시작과 12개 종료 시각, 자정부터 06시까지의 가산과 휴게', () => {
  const plan = { ...initialPlan(), demand: Array(12).fill(60) }
  const day = fatigueSeries('D', plan),
    night = fatigueSeries('N', plan)
  assert.equal(day.length, 13)
  assert.deepEqual(day.slice(0, 5), [20, 25, 30, 35, 40])
  assert.deepEqual(night.slice(0, 5), day.slice(0, 5))
  assert.deepEqual(night.slice(5), [47, 54, 46, 53, 60, 67, 72, 76.5])
  assert.equal(day[12], 66.5)
  assert.equal(fatigueSeries('N', { ...plan, handover: 0 })[12], 77)
  assert.equal(fatigueSeries('N', { ...plan, startFatigue: 100 })[7], 92)
  assert.equal(fatigueSeries('D', { ...plan, startFatigue: 0, demand: Array(12).fill(0) })[7], 0)
})
test('대체 작업은 제외하고 수정을 한 시각 이후만 갱신', () => {
  const plan = initialPlan()
  const before = fatigueSeries('N', plan)
  plan.demand[plan.pause] = 60
  assert.deepEqual(fatigueSeries('N', plan), before)
  plan.demand[8] = 60
  const after = fatigueSeries('N', plan)
  assert.deepEqual(before.slice(0, 9), after.slice(0, 9))
  assert.equal(after[12], before[12] + 1)
})
test('새벽 연동은 개인 작업량만 사용하고 미지원 조건에 점수를 만들지 않는다', () => {
  const plan = initialPlan()
  assert.deepEqual(dawnWindow(plan, 2), { active: 90, pace: 45, reason: null })
  assert.ok(dawnWindow(plan, 3).reason)
  assert.ok(dawnWindow(plan, 4).reason)
  assert.ok(dawnWindow({ ...plan, pause: 8 }, 1).reason)
  assert.deepEqual(dawnWindow({ ...plan, demand: Array(12).fill(0) }, 1), {
    active: 0,
    pace: 0,
    reason: null,
  })
})
