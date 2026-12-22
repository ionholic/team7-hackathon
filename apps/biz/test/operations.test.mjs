import { test } from 'node:test'
import assert from 'node:assert/strict'
import { people, raw, burden, report, records } from '../src/model.ts'
import {
  buildHistory,
  simulate,
  initialDispatch,
  reviseDispatch,
  plannedWork,
  cases,
  coverCrew,
  stamp,
  shiftTable,
  callTable,
  windLog,
  offsetDate,
} from '../src/operations.ts'
import { daySleep, mergedSleep, sleepPlan } from '../src/sleep.ts'

const all = [...raw[4], ...raw[5]]
const history = buildHistory(all)
test('61개 야간조 날짜, 366개 근무와 182개 항차의 양방향 연결', () => {
  const byId = new Map(history.calls.map((c) => [c.id, c]))
  assert.equal(byId.size, 182)
  assert.equal(new Set(history.calls.map((c) => c.code)).size, 10)
  assert.equal(history.shifts.length, 366)
  assert.equal(shiftTable(history).length, 367)
  assert.equal(callTable(history).length, 183)
  for (const { e, first, last, date, wait, rest } of history.shifts) {
    assert.equal(byId.get(first).date, date)
    assert.equal(byId.get(last).date, date)
    assert.notEqual(first, last)
    const over = Math.max(0, byId.get(last).arrival - byId.get(last).eta - 30)
    assert.equal(e.first + e.last + wait + rest, 660 + over)
    assert(wait >= 0 && rest >= 0)
    assert(byId.get(first).finish >= 1140 + e.first)
    assert.equal(byId.get(last).finish, 1800 + over)
  }
  for (const c of history.calls) {
    assert.equal(history.shifts.filter((x) => x.first === c.id || x.last === c.id).length, c.count)
    assert(c.arrival < c.berth && c.berth <= c.start && c.start < c.finish && c.finish < c.departure)
    for (const b of history.calls) {
      if (c === b || (b.code !== c.code && b.berthName !== c.berthName)) continue
      assert(
        stamp(c.date, c.departure) <= stamp(b.date, b.berth) ||
          stamp(b.date, b.departure) <= stamp(c.date, c.berth),
      )
    }
  }
})
test('쉼표와 비즈가 같은 맑음 조건으로 출발하고 이전 배정을 이월하지 않는다', () => {
  const base = initialDispatch()
  assert.deepEqual(base, { version: 1, conditions: cases['정상 입항'], seen: false, requested: false })
  const r = simulate(base.conditions)
  assert.deepEqual([r.work, r.end, r.rest, r.active, r.waiting], [29, 1800, 60, 480, 120])
})
test('김민수 4월 2일 월간 사례와 강풍 재확인 조건 일치, 대기만 별도로 가중', () => {
  const base = reviseDispatch(initialDispatch(), cases['강풍·재확인'])
  const r = simulate(base.conditions)
  assert.equal(r.work, burden(windLog))
  assert.equal(plannedWork, burden(windLog, true))
  assert.deepEqual([r.work, r.load, r.active, r.waiting, r.rest], [34, 35, 480, 120, 60])
  assert.deepEqual([r.calls[0].eta, r.calls[1].eta, r.end], [1020, 1500, 1800])
  assert.deepEqual(Object.keys(base).sort(), ['conditions', 'requested', 'seen', 'version'])
  const assigned = all.filter((e) => e.day === 2 && e.month === 4).map((e) => e.staff)
  assert.equal(coverCrew.length, 11)
  assert(coverCrew.every((p) => p.team === 'A' && !assigned.includes(p.id)))
})
test('날씨나 메모를 바꿔도 자동 가산 없음, 강도 정정으로 과거 날씨가 바뀌지 않음', () => {
  const calm = cases['정상 입항']
  for (const sky of ['wind', 'rain', 'clear']) assert.equal(simulate({ ...calm, sky }).work, 29)
  const edited = records(
    4,
    Object.fromEntries(raw[4].map((e) => [e.id, { actual: 5, first: e.first, memo: '보정' }])),
  )
  const skies = (h) => buildHistory(h).shifts.map((s) => s.sky)
  assert.deepEqual(skies(raw[4]), skies(edited))
  assert.deepEqual(report(4, raw[4]), report(4, edited))
})
test('입항·현장 조건 1,404가지 조합의 시간 보존과 중복 계산 방지', () => {
  let count = 0
  for (const sky of ['clear', 'wind', 'rain'])
    for (const recheck of [false, true])
      for (const shortage of [false, true])
        for (let first = 240; first <= 360; first += 15)
          for (let slip = 0; slip <= 180; slip += 15) {
            const r = simulate({ sky, recheck, shortage, first, slip })
            assert.equal(r.duty, r.active + r.waiting + r.rest)
            assert.equal(
              r.duty,
              r.parts.reduce((s, p) => s + p.end - p.start, 0),
            )
            assert(
              r.parts.every((p, i) => p.start === (i ? r.parts[i - 1].end : 1140) && p.end > p.start),
            )
            assert.equal(r.end, 1800 + Math.max(0, slip - 30))
            assert.equal(r.work, (first * (recheck ? 5 : 4)) / 60 + 9)
            assert.equal(r.load, r.work + r.waiting / 120)
            count++
          }
  assert.equal(count, 1404)
})
test('교대자 배정은 휴게만 복원하고 퇴근과 실제 검수는 유지', () => {
  const s = cases['휴게 공백']
  const r = simulate(s),
    relieved = simulate(s, coverCrew[0].id)
  assert.equal(r.end, relieved.end)
  assert.equal(r.work, relieved.work)
  assert.equal(relieved.rest - r.rest, 60)
  assert.equal(r.waiting - relieved.waiting, 60)
  assert.equal(r.load - relieved.load, 0.5)
  assert.deepEqual(sleepPlan(r.end), { start: 1950, end: 2370 })
})
test('기기 50개 · 3,050일 · 수면은 전날 실제 야간 근무와 겹치지 않고 월말을 넘김', () => {
  const occupied = new Map(history.shifts.map((s) => [s.e.id, s.end - 1440]))
  let total = 0
  for (const p of people)
    for (let d = '2026-04-01'; d <= '2026-05-31'; d = offsetDate(d, 1)) {
      const blocks = daySleep(p.id, d)
      const sum = mergedSleep(blocks)
      assert.equal(blocks.length, sum.blocks.length)
      assert(sum.minutes > 0 && sum.minutes <= 540)
      const end = occupied.get(offsetDate(d, -1) + '_' + p.id)
      if (end) assert(blocks[0].start >= end)
      for (const b of blocks) {
        assert.equal(
          Date.parse(stamp(d, b.end)) - Date.parse(stamp(d, b.start)),
          (b.end - b.start) * 60000,
        )
        total++
      }
    }
  assert.equal(total, 3815)
  const anchor = mergedSleep(daySleep('GM001', '2026-04-02'))
  assert.equal(anchor.minutes, 300)
  assert.equal(anchor.longest, 180)
  assert.equal(
    mergedSleep([
      { start: 480, end: 660 },
      { start: 600, end: 960 },
    ]).minutes,
    480,
  )
})

test('새 조건을 전달하면 이전 요청과 지원자, 수신 확인은 이월하지 않는다', () => {
  for (const cover of [undefined, coverCrew[0].id]) {
    const previous = {
      ...initialDispatch(),
      conditions: cases['휴게 공백'],
      version: 3,
      requested: true,
      seen: true,
      cover,
    }
    const next = reviseDispatch(previous, cases['정상 입항'])
    assert.deepEqual(next, { version: 4, conditions: cases['정상 입항'], requested: false, seen: false })
    assert.equal(previous.cover, cover)
    assert.equal(previous.requested, true)
  }
})
