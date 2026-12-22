import test from 'node:test'
import assert from 'node:assert/strict'
import { groups, duty, groupOn, isSupport } from '../src/rotation.ts'
import { empty, upgradeCrews, raw, people } from '../src/model.ts'
import { shift, workers } from '../src/roster.ts'
import { offsetDate } from '../src/operations.ts'

test('3주 반복 · 주 5회 출근과 야간 후 휴식, 지원조를 제외해도 매일 두 교대 운영', () => {
  const dates = Array.from({ length: 21 }, (_, i) => offsetDate('2026-12-21', i))
  for (const g of groups) {
    const shifts = dates.map((d) => duty(d, g))
    assert.deepEqual(
      ['D', 'N', 'OFF'].map((k) => shifts.filter((t) => t === k).length),
      [8, 7, 6],
    )
    for (const start of [0, 7, 14])
      assert.equal(shifts.slice(start, start + 7).filter((k) => k === 'OFF').length, 2)
    assert.equal(dates.filter((d) => isSupport(d, g)).length, 1)
    for (const d of dates) {
      if (duty(d, g) === 'N') assert.notEqual(duty(offsetDate(d, 1), g), 'D')
      assert.equal(duty(d, g), duty(offsetDate(d, 21), g))
    }
  }
  for (const d of dates)
    for (const k of ['D', 'N'])
      assert.deepEqual(
        groups.filter((g) => duty(d, g) === k && !isSupport(d, g)),
        [groupOn(d, k)],
      )
  const n = shift({}, dates[0], workers[0])
  assert.deepEqual([n.start, n.end, n.endDate], ['19:00', '06:00', dates[1]])
  assert.match(n.rest.startAt, /2026-12-22T02:00/)
  for (const e of [...raw[4], ...raw[5]])
    assert.equal(people.find((p) => p.id === e.staff).team, groupOn(e.id.slice(0, 10), 'N'))
})
test('이전 기본 배정만 전환하고 사용자 일정과 승인 이력을 보존', () => {
  const v = empty()
  delete v.threeCrews
  const job = v.plans[5][0]
  v.plans[5][0] = { ...job, team: 'E', crew: people.slice(40, 40 + job.need).map((p) => p.id) }
  v.plans[5][1].vessel = '직접 입력'
  const next = upgradeCrews(v)
  assert.deepEqual(next.plans[5][0], job)
  assert.equal(next.plans[5][1].vessel, '직접 입력')
  assert.equal(next.decisions, v.decisions)
  assert.equal(next, upgradeCrews(next))
})
