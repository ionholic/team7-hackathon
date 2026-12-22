import test from 'node:test'
import assert from 'node:assert/strict'
import { initialPlan, shiftTotals } from '../src/focus/shiftPlan.ts'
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
        const t = shiftTotals({ pause, handover, demand: Array(12).fill(n) })
        assert.equal(t.work + t.wait + t.rest + t.handover, 720)
        assert.equal(t.work + t.cover, n * 12)
        assert.equal(t.cover, n + Math.max(0, n + handover - 60))
        assert.equal(t.rows[pause].wait, 0)
        assert.equal(t.rows[pause].work, 0)
      }
  assert.equal(shiftTotals(initialPlan()).cover, 0)
})
