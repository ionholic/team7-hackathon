import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { arrivals, evidence } from '../src/flow/observed.ts'
import { series, runNight, betweenInspections, classify, stamp } from '../src/flow/night.ts'
import { tables, csv, sensitivity } from '../src/flow/tables.ts'

test('입항 원표본과 신규 입항 없는 날을 보존한다', () => {
  assert.equal(evidence.arrivals, 1196)
  assert.deepEqual(evidence.counts, { 0: 407, 1: 242, 2: 71, 3: 8, 4: 2 })
  assert.equal(arrivals.length, 61)
  assert.deepEqual(
    [0, 1, 2, 3].map((n) => arrivals.filter((x) => x.length === n).length),
    [35, 20, 5, 1],
  )
  assert.deepEqual(arrivals[6], [120, 126])
  assert.deepEqual(arrivals[16], [305, 342, 600])
  for (const x of series())
    assert.deepEqual(
      x.ships.filter(s=>!s.prior).map((s) => s.arrival),
      arrivals[x.n - 1],
    )
  assert.equal(stamp(300), '익일 00:00')
  assert.throws(() => runNight(62))
})
test('시각 이동과 지원 조건 29,280개 조합에서 시간 보존, 착수 순서, 업무 중복을 검증한다', () => {
  let checked = 0
  for (const shift of [0, 60, 120])
    for (const sky of [0, 1, 2, 3, 4])
      for (const extra of [0, 30, 45, 90])
        for (let i = 0; i < 8; i++) {
          for (const x of series({
            shift,
            sky,
            extra,
            early: !!(i & 1),
            split: !!(i & 2),
            relief: !!(i & 4),
          })) {
            checked++
            assert.equal(x.end, x.active + x.watch + x.free + x.idle)
            assert.equal(x.end, x.overtime + 660)
            assert.equal(x.sleep, x.end + 90)
            assert.equal(x.opportunity + x.overtime, 600)
            assert.ok(x.high <= x.inspect)
            let last = 0,
              continuous = 0,
              maximum = 0
            for (const b of x.blocks) {
              assert.equal(b.a, last)
              assert.ok(b.b > b.a)
              last = b.b
              continuous = b.kind === 'free' ? continuous + b.b - b.a : 0
              maximum = Math.max(maximum, continuous)
            }
            assert.equal(last, x.end)
            assert.equal(maximum, x.best)
            assert.equal(
              x.inspect,
              x.mine.reduce((s, t) => s + t.work, 0),
            )
            assert.ok(x.tasks.filter((t) => t.backup).length <= 1)
            assert.ok(x.tasks.filter((t) => t.handover).every((t) => t.start >= x.end))
            for (const t of x.tasks) {
              assert.ok(t.ship.arrival < t.ship.berth && t.ship.berth < t.ready)
              assert.ok(t.ready <= t.start && t.start < t.finish && t.finish + t.close < t.ship.depart)
            }
            for (const g of betweenInspections(x)) {
              assert.equal(g.span, g.duty + g.desk+g.idle+g.check + g.watch + g.free)
              assert.ok(g.best <= g.free)
            }
          }
        }
  assert.equal(checked, 29280)
})
test('길어 보이는 검수 간격에서 즉시 대기와 실제 업무를 분리한다', () => {
  const x = runNight(10)
  assert.deepEqual(betweenInspections(x), [
    {
      a: 188,
      b: 401,
      from: 'A',
      to: 'A',
      span: 213,
      duty: 33, desk:0,idle:0,
      check: 10,
      watch: 142,
      free: 28,
      best: 28,
    },
  ])
  assert.equal(x.free, 54)
  const radio = runNight(10, { relief: true })
  assert.equal(radio.best, 75)
  assert.equal(radio.active, x.active)
  assert.equal(radio.free - x.free, 80)
  assert.equal(runNight(10, { early: true }).best, 95)
  assert.equal(runNight(1).status, '분할만 가능')
  assert.equal(runNight(7).best, 158)
  assert.equal(runNight(13, { relief: true }).best, 0)
  assert.equal(runNight(13, { split: true }).overtime, 31)
  assert.equal(runNight(13).overtime, 101)
  assert.equal(runNight(17).tasks.filter((t) => t.handover).length, 1)
  assert.equal(runNight(17, { shift: 60 }).overtime, 99)
})
test('시연 기준은 근무 시간이나 실제 사용 기록을 바꾸지 않는다', () => {
  assert.equal(classify(60, 60, 60), '연속 가능')
  assert.equal(classify(60, 59, 60), '분할만 가능')
  assert.equal(classify(59, 59, 60), '총량 부족')
  assert.equal(classify(0, 0, 60), '이탈 여지 없음')
  assert.deepEqual(
    [30, 60, 90].map((target) => series({ target }).filter((r) => r.best >= target).length),
    [53, 33, 16],
  )
  assert.deepEqual(
    series({ target: 30 }).map((r) => r.blocks),
    series({ target: 90 }).map((r) => r.blocks),
  )
})
test('지원은 응답 의무만 해제하고 검수와 퇴근을 유지한다', () => {
  for (const r of series())
    for (const opts of [{ early: true }, { relief: true }, { relief: true, early: true }]) {
      const x = runNight(r.n, opts)
      assert.equal(x.check, r.check)
      assert.equal(x.end, r.end)
      assert.equal(x.active, r.active)
      assert.ok(x.free >= r.free && x.best >= r.best)
      if (!opts.early) assert.ok(x.free - r.free <= 90)
    }
})
test('날짜를 넘긴 가상 선박과 개인 구간이 내보내기 표와 같다', () => {
  const all = tables()
  assert.equal(all.선박.length, 86)
  assert.equal(all.배정.length, 112)
  assert.equal(all.개인시간표.length, 722)
  assert.ok(all.야간근무.slice(1).every((row) => row[14] === '미확인'))
  assert.equal(all.선박[3][3], '2025-04-02 05:20')
  for (const [name, rows] of Object.entries({ ...all, 조건비교: sensitivity() })) {
    assert.equal(
      csv(rows),
      readFileSync(new URL('../fixtures/flow/' + name + '.csv', import.meta.url), 'utf8'),
    )
  }
})
