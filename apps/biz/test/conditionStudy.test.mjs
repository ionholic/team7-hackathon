import test from 'node:test'
import assert from 'node:assert/strict'
import { study } from '../src/conditionStudy.ts'

test('사용 전후 점수 분포와 변화 인원은 같은 가상 표본을 빠짐없이 집계한다', () => {
  for (const month of [4, 5]) {
    const metrics = study(month)
    assert.equal(metrics.length, 3)
    for (const m of metrics) {
      assert.equal(m.size, 50)
      assert.equal(m.improved + m.same + m.lower, m.size)
      assert.equal(m.series.length, 4)
      for (const key of ['before', 'after']) {
        assert.equal(m.bins.reduce((sum, b) => sum + b[key], 0), m.size)
        assert.equal(m[key], Math.round(m.rows.reduce((sum, r) => sum + r[key], 0) * 10 / m.size) / 10)
        assert(m.rows.every((r) => r[key] >= 0 && r[key] <= 100 && !('id' in r)))
      }
    }
  }
})
