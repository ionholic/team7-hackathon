import test from 'node:test'
import assert from 'node:assert/strict'
import { myId, workers, duty, record } from '../src/roster.ts'
import {
  team,
  peak,
  changeStats,
  choices,
  reliefChoices,
  coverSummary,
  current,
  date,
  next,
  initial,
  read,
  update,
  actual,
  timeLog,
  load,
  coverageAt,
  relief,
  candidates,
  recount,
  rosterRows,
  shipDays,
  minutesFromStart,
  arrivalNote,
  owner,
  assigned,
} from '../src/focus/field.ts'

test('공개 일정은 가상 실적을 채우지 않는다. 진행 중인 배에 실제 출항 기록이 없다', () => {
  assert.equal(shipDays.length, 6)
  const prior = new Map()
  for (const v of shipDays) {
    const eta = minutesFromStart(v.eta),
      etb = minutesFromStart(v.etb),
      etd = minutesFromStart(v.etd)
    assert.ok(eta <= etb && etb < etd)
    const observed = [v.ata, v.atb, v.start, v.finish, v.atd].filter(Boolean).map(minutesFromStart)
    assert.ok(observed.every((m, i) => m <= current && (!i || m >= observed[i - 1])))
    assert.ok(!v.atd || v.finish)
    assert.ok(!v.finish || v.start)
    assert.ok(!v.start || v.atb)
    assert.ok(!v.atb || v.ata)
    const prev = prior.get(v.berth)
    if (prev) assert.ok(minutesFromStart(prev.atd || prev.etd) <= minutesFromStart(v.atb || v.etb))
    prior.set(v.berth, v)
  }
  assert.equal(shipDays.filter((s) => s.start && !s.finish).length, 2)
  assert.equal(arrivalNote(shipDays[2]), '입항 72분 지연')
  assert.equal(arrivalNote(shipDays[3]), '입항 9분 일찍 도착')
  assert.equal(minutesFromStart('12/23 01:30'), 1770)
})
test('대기 94분은 앞선 검수 종료와 이번 작업 시작 사이로 계산한다', () => {
  assert.deepEqual(
    timeLog.map((t) => t.minutes),
    [30, 56, 94, 160],
  )
  assert.equal(
    timeLog.reduce((sum, x) => sum + x.minutes, 0),
    current,
  )
  assert.equal(actual[0][0], 216)
  assert.equal(actual[0][1], 94)
  assert.equal(workers.length, 50)
  assert.equal(team.length, actual.length)
  team.forEach((p, i) => {
    const [work, waiting, hard] = actual[i]
    const elapsedPause = Math.min(60, Math.max(0, current - record({}, date, p).slot * 60))
    assert.ok(work + waiting + elapsedPause <= current, p.name)
    assert.ok(hard <= work && hard <= load(p, myId))
  })
})
test('검수원 요청과 승인을 분리하고 업무 총량과 교대 시간을 보존한다', () => {
  const start = initial(),
    pending = update(start, 'ask'),
    lead = candidates(date)[0].p
  assert.equal(lead.name, '손현우')
  assert.equal(pending.request, 'pending')
  assert.equal(pending.lead, myId)
  assert.equal(update(pending, 'ask'), pending)
  assert.equal(update(pending, 'ack'), pending)
  const sum = (s) => team.reduce((n, p) => n + load(p, s.lead), 0)
  const invalid = candidates(date).find((x) => x.reason)
  assert.equal(update(pending, { kind: 'propose', day: date, id: invalid.p.id }), pending)
  const offer = { day: date, id: lead.id }
  const waiting = update(pending, { ...offer, kind: 'propose' })
  assert.equal(waiting.today.offer, lead.id)
  assert.equal(owner(waiting).id, myId)
  assert.equal(update(waiting, 'ack'), waiting)
  assert.equal(update(waiting, { ...offer, kind: 'accept', id: 'GM014' }), waiting)
  const after = update(waiting, { ...offer, kind: 'accept' })
  assert.equal(after.ack, false)
  assert.equal(after.today.offer, '')
  assert.deepEqual([peak(start.lead), peak(after.lead)], [300, 249])
  assert.deepEqual(
    [start, after].map((s) => team.filter((p) => load(p, s.lead) >= 90).length),
    [11, 12],
  )
  assert.equal(after.request, 'approved')
  assert.deepEqual(
    [start, after].map((s) => [load(team[0], s.lead), load(lead, s.lead)]),
    [
      [300, 60],
      [180, 180],
    ],
  )
  assert.equal(sum(start), sum(after))
  assert.equal(assigned(after, next), false)
  assert.equal(update(after, 'ack').ack, true)
  assert.equal(update(after, 'withdraw'), after)
  assert.equal(rosterRows(after, '2026-12')[21][4], lead.name)
  assert.equal(rosterRows(after, '2026-12')[22][4], team[0].name)
  assert.equal(duty(next, 'A'), 'N')
  const second = { day: next, id: candidates(next)[0].p.id }
  const plan = update(update(after, { ...second, kind: 'propose' }), { ...second, kind: 'accept' })
  assert.equal(update(plan, 'next-ack').nextAck, true)
  assert.equal(update(plan, 'next-ack').ack, false)
  assert.equal(owner(plan, next).name, '허재윤')
  assert.equal(owner(plan).name, '손현우')
  assert.deepEqual(read(JSON.stringify(plan)), plan)
})
test('수량 차이가 없을 때는 충분한 5명 중 2명이 재계수 및 이동 중에만 빠진다', () => {
  const nominal = { ...recount, staff: [] }
  assert.equal(coverageAt(360, '', nominal).reserve, 1)
  assert.equal(coverageAt(359, '').short, 0)
  for (let t = 360; t < 390; t++) assert.equal(coverageAt(t, '').short, 1)
  assert.equal(coverageAt(390, '').short, 0)
  const before = initial(),
    after = update(before, { kind: 'cover', id: myId })
  assert.equal(relief(before).free, 3)
  assert.equal(relief(before).scheduled, 4)
  assert.equal(relief(after).time, '02:30–03:30')
  assert.equal(rosterRows(after, '2026-12')[21][5], '익일 02:30–03:30')
  assert.equal(coverageAt(420, myId).reserve, 0)
  for (let t = 0; t < 720; t++) assert.ok(coverageAt(t, myId).reserve >= 0)
  assert.equal(after.history, 'unconfirmed')
  assert.equal(update(after, 'no-break').history, 'missed')
  assert.equal(update(after, 'taken').history, 'done')
})
test('반려·철회 후 배정은 그대로다. 공유 상태에서 미등록 필드를 제거한다', () => {
  for (const action of ['decline', 'withdraw']) {
    const after = update(update(initial(), 'ask'), action)
    assert.equal(assigned(after), false)
    assert.equal(update(after, 'ask').request, 'pending')
  }
  assert.deepEqual(read('bad json'), initial())
  assert.deepEqual(read(JSON.stringify({ ...initial(), request: 'approved', v: 9 })), initial())
  assert.deepEqual(read(JSON.stringify({ ...initial(), lead: 'GM111', v: 3 })), initial())
  assert.deepEqual(read(JSON.stringify({ ...initial(), sleep: 4, rating: 5 })), initial())
})

