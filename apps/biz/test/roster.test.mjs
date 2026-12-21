import test from 'node:test'
import assert from 'node:assert/strict'
import {
  groups,
  workers,
  monthDates,
  duty,
  totals,
  myId,
  rosterMonths,
  member,
  record,
  change,
  shift,
  members,
  available,
  packageForCoach,
  personalSheet,
  rosterSheet,
  nextWork,
  referenceDay,
} from '../src/roster.ts'
import { candidates, coverOptions, raw, schedule } from '../src/model.ts'
import { toCoach, previewCoachImport } from '../integration/condition-coach.mjs'

const date = referenceDay,
  p = member(myId)
test('첨부한 12월 근무표와 3개 조의 주야휴 합계, 연말 순환이 일치한다', () => {
  assert.equal(workers.length, 50)
  assert.deepEqual(
    groups.map((g) => members(g).length),
    [17, 17, 16],
  )
  assert.deepEqual(
    groups.map((g) => totals('2026-12', g)),
    [
      { D: 11, N: 10, OFF: 10 },
      { D: 10, N: 11, OFF: 10 },
      { D: 10, N: 10, OFF: 11 },
    ],
  )
  for (const m of rosterMonths)
    for (const d of monthDates(m)) {
      assert.deepEqual(groups.map((g) => duty(d, g)).sort(), ['D', 'N', 'OFF'])
      for (const w of workers)
        if (duty(d, w.group) !== 'OFF') assert(available({}, d, w, record({}, d, w).slot))
    }
  assert.equal(duty('2027-01-01', 'A'), 'D')
  assert.equal(duty('2027-01-02', 'A'), 'N')
  assert.equal(shift({}, '2026-12-31', member('GM018')).endDate, '2027-01-01')
  assert.equal(nextWork('2026-12-22', 'A'), '2026-12-25')
  assert.equal(rosterSheet({}, '2026-12').length, 32)
  assert.equal(personalSheet({}, '2026-12', p).length, 32)
})
test('요청은 근무와 수신 확인을 바꾸지 않고 승인 시 차수 갱신과 재확인을 요구한다', () => {
  const initial = change({}, date, myId, { kind: '확인' })
  const request = change(initial, date, myId, { kind: '요청', to: 8 })
  assert.equal(record(request, date, p).seen, true)
  assert.equal(shift(request, date, p).rest.startAt, '2026-12-22T02:00:00+09:00')
  assert.equal(change(request, date, myId, { kind: '요청', to: 7 }), request)
  for (const kind of ['반려', '철회'])
    assert.equal(record(change(request, date, myId, { kind }), date, p).slot, 6)
  const revised = change(request, date, myId, { kind: '승인' })
  assert.equal(shift(revised, date, p).rest.startAt, '2026-12-22T04:00:00+09:00')
  assert.equal(record(revised, date, p).revision, 2)
  assert(!record(revised, date, p).seen)
  assert.equal(change(revised, date, myId, { kind: '승인' }), revised)
  assert.equal(change(revised, '2026-12-23', myId, { kind: '요청', to: 5 }), revised)
})
test('승인 직전 지원 인원이 소진되면 승인 불가', () => {
  const a = change({}, date, myId, { kind: '요청', to: 5 })
  const b = change(a, date, 'GM003', { kind: '변경', to: 5 })
  assert(!available(b, date, p, 5))
  assert.equal(change(b, date, myId, { kind: '승인' }), b)
  assert.equal(change(b, date, 'GM003', { kind: '변경', to: 4 }), b)
})
test('앱 전달은 한 명의 근무만, 주·야·휴와 유형별 시각을 함께 투영한다', () => {
  const file = packageForCoach({}, '2026-12', p),
    projected = toCoach(file)
  assert.equal(projected.schedule[date], '야')
  assert.equal(projected.schedule['2026-12-23'], '휴')
  assert.deepEqual(projected.shifts[20], { date, start: '20:00', end: '08:00', type: 'N' })
  assert.equal(projected.shiftTimes.N.end, '08:00')
  assert.doesNotMatch(
    JSON.stringify(file),
    /김민수|GM002|sleep|fatigue|answers|checks|request|seen|reaction|reason|몸 상태/i,
  )
  const existing = {
    shifts: [{ date, type: 'E', start: '14:00', end: '22:00' }],
    shiftTimes: { N: { start: '21:00', end: '08:00' } },
  }
  const before = structuredClone(existing)
  const check = previewCoachImport(file, existing)
  assert.equal(check.conflicts.length, 1)
  assert.deepEqual(check.timeChanges, ['N'])
  assert.deepEqual(existing, before)
  projected.details[date].revision = 3
  assert.equal(previewCoachImport(file, projected).conflicts.length, 1)
  for (const patch of [
    { type: 'E' },
    { date: '2026-12-22' },
    { shiftId: 'demo-GM003-' + date },
    { endDate: date },
    { rest: null },
    { start: '21:00' },
  ]) {
    const invalid = structuredClone(file)
    Object.assign(invalid.assignments[20], patch)
    assert.throws(() => toCoach(invalid))
  }
})
test('월을 넘는 검수·지원 인원은 제외하고 추천 횟수는 선택 월만 계산', () => {
  const a = {
    ...schedule(5)[30],
    crew: ['GM041', 'GM042', 'GM043', 'GM044', 'GM045', 'GM046'],
    confirmed: true,
  }
  const b = { ...a, date: '2026-06-01', start: '01:00', end: '04:00', crew: [], confirmed: false }
  const action = { key: 'AR01-0531', date: a.date, cover: 'GM047' }
  const choices = candidates(b, raw[5], [a, b], [action])
  assert.equal(choices.filter((x) => x.blocked).length, 7)
  assert(choices.every((x) => x.shifts === 0))
  assert(
    !coverOptions(a, raw[4], [a, { ...b, crew: ['GM048'], confirmed: true }], [action]).some(
      (x) => x.id === 'GM048',
    ),
  )
})
