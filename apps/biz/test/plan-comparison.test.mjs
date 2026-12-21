import assert from 'node:assert/strict'
import test from 'node:test'
import { ask } from '../src/exchange.ts'
import { empty } from '../src/model.ts'
import {
  applyComparison,
  assignmentKey,
  comparePlans,
  minimumGap,
  readComparison,
} from '../src/planComparison.ts'

test('같은 항차·배정 자리·인원을 유지하며 같은 조에서만 고강도 배정을 나눈다', () => {
  const data = empty()
  const result = comparePlans(data, 5)
  assert.equal(result.original.length, 31)
  assert.equal(result.before.headcount, 50)
  assert.equal(result.after.headcount, 50)
  assert.equal(result.before.slots, 166)
  assert.equal(result.after.slots, 166)
  assert.equal(result.before.repeats, 74)
  assert.equal(result.after.repeats, 64)
  assert.equal(result.before.gap, 13 * 60)
  assert.equal(result.after.gap, 13 * 60)
  assert.equal(result.after.missingMinutes, 0)
  assert.equal(result.after.short, 0)
  assert.equal(result.changes.length, 14)
  const stripCrew = ({ crew, ...job }) => job
  assert.deepEqual(result.original.map(stripCrew), result.improved.map(stripCrew))
  assert.deepEqual(
    result.before.workers.map((w) => w.shifts),
    result.after.workers.map((w) => w.shifts),
  )
  for (const team of ['A', 'B', 'C', 'D', 'E']) {
    const total = ({ workers }, key) =>
      workers.filter((w) => w.team === team).reduce((s, w) => s + w[key], 0)
    assert.equal(total(result.before, 'high'), total(result.after, 'high'))
    assert(total(result.before, 'repeats') >= total(result.after, 'repeats'))
  }
  const updated = applyComparison(data, 5, result)
  assert.equal(updated.plans[5].filter((job) => job.confirmed).length, 31)
  assert.equal(updated.plans[6], data.plans[6])
  const worker = readComparison(updated, 5, 'GM001')
  assert(worker.added.some((job) => job.date === '2026-05-12' && job.grade === 3))
  assert(!worker.added.some((job) => job.date === '2026-05-17'))
  assert.equal(worker.removed.length, 0)
})

test('조정 검토 중인 항차를 고정하고, 편성 변경 전의 비교로 확정할 수 없다', () => {
  const data = empty()
  const result = comparePlans(data, 5)
  const ownerJob = data.plans[5].find((job) => job.crew.includes('GM001'))
  const pending = ask(data, ownerJob, '일정 중복')
  const locked = comparePlans(pending, 5)
  assert.equal(locked.locked, 1)
  assert.deepEqual(
    locked.improved.find((job) => assignmentKey(job) === assignmentKey(ownerJob)).crew,
    ownerJob.crew,
  )
  const shifted = {
    ...data,
    plans: {
      ...data.plans,
      5: data.plans[5].map((job) => (job === ownerJob ? { ...job, start: '19:30' } : job)),
    },
  }
  assert.equal(applyComparison(shifted, 5, result), shifted)
})

test('동일 인력 중복 또는 부족을 시연 간격과 공백에 포함하고 확정을 막는다', () => {
  const data = empty()
  const first = data.plans[5][0]
  const duplicate = { ...first, voyage: 'EXTRA', need: first.need + 1 }
  const overlap = { ...data, plans: { ...data.plans, 5: [...data.plans[5], duplicate] } }
  const result = comparePlans(overlap, 5)
  assert(result.before.gap < minimumGap)
  assert(result.after.missingMinutes > 0)
  assert(result.after.openMinutes > 0)
  assert.equal(result.canApply, false)
  assert.equal(applyComparison(overlap, 5, result), overlap)
})
