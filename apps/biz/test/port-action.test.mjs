import { test } from 'node:test'
import assert from 'node:assert/strict'
import { estimate, countLabel, rateLabel, rangeLabel, watchInfo, hr } from '../src/portBoard.ts'
import { change, workers } from '../src/roster.ts'
import { overview, durationOf, supportPool, supportStep } from '../src/rosterSupport.ts'
import { pairedSummary, createStudy } from '../scripts/generate-shift-study.mjs'
const date = '2026-12-22',
  at = Date.parse(date + 'T20:00+09:00')
const time = (h) => new Date(at + h * hr).toISOString()
const call = (a, b, boxes = 0) => ({ eta: time(a), etd: time(b), boxes })
const hours = Array.from({ length: 13 }, (_, i) => ({
  at: at + i * hr,
  temp: 7,
  wind: 2,
  rain: 0,
  vis: i >= 4 && i < 8 ? 500 : 10000,
}))
const night = (ships) => estimate(ships, hours, date, 'N')
const s = night([call(0, 8), call(0, 11), call(0, 1), call(2.5, 8)])
const info = watchInfo(s, date, time(0))
const a = workers[0],
  c = workers[3]
const assign = { kind: 'assign', verified: true, supportId: workers[12].id }
const send = (roster, step, p = a) => supportStep(roster, date, p.id, step)
const pending = send({}, assign)
const seen = change(pending, date, a.id, { kind: '확인' })
test('끊긴 최대 구간은 긴 순, 길이가 같으면 시작 순으로 모두 표시하고 자정을 넘긴다', () => {
  assert.deepEqual(s.peaks.map(rangeLabel), ['23:00–04:00', '20:00–21:00'])
  assert.deepEqual(s.weatherPeriods.map(rangeLabel), ['00:00–04:00'])
  assert.deepEqual(night([call(0, 1), call(2, 3)]).peaks.map(rangeLabel), ['20:00–21:00', '22:00–23:00'])
  assert.deepEqual(night([]).peaks, [])
  assert.deepEqual(night([{ eta: time(2) }, call(2, 6)]).peaks, [])
})
test('1~2척 및 50·90개 경계에서 등급과 표시가 어긋나지 않는다', () => {
  const n = night([call(0, 3), call(4.5, 10), call(8, 10)])
  assert.equal(n.grade, '낮음')
  assert.equal(countLabel(n.avg), '0.95척')
  assert.match(n.gradeBasis, /1척 미만.*시간만/)
  assert.equal(countLabel(1.999), '2척 미만')
  assert.equal(rateLabel(50.001), '50개 초과')
  assert.equal(rateLabel(90.01), '90개 초과')
  assert.equal(night([call(-1, 10)]).grade, '보통')
  assert.equal(night([call(-1, 10), call(-1, 10)]).grade, '높음')
  assert.equal(night([call(0, 1, 1081)]).grade, '높음')
})
test('지원자 자격 확인, 같은 조, 지원 역할과 시간대 중복을 확인한다', () => {
  const empty = {}
  for (const x of [
    { ...assign, verified: false },
    { ...assign, supportId: a.id },
    { ...assign, supportId: workers[29].id },
  ])
    assert.equal(send(empty, x), empty)
  assert.equal(send(pending, assign, c), pending)
  assert.equal(supportPool(pending, date, c).length, 4)
  assert.notEqual(send(pending, assign, workers[1]), pending)
  assert.equal(change(pending, date, a.id, { kind: '변경', to: 5 }), pending)
  assert.equal(send(pending, { kind: 'return', start: '02:15', end: '03:00' }), pending)
  assert.equal(overview(pending, date, 'A', info).unconfirmed.length, 1)
})
test('수신 후에만 인계와 복귀를 저장하고 부족 시간을 구한다', () => {
  assert.equal(overview(seen, date, 'A', info).waiting.length, 1)
  for (const [start, end] of [
    ['01:50', '02:00'],
    ['02:10', '02:09'],
    ['02:10', '03:01'],
    ['', ''],
    ['02:12', '02:12'],
  ])
    assert.equal(send(seen, { kind: 'return', start, end }), seen)
  const done = send(seen, { kind: 'return', start: '02:15', end: '03:00' })
  const v = overview(done, date, 'A', info)
  assert.equal(v.short[0].minutes, 45)
  assert.equal(v.gaps.length, 11)
  assert.equal(v.done.length, 1)
  assert.equal(send(done, { kind: 'skip', reason: '호출 업무 지속' }), done)
  assert.equal(send(done, { kind: 'clear' })[date + '_' + a.id].cover, undefined)
  assert.equal(
    overview(send(seen, { kind: 'return', start: '02:00', end: '03:00' }), date, 'A', info).short.length,
    0,
  )
})
test('미확인과 미실시를 구분하고 근무조와 날짜별로 기록을 분리한다', () => {
  const empty = {}
  assert.equal(durationOf(), null)
  assert.equal(send(empty, { kind: 'skip', reason: '기록 없음' }), empty)
  const skipped = send(empty, { kind: 'skip', reason: '호출 업무 지속' })
  assert.equal(overview(skipped, date, 'A').short[0].minutes, 0)
  assert.equal(overview(skipped, date, 'B').done.length, 0)
  assert.equal(overview(skipped, '2026-12-23', 'A').done.length, 0)
})
test('동일 참여자별 평균은 전체 표본을 반복해도 같고 소수 집단에 대해서는 제공하지 않는다', () => {
  const rows = createStudy(),
    m = pairedSummary(rows)
  assert.equal(m.people, 37)
  assert.deepEqual(
    m.groups.map((g) => [g.count, g.burden, g.delta]),
    [
      [58, 29.3, 0.7],
      [66, 24.4, 0.5],
    ],
  )
  assert.equal(pairedSummary(rows.slice(0, 8)), null)
  const more = rows.filter((x) => x.entry.staff === rows[0].entry.staff)
  assert.deepEqual(
    pairedSummary([...rows, ...more]).groups.map((x) => x.delta),
    m.groups.map((x) => x.delta),
  )
})
