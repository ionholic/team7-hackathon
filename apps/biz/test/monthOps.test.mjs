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
    eta: '2026-12-22T07:30:00+09:00',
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
    assignedPlan(applied, '2026-12-22', 'D', [{ ...v, etd: '2026-12-22T19:00:00+09:00' }]).jobs[0].state,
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
