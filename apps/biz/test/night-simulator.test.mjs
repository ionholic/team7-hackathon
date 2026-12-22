import test from 'node:test'
import assert from 'node:assert/strict'
import data from '../src/focus/nightModels.json' with { type: 'json' }
import {
  models,
  original,
  sample,
  dates,
  counts,
  weatherAt,
  population,
  mine,
  sleepQuality,
} from '../src/focus/estimate.ts'

test('집단 추정은 근무·기상 조건에만 반응한다', () => {
  const start = population(original)
  assert.equal(start.load.mean.toFixed(1), '49.0')
  assert.equal(start.fatigue.mean.toFixed(1), '46.1')
  assert.deepEqual(population({ ...original, ...sample }), start)
  assert.deepEqual(weatherAt(original), { temp: 4.1, wind: 2.02, rain: 0 })
  assert.equal(population({ ...original, weather: 3 }).fatigue.mean.toFixed(1), '52.9')
  for (const field of ['sleep', 'wakes', 'short', 'rating', 'reaction', 'signals'])
    assert.ok(!models.group.keys.includes(field) && !models.load.keys.includes(field))
  assert.equal(population({ ...original, hours: 0 }), null)
  assert.equal(population({ ...original, focus: 290 }), null)
  assert.equal(population({ ...original, wait: 150, work: 260 }), null)
  assert.equal(population({ ...original, weather: 99 }), null)
})
test('모든 예보·재분석 조합에서 추정의 범위와 공개 인원을 확인한다', () => {
  for (let weather = 0; weather < dates.length; weather++)
    for (let hours = 1; hours <= 4; hours++)
      for (let task = 0; task < 4; task++)
        for (const pace of [30, 45, 60]) {
          const a = { ...original, weather, hours, task, pace },
            n = counts(a)
          assert.ok(n.task >= 10 && n.weather >= 10)
          for (const m of [...Object.values(population(a)), mine(a, sample)])
            assert.ok(m.lo <= m.mean && m.hi >= m.mean && m.lo >= 0 && m.hi <= 100)
        }
})
test('본인 입력이 바뀌면 개별 예측만 변하고 미입력 검사는 별도 회귀식으로 처리한다', () => {
  const m = mine(original, sample)
  assert.equal(m.mean.toFixed(1), '57.9')
  const no = mine(original, { ...sample, reaction: null })
  assert.notEqual(no.mean, m.mean)
  for (const reaction of [0, 610, NaN]) assert.deepEqual(mine(original, { ...sample, reaction }), no)
  assert.ok(sleepQuality({ ...sample, wakes: 0, awake: 0 }).mean > sleepQuality(sample).mean)
  assert.notEqual(mine(original, { ...sample, rating: 0 }).mean, m.mean)
  assert.notEqual(mine(original, { ...sample, signals: 6 }).mean, m.mean)
  assert.equal(sleepQuality({ ...sample, sleep: 0 }), null)
  assert.equal(sleepQuality({ ...sample, sleep: NaN }), null)
  assert.equal(mine(original, { ...sample, wakes: 0, awake: 11 }), null)
  assert.equal(mine(original, { ...sample, sleep: 90 }), null)
})
test('예측 평가 집합과 검정은 고정된 합성 기록을 사용한다', () => {
  assert.deepEqual(data.counts, { seen_early: 1440, new_early: 360, seen_late: 480, new_late: 120 })
  assert.equal(data.tests.length, 6)
  for (const t of data.tests) assert.ok(t.den === 39 && t.holm >= t.p && t.holm <= 1)
  assert.deepEqual(
    ['hours', 'group', 'private', 'tapped'].map((k) => models[k].metric.new_late.mae.toFixed(1)),
    ['11.1', '9.4', '7.1', '6.8'],
  )
})
