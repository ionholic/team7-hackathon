import test from 'node:test'
import assert from 'node:assert/strict'
import { empty, raw, report, keyOf, records } from '../src/model.ts'
import { months, monthSummary, comparisonCSV } from '../src/monthly.ts'
import { ask, waiting, ownerId, substitutes, resolveExchange } from '../src/exchange.ts'
import { buildHistory, shiftTable, segments, stamp } from '../src/operations.ts'

test('야간 근무 시작일 귀속, 고강도 이동 및 피로·휴게 분모 보존', () => {
  const [a, b] = months({})
  assert.deepEqual([a.calls, b.calls, a.delayed, b.delayed], [90, 92, 35, 37])
  assert.deepEqual(
    [a.flow, b.flow],
    [
      { before: 80, added: 41, removed: 14, after: 107 },
      { before: 80, added: 48, removed: 13, after: 115 },
    ],
  )
  assert.deepEqual([a.extended, b.extended, a.extra, b.extra], [30, 24, 990, 720])
  for (const s of [a, b]) {
    assert.equal(
      s.r.size,
      s.days.reduce((n, d) => n + d.shifts.length, 0),
    )
    assert.equal(s.flow.after, s.flow.before + s.flow.added - s.flow.removed)
    assert.equal(s.calls, new Set(s.days.flatMap((d) => d.voyages.map((c) => c.id))).size)
    assert.equal(s.minutes.active + s.minutes.wait + s.minutes.rest, s.r.size * 660 + s.extra)
    assert.equal(
      s.flow.after,
      s.days.reduce((a, b) => a + b.high, 0),
    )
  }
  assert.deepEqual(
    comparisonCSV({})
      .slice(1)
      .map((r) => r.slice(-7)),
    [
      [140, 40, 28.6, 26, 14.4, 30, 990],
      [152, 37, 24.3, 17, 9.1, 24, 720],
    ],
  )
})
test('입항 지연 90분은 대기만 60분 연장, 휴게 이후 추가 대기와 근무표·CSV의 시각 일치', () => {
  const all = buildHistory([...raw[4], ...raw[5]])
  const csv = shiftTable(all)
  const calls = new Map(all.calls.map((c) => [c.id, c]))
  for (const [index, s] of all.shifts.entries()) {
    const v = calls.get(s.last)
    const extra = Math.max(0, v.arrival - v.eta - 30)
    const parts = segments(s.e.first, v.start, s.rest)
    assert.equal(v.finish, s.end)
    assert.equal(s.end, 1800 + extra)
    assert.equal(csv[index + 1][4], stamp(s.date, s.end))
    assert.equal(
      parts.filter((p) => p.type === 'wait').reduce((t, p) => t + p.end - p.start, 0),
      s.wait,
    )
    assert.equal(parts.at(-1).end, s.end)
    assert.equal(Number(csv[index + 1].at(-1)), extra)
    assert(parts.every((p, i) => !i || p.start === parts[i - 1].end))
    if (s.date === '2026-04-09')
      assert.deepEqual([v.arrival, v.start, v.finish, v.departure], [1590, 1680, 1860, 1920])
  }
})
test('승인된 강도 정정은 근거·작업 합계에만 반영되고 월간 피로 표본 유지', () => {
  const before = monthSummary(4, {})
  const log = raw[4].find((e) => e.expected === 3 && e.actual === 4)
  const edits = { [log.id]: { first: log.first, actual: 3, memo: '목록 대조 마침' } }
  const updated = monthSummary(4, edits)
  assert.equal(updated.flow.added, before.flow.added - 1)
  assert.equal(updated.flow.after, before.flow.after - 1)
  assert(updated.avg < before.avg)
  assert.deepEqual(updated.r, report(4, records(4, {})))
  assert.equal(comparisonCSV(edits)[1][6], 106)
})
const original = empty()
const job = original.plans[5].find((s) => s.crew.includes(ownerId))
const pending = ask(original, job, '일정 중복')
const x = waiting(pending)[0]
test('본인 확정 근무만 요청, 중복 차단, 승인 전 유지, 반려·철회 후 재요청', () => {
  assert.equal(ask(original, original.plans[5][0], '일정 중복'), original)
  assert.equal(ask(original, job, '개인 건강 기록'), original)
  assert.equal(ask(pending, job, '일정 중복'), pending)
  assert.equal(pending.plans[5], original.plans[5])
  assert.equal(resolveExchange(pending, x.id, { state: '반려', reason: '' }), pending)
  for (const result of [{ state: '철회' }, { state: '반려', reason: '교대 가능 인원 부족' }]) {
    const res = resolveExchange(pending, x.id, result)
    assert.equal(res.plans[5], original.plans[5])
    assert.equal(waiting(res).length, 0)
    assert.equal(waiting(ask(res, job, '일정 중복')).length, 1)
  }
})
test('기존 인원 및 다른 선박·휴게 지원 중복 배제, 승인 시 한 명만 교체, 중복 처리 방지', () => {
  const [p, q, r, t, ...rest] = substitutes(pending, x)
  const d = {
    ...pending,
    plans: { ...pending.plans, 5: [...pending.plans[5], { ...job, code: 'AR99', crew: [p.id] }] },
    actions: { ...pending.actions, 5: [{ key: 'S', date: job.date, cover: q.id }] },
  }
  assert.deepEqual(
    substitutes(d, x).map((c) => c.id),
    [r.id, t.id, ...rest.map((p) => p.id)],
  )
  const approve = (a, id) =>
    resolveExchange(a, x.id, { state: '승인', review: '인수 확인', replacement: id })
  for (const who of [p.id, q.id, ...job.crew, 'GM018']) assert.equal(approve(d, who), d)
  const approved = approve(d, r.id)
  const updated = approved.plans[5].find((s) => keyOf(s) === x.key)
  assert.equal(updated.crew.length, job.need)
  assert(!updated.crew.includes(ownerId))
  assert(updated.crew.includes(r.id))
  assert.equal(approve(approved, t.id), approved)
  assert.deepEqual(approved.actions, d.actions)
  assert(!/수면|피로|sleep|fatigue/.test(JSON.stringify(approved.exchanges)))
})
test('변경·삭제된 일정의 요청은 처리하지 않으며 월경계 중복도 배제', () => {
  const gone = { ...pending, plans: { ...pending.plans, 5: [] } }
  assert.equal(waiting(gone).length, 0)
  assert.equal(
    resolveExchange(gone, x.id, { state: '승인', review: '인수 확인', replacement: 'GM007' }),
    gone,
  )
  const late = { ...job, date: '2026-05-31' }
  const testData = {
    ...original,
    plans: {
      5: [late],
      6: [{ ...job, date: '2026-06-01', start: '02:00', end: '05:00', crew: ['GM007'] }],
    },
  }
  const request = ask(testData, late, '근무 순서 조정')
  assert(!substitutes(request, waiting(request)[0]).some((p) => p.id === 'GM007'))
})