test('인수 불가 회신, 후보 재선정, 철회와 제안 취소는 원래 배정을 유지한다', () => {
  const first = { day: date, id: 'GM013' },
    second = { day: date, id: 'GM014' }
  const sent = update(update(initial(), 'ask'), { ...first, kind: 'propose' })
  const refused = update(sent, { ...first, kind: 'refuse' })
  assert.equal(owner(refused).id, myId)
  assert.equal(refused.request, 'pending')
  assert.deepEqual(
    choices(refused)
      .filter((x) => !x.reason)
      .map((x) => x.p.id),
    [second.id],
  )
  assert.equal(update(refused, { ...first, kind: 'propose' }), refused)
  const waiting = update(refused, { ...second, kind: 'propose' })
  for (const s of [update(waiting, 'withdraw'), update(waiting, { ...second, kind: 'cancel' })]) {
    assert.equal(s.today.offer, '')
    assert.equal(owner(s).id, myId)
    assert.equal(update(s, { ...second, kind: 'accept' }), s)
  }
  const rejected = update(waiting, { ...second, kind: 'refuse' })
  assert.equal(choices(rejected).filter((x) => !x.reason).length, 0)
  assert.equal(update(rejected, 'decline').request, 'declined')
  const accepted = update(waiting, { ...second, kind: 'accept' })
  assert.equal(owner(accepted).id, second.id)
  assert.equal(update(accepted, { ...second, kind: 'accept' }), accepted)
  assert.deepEqual(read(JSON.stringify(accepted)), accepted)
})
test('지원 요청과 시간 이동은 구분하고 02시 대상자 네 명 중 누구를 골라도 03시 교대까지 확인한다', () => {
  const request = update(initial(), 'support')
  assert.equal(coverSummary(request).includes('요청 중'), true)
  assert.equal(relief(request).short, 1)
  assert.equal(reliefChoices.length, 4)
  assert.equal(update(request, { kind: 'cover', id: 'GM013' }), request)
  for (const p of reliefChoices) {
    const res = update(request, { kind: 'cover', id: p.id })
    assert.equal(res.support, false)
    assert.equal(relief(res).short, 0)
    assert.equal(relief(res).time, p.id === myId ? '02:30–03:30' : '02:00–03:00')
    assert.ok(coverSummary(res).includes(p.name))
    for (let t = 360; t < 450; t++) assert.ok(coverageAt(t, res.laterId).reserve >= 0)
    assert.equal(coverageAt(420, res.laterId).reserve, 0)
    assert.equal(res.history, 'unconfirmed')
  }
})
test('불가능한 인수 상태를 거부하고 중첩된 개인 기록은 배정에 남기지 않는다', () => {
  const s = update(initial(), 'ask')
  for (const patch of [
    { ack: true },
    { today: { offer: 'GM013', unavailable: ['GM013'] } },
    { tomorrow: { offer: 'GM013', unavailable: [] } },
    { laterId: 'GM017' },
  ])
    assert.deepEqual(read(JSON.stringify({ ...s, ...patch })), initial())
  assert.deepEqual(read(JSON.stringify({ ...s, today: { ...s.today, rating: '개인' }, sleep: 0 })), s)
})

test('조정 결과 문구에 쓰는 두 사람의 합계는 수락한 동료의 기존 배정에 따라 달라진다', () => {
  for (const [id, total] of [
    ['GM013', 360],
    ['GM014', 390],
  ]) {
    const event = { id, day: date }
    const moved = update(update(initial(), { ...event, kind: 'propose' }), { ...event, kind: 'accept' })
    assert.deepEqual(changeStats(moved), {
      totalBefore: total,
      totalAfter: total,
      maxBefore: 300,
      maxAfter: 249,
    })
  }
})
