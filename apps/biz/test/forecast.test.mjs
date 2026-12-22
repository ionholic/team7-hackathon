import test from 'node:test'
import assert from 'node:assert/strict'
import { dawns, upcoming, support } from '../src/focus/forecast.ts'
import raw from '../src/focus/savedForecast.json' with { type: 'json' }
import { original, population, counts, weatherAt } from '../src/focus/estimate.ts'
import { changedFields } from '../src/focus/compare.ts'
import bundle from '../src/focus/nightModels.json' with { type: 'json' }
test('한국 시각 기준 다음 7일과 연도 경계', () => {
  const dates = upcoming(Date.parse('2026-12-30T15:00Z'))
  assert.equal(dates.length, 7)
  assert.equal(dates[0], '2027-01-01')
  assert.equal(dates[6], '2027-01-07')
})
test('학습 인원과 구간 평균은 기존 모형과 일치한다', () => {
  for (const [date, rows] of Object.entries(bundle.weather))
    assert.deepEqual(rows.map(support), bundle.weatherSupport[date])
  const [forecast] = dawns(raw, ['2026-12-22'])
  for (const hours of [1, 2, 3, 4]) {
    const a = { ...original, hours }
    assert.deepEqual(population({ ...a, forecast }), population(a))
    assert.deepEqual(counts({ ...a, forecast }), counts(a))
  }
})
test('강수 구간, 누락, 표본 부족, 날짜 비교', () => {
  const copy = structuredClone(raw)
  const i = copy.hourly.time.indexOf('2026-12-22T05:00')
  copy.hourly.precipitation[i] = 100
  const [forecast, second] = dawns(copy, ['2026-12-22', '2026-12-23'])
  const duty = { ...original, forecast }
  assert.equal(weatherAt({ ...duty, hours: 1 }).rain, 100)
  assert.equal(population(duty), null)
  assert.deepEqual(changedFields({ duty }, { duty: { ...duty, forecast: second } }), ['날씨'])
  copy.hourly.precipitation[i] = null
  assert.equal(dawns(copy, ['2026-12-22']).length, 0)
  copy.hourly_units.wind_speed_10m = 'km/h'
  assert.throws(() => dawns(copy, []))
})
