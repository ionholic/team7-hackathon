import test from 'node:test'
import assert from 'node:assert/strict'
import {
  changedFields,
  personalExample,
  difference,
  example,
  minutes,
  points,
  readCase,
  withDuty,
  withHealth,
} from '../src/focus/compare.ts'
import { dates, tasks } from '../src/focus/estimate.ts'

test('비교 예시는 날씨, 길이, 배정 중 하나만 바꾸며 점수 차이는 표시 기준으로 대칭이다', () => {
  const answers = [
    ['날씨', '46.1', '52.9', 6.8],
    ['종료 시각', '52.9', '64.6', 11.7],
    ['업무', '52.9', '30.0', -22.9],
  ]
  for (const [i, [what, a, b, gap]] of answers.entries()) {
    const { ref, now } = example(i, false)
    assert.deepEqual(changedFields(ref, now), [what])
    const first = readCase(ref).fatigue.mean,
      second = readCase(now).fatigue.mean
    assert.equal(points(first), a)
    assert.equal(points(second), b)
    assert.equal(difference(second, first), gap)
    assert.equal(difference(first, second), -gap)
    assert.equal(difference(first, first), 0)
    assert.equal(readCase(now).quality, null)
  }
})
test('선택 가능한 업무, 기상, 종료 시간, 실작업 비중의 모든 조합에서 점수와 평균 구간이 일치한다', () => {
  let n = 0
  for (const personal of [true, false])
    for (const task of tasks.keys())
      for (const weather of dates.keys())
        for (const hours of [1, 2, 3, 4])
          for (const pace of task === 3 ? [60] : [30, 45, 60]) {
            const { now } = example(0, personal)
            const view = readCase(withDuty(now, { task, weather, hours, pace }))
            assert.ok(view)
            for (const result of [view.load, view.fatigue, ...(personal ? [view.quality] : [])]) {
              assert.ok(
                result.lo >= 0 &&
                  result.lo <= result.mean &&
                  result.mean <= result.hi &&
                  result.hi <= 100,
              )
            }
            n++
          }
  assert.equal(n, 480)
})
test('대기와 실작업을 함께 조정해도 기준을 변경하지 않고 집중 검수는 실작업 안에 있다', () => {
  const { now } = example(0, false)
  const pin = withDuty(now, { wait: 0, work: 300, focus: 295 })
  const more = withDuty(pin, { wait: 150 })
  assert.equal(pin.duty.work, 300)
  assert.equal(pin.duty.focus, 295)
  assert.equal(more.duty.work, 160)
  assert.equal(more.duty.focus, 160)
  assert.equal(more.duty.work + more.duty.wait, 310)
  assert.ok(readCase(more))
  assert.deepEqual(changedFields(pin, more), ['이전 근무'])
  assert.equal(minutes(0), '0분')
  assert.equal(minutes(330), '5시간 30분')
})
test('중간 각성, 검사 생략과 개인 수면 변경은 집단 입력 및 기준에 섞이지 않는다', () => {
  const admin = example(1, false).now
  assert.equal(withHealth(admin, { sleep: 200 }).health, null)
  const { now } = example(1, true)
  const better = withHealth(now, { sleep: 435, wakes: 0, reaction: null })
  assert.equal(better.health.awake, 0)
  assert.equal(now.health.sleep, 330)
  assert.deepEqual(readCase(better).load, readCase(admin).load)
  assert.equal(readCase(admin).quality, null)
  assert.notEqual(readCase(better).fatigue.mean, readCase(now).fatigue.mean)
  assert.ok(readCase(better).quality.mean > readCase(now).quality.mean)
  assert.equal(withHealth(better, { wakes: 3 }).health.awake, 3)
  assert.deepEqual(changedFields(now, better), ['수면', '자가 점검'])
  assert.equal(readCase(withHealth(now, { sleep: 0 })), null)
})

test('개인 예시는 관리자가 선택한 시각과 날씨를 유지하며 지정된 개인 항목만 바꾼다', () => {
  const { now } = example(1, false)
  for (const i of [null, 0, 1, 2]) {
    const personal = personalExample(now.duty, i)
    assert.deepEqual(personal.ref.duty, now.duty)
    assert.deepEqual(personal.now.duty, now.duty)
    assert.deepEqual(
      changedFields(personal.ref, personal.now),
      i === null ? [] : [i === 2 ? '자가 점검' : '수면'],
    )
    assert.ok(readCase(personal.now))
    if (i === 0) assert.equal(personal.now.health.sleep - personal.ref.health.sleep, 60)
    if (i === 1) assert.equal(personal.now.health.wakes + personal.now.health.awake, 0)
    if (i === 2) assert.equal(personal.now.health.reaction, null)
  }
  assert.equal(now.health, null)
})
