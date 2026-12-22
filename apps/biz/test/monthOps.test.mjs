import test from 'node:test'
import assert from 'node:assert/strict'
import { empty, overlap, relief, person } from '../src/model.ts'
import {
  planBatch,
  applyBatch,
  kitBatch,
  assignedPlan,
  summary,
  checkResult,
  settle,
  valid,
  score,
  resultSheet,
  readSheet,
} from '../src/monthOps.ts'

test('월간 배정은 기존 확정 건과 휴게 지원을 유지하고 중복 없이 미확정만 처리한다', () => {
  const d = empty()
  const next = d.plans[5][5]
  const cover = person(d.plans[5][0].crew[0])
  d.actions[5].push({ date: next.date, cover: cover.id })
  const original = JSON.stringify(d)
  const batch = planBatch(d, 5)
  assert.equal(batch.added.length, 26)
  assert.equal(JSON.stringify(d), original)
  const after = applyBatch(d, 'plan/2026-05', batch)
  assert.deepEqual(after.plans[5].slice(0, 5), d.plans[5].slice(0, 5))
  for (const s of after.plans[5]) {
    assert(s.confirmed)
    assert.equal(s.crew.length, s.need)
    assert(s.crew.every((id) => person(id).team === s.team))
    if (overlap(s, relief(next.date))) assert(!s.crew.includes(cover.id))
  }
  assert.equal(planBatch(after, 5).added.length, 0)
  next.need = 99
  assert.equal(planBatch(d, 5).held.length, 1)
})
test('KIT는 교대별 배정이 시간표와 연결되며 선석표 갱신·물량 누락을 구분한다', () => {
  const v = {
    name: 'BELAWAN',
    berth: '12',
    id: 'kitl-KBLW12',
    voyage: 'KBLW12',
    boxes: 484,
    eta: '2026-12-22T05:30:00+09:00',
    etd: '2026-12-22T18:00:00+09:00',
  }
  const d = empty()
  const month = '2026-12'
  const draft = kitBatch(d, month, [v])
  assert.equal(draft.added.length, 2)
  assert.equal(kitBatch(d, month, [{ ...v, boxes: 0 }]).held.length, 2)
  const applied = applyBatch(d, 'kit/' + month, draft)
  const job = assignedPlan(applied, '2026-12-22', 'D', [v]).jobs[0]
  assert.equal(job.state, '확정')
  assert.deepEqual(
    job.portions.map((p) => p.worker.id),
    draft.tasks[1].spans.map((p) => p.id),
  )
  assert.equal(kitBatch(applied, month, [v]).added.length, 0)
  assert.equal(kitBatch(applied, month, []).tasks.length, 2)
  assert.equal(
    assignedPlan(applied, '2026-12-22', 'D', [{ ...v, etd: '2026-12-22T17:00:00+09:00' }]).jobs[0].state,
    '재검토',
  )
})
const sample = { weather: '강풍', grade: 4, work: 600, weatherMinutes: 60, delay: 120, lost: 30 }
const tasks = planBatch(empty(), 5).tasks.map((t) => ({
  ...t,
  end: Date.parse('2020-01-01T11:00Z'),
  start: Date.parse('2020-01-01T00:00Z'),
}))
test('기상·지연 실적만 계산하고 미입력과 미래 근무를 제외하며 수정 시 재결산한다', () => {
  const t = tasks[0]
  assert(!valid({ ...t, end: Date.now() + 60000 }, sample))
  for (const bad of [
    { grade: 0 },
    { weather: '' },
    { work: 0 },
    { lost: 61 },
    { delay: -1 },
    { weather: '특이사항 없음' },
    { work: 1400 },
  ]) {
    assert(!valid(t, { ...sample, ...bad }))
  }
  assert.equal(score(t, sample), 48)
  assert.equal(score(t, { ...sample, weatherMinutes: 0, delay: 0, lost: 0 }), 60)
  const b = checkResult(t, sample, {})
  assert.equal(summary(tasks, b).count, 1)
  assert.equal(settle(tasks, b), b)
  const full = tasks.reduce((b, t) => checkResult(t, sample, b), {})
  const closed = settle(tasks, full)
  assert(summary([...tasks].reverse(), closed).applied)
  assert(!summary(tasks, checkResult(t, { ...sample, lost: 0 }, closed)).applied)
  assert(!summary([{ ...t, grade: 1 }, ...tasks.slice(1)], closed).applied)
})
test('CSV 결산은 빈 실적을 제외하고 중복·누락·배정 변경을 일괄 차단한다', () => {
  const rows = resultSheet(tasks, checkResult(tasks[0], sample, {}))
  const imported = readSheet(tasks, rows, {}).next
  assert.equal(summary(tasks, imported).count, 1)
  assert.throws(() => readSheet(tasks, [...rows, rows[1]], {}))
  rows[1][6] = ''
  assert.throws(() => readSheet(tasks, rows, {}))
  rows[1][6] = '600'
  rows[1][4] = '다른 배정'
  assert.throws(() => readSheet(tasks, rows, {}))
})

