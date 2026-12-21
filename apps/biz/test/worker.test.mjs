import test from 'node:test'
import assert from 'node:assert/strict'
import { isPersonal, samplePersonal, sleepStore, sleepWeek } from '../src/sleep.ts'
import { cases, initialDispatch, simulate } from '../src/operations.ts'
import { workerShiftFacts } from '../src/workerFacts.ts'

test('v1 수면 기록과 빈 배열을 그대로 읽고 잘못된 0시간 표시는 거른다', () => {
  assert.equal(sleepStore, 'swimpyo.personal.GM001.20260402.v1')
  const diary = { before: 1, after: 4, sleep: [{ start: -90, end: 120 }] }
  assert.ok(isPersonal(diary))
  assert.equal(sleepWeek(diary).minutes, 210)
  assert.ok(isPersonal({ ...diary, sleep: [] }))
  assert.ok(isPersonal({ ...diary, sleep: [], noSleep: true }))
  for (const invalid of [
    null,
    {},
    { ...diary, noSleep: true },
    { ...diary, sleep: [], noSleep: 'false' },
    { ...diary, before: 0 },
    { ...diary, after: 5.5 },
    { ...diary, sleep: [null] },
    { ...diary, sleep: [{ start: 500, end: 490 }] },
  ])
    assert.equal(isPersonal(invalid), false)
})

test('다른 6일의 합계가 42시간일 때 미기록은 6일 평균 7시간, 밤샘은 7일 평균 6시간', () => {
  const diary = samplePersonal()
  const original = sleepWeek(diary)
  assert.deepEqual([original.minutes, original.count, original.mean], [300, 7, 403])
  for (const noSleep of [undefined, false, true]) {
    const saved = JSON.parse(JSON.stringify({ ...diary, sleep: [], noSleep }))
    assert.ok(isPersonal(saved))
    const week = sleepWeek(saved)
    assert.deepEqual(
      [week.minutes, week.days[3], week.count, week.mean],
      noSleep ? [0, 0, 7, 360] : [null, null, 6, 420],
    )
  }
})

test('근로자에게는 퇴근 변화, 휴게 지원 상태, 첫 검수 강도만 설명한다', () => {
  function facts(conditions, requested = false, cover) {
    const live = { ...initialDispatch(), conditions, requested, cover }
    const result = workerShiftFacts(simulate(conditions, cover), live)
    assert.doesNotMatch(Object.values(result).join(' '), /[%％]|점\s*·\s*시간/)
    return result
  }
  assert.deepEqual(facts(cases['정상 입항']), {
    finish: '예정대로 06:00',
    rest: '02:00–03:00 · 1시간 확보',
    first: '4점 · 일반 검수',
  })
  const delayed = facts(cases['입항 90분 지연'])
  assert.equal(delayed.finish, '예정 06:00 → 07:00 · 1시간 늦어짐')
  assert.equal(delayed.first, '5점 · 표식 재확인')
  for (const first of [240, 300]) {
    const result = facts({ ...cases['정상 입항'], first, slip: 180 })
    assert.equal(result.finish, '예정 06:00 → 08:30 · 2시간 30분 늦어짐')
  }
  const gap = cases['휴게 공백']
  assert.equal(facts(gap).rest, '02:00–03:00 · 확보 못 함')
  assert.equal(facts(gap, true).rest, '02:00–03:00 · 지원 요청 중')
  assert.equal(facts(gap, true, 'GM007').rest, '02:00–03:00 · 1시간 확보')
})
