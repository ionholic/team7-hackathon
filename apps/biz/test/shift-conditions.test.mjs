import test from 'node:test'
import assert from 'node:assert/strict'
import { dawns } from '../src/focus/forecast.ts'
import { initialPlan, shiftEstimate, shiftTotals, dawnWindow } from '../src/focus/shiftPlan.ts'
import { original, sample } from '../src/focus/estimate.ts'
import raw from '../src/focus/savedForecast.json' with { type: 'json' }
const plan = initialPlan()
const run = (patch = {}, health = null, kind = 'N') =>
  shiftEstimate(kind, plan, { duty: { ...original, ...patch }, health })
test('광양항 예보는 야간 전날 20시부터 익일 08시까지, 주간 당일 08시부터 20시까지', () => {
  const [first, forecast] = dawns(raw, ['2026-12-21', '2026-12-22'], true)
  assert.equal(first.shifts.N, undefined)
  assert.equal(run({ forecast: first }).factors[0].weather, undefined)
  for (const [kind, start] of [
    ['D', 32],
    ['N', 20],
  ]) {
    const result = run({ forecast }, null, kind)
    assert.equal(result.scores.length, 13)
    for (let i = 0; i < 12; i++) {
      const w = result.factors[i].weather
      assert.equal(w.temp, raw.hourly.temperature_2m[start + i])
      assert.equal(w.wind, raw.hourly.wind_speed_10m[start + i])
      assert.equal(w.rain, raw.hourly.precipitation[start + i + 1])
    }
  }
  const copy = structuredClone(raw)
  copy.hourly.temperature_2m[24] = null
  const [missing] = dawns(copy, ['2026-12-22'])
  assert.equal(missing.shifts.N, undefined)
  assert.equal(missing.shifts.D.length, 12)
})
test('수면 일지, 야간 연속 가산, 업무 보정과 휴게 구분', () => {
  const end = (...args) => run(...args).scores.at(-1)
  assert.ok(end({}, sample) > end({}))
  for (const patch of [{ sleep: 420 }, { wakes: 0, awake: 0 }, { onset: 1 }, { awake: 5 }])
    assert.ok(end({}, { ...sample, ...patch }) < end({}, sample))
  assert.equal(run().quality, undefined)
  assert.ok(Math.abs(end({ second: 1 }) - end({}) - 5.5) < 1e-8)
  assert.deepEqual(run({ second: 1 }, null, 'D'), run({}, null, 'D'))
  assert.ok(end({ task: 0 }) < end({ task: 1 }) && end({ task: 1 }) < end({ task: 2 }))
  for (const weather of [0, 2, 3, 4, 5]) assert.ok(end({ weather }) > end({ weather: 1 }))
  const r = run({ task: 2, second: 1, weather: 3 }, sample).factors[plan.pause]
  assert.equal(r.base, -8)
  assert.equal(r.job + r.climate + r.fatigue + r.second, 0)
})
test('지원 대기 시 실작업은 대체 인력에만 배분하고 새벽 비교에도 적용', () => {
  const t = shiftTotals(plan, 3)
  assert.equal(t.work, 0)
  assert.equal(t.wait + t.rest + t.handover, 720)
  assert.equal(
    t.cover,
    plan.demand.reduce((s, n) => s + n, 0),
  )
  assert.equal(dawnWindow(plan, 2, 3).active, 0)
})