import { priorMonth, workerScores, taskFor } from '../src/monthOps.ts'
test('12월 확정 결산만 이듬해 1월 KIT 신규 배정에 반영하고 확정·재결산 대기를 보호한다', () => {
  const d = empty(),
    month = '2026-01'
  const calls = [
    {
      id: 'kitl-A1',
      name: 'A',
      voyage: 'A1',
      berth: '10',
      eta: '2026-01-02T07:00:00+09:00',
      etd: '2026-01-02T08:00:00+09:00',
      boxes: 80,
    },
  ]
  const first = kitBatch(d, month, calls).added[0]
  const id = first.spans[0].id
  const start = Date.parse('2025-12-01T07:00:00+09:00'),
    end = start + 36000000
  const t = {
    ...first,
    key: '2025-12-01/D/kitl-B1',
    date: '2025-12-01',
    start,
    end,
    spans: [{ id, start, end }],
  }
  const draft = checkResult(t, sample, { fixed: [t] })
  d.monthlyOps = { 'kit/2025-12': draft }
  assert.equal(priorMonth(d, 'kit/' + month).rows.length, 0)
  d.monthlyOps['kit/2025-12'] = settle([t], draft)
  assert.equal(priorMonth(d, 'kit/' + month).scores.get(id), 48)
  const b = kitBatch(d, month, calls)
  assert.notEqual(b.added[0].spans[0].id, id)
  assert.equal(
    assignedPlan(d, '2026-01-02', 'D', calls).jobs[0].portions[0].worker.id,
    b.added[0].spans[0].id,
  )
  assert.equal(priorMonth(d, 'kit/2026-02').rows.length, 0)
  d.monthlyOps['kit/' + month] = { fixed: [first] }
  assert.deepEqual(kitBatch(d, month, calls).tasks, [first])
  d.monthlyOps['kit/2025-12'] = checkResult(t, { ...sample, lost: 0 }, d.monthlyOps['kit/2025-12'])
  assert.equal(priorMonth(d, 'kit/' + month).rows.length, 0)
})
test('담당자를 교체하면 해당 시간의 기상과 작업만 개인 점수에 반영한다', () => {
  const start = Date.parse('2025-12-11T00:00Z'),
    mid = start + 3600000,
    end = mid + 3600000
  const t = {
    ...tasks[0],
    start,
    end,
    grade: 5,
    spans: [
      { id: 'a', start, end: mid },
      { id: 'b', start: mid, end },
    ],
  }
  const result = {
    auto: true,
    started: start,
    finished: end,
    work: 120,
    weatherMinutes: 60,
    riskHours: [start],
  }
  const book = { checks: { [t.key]: { signature: JSON.stringify(t), result } } }
  assert.deepEqual(
    workerScores([t], book).map((p) => p.points),
    [90, 95],
  )
})
test('등록 일정은 5월 결산 후 6월에만 반영하고 KIT와 분리한다', () => {
  const d = empty()
  const t = planBatch(d, 6).added[0]
  const id = t.spans[0].id
  d.plans[5] = [{ ...d.plans[5][0], crew: [id], confirmed: true }]
  const prev = taskFor(d.plans[5][0])
  d.monthlyOps = { 'plan/2026-05': settle([prev], checkResult(prev, sample, {})) }
  assert.equal(priorMonth(d, 'plan/2026-06').scores.get(id), 48)
  assert.equal(priorMonth(d, 'kit/2026-06').rows.length, 0)
  assert(!planBatch(d, 6).added[0].spans.some((p) => p.id === id))
})
