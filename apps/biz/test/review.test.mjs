import test from 'node:test'
import assert from 'node:assert/strict'
import {
  empty,
  requests,
  decide,
  holdReview,
  resetDemoProgress,
  correctionReview,
} from '../src/model.ts'
import { ask, ownerId, nearbyDuties, waiting, substitutes, resolveExchange } from '../src/exchange.ts'
test('보류는 원기록을 유지하고 승인 시점의 원기록과 사유를 구분한다', () => {
  const base = empty(),
    q = requests(4, base)[0]
  const held = holdReview(base, q.requestId, ' 인계 시각 확인 필요 ')
  assert.equal(held.edits, base.edits)
  assert.equal(held.holds[q.requestId].reason, '인계 시각 확인 필요')
  assert.equal(held.decisions[q.requestId], undefined)
  const done = decide(held, q, '승인', '인계표 확인')
  assert.equal(done.edits[q.log.id].memo, q.log.memo)
  assert.equal(done.decisions[q.requestId].reason, '인계표 확인')
  assert.equal(done.decisions[q.requestId].before.first, q.log.first)
  const reset = resetDemoProgress(done)
  assert.equal(reset.holds[q.requestId], undefined)
  assert.equal(correctionReview(reset, q).same, true)
  assert.equal(decide(reset, q, '승인', '재처리'), reset)
})
test('다른 편집이 있으면 승인을 차단하고 반려해도 원기록을 유지한다', () => {
  const d = empty(),
    q = requests(5, d)[1]
  d.edits[q.log.id] = { first: 240, actual: 3, memo: '별도 수정' }
  assert.equal(decide(d, q, '승인', '대조'), d)
  assert.equal(decide(d, q, '반려', '재요청 필요').edits, d.edits)
})
test('교체 대체자의 자정 경계 일정과 근거 누락을 검사한다', () => {
  const d = empty(),
    job = d.plans[5].find((s) => s.crew.includes(ownerId))
  const held = ask(d, job, '일정 중복'),
    x = waiting(held)[0]
  const replacement = substitutes(held, x)[0].id
  assert.equal(resolveExchange(held, x.id, { state: '승인', replacement, review: ' ' }), held)
  const s = { ...job, date: '2026-05-31', start: '21:00', end: '05:00' }
  const sample = {
    ...d,
    plans: {
      5: [{ ...s, crew: [replacement], start: '19:00', end: '20:30' }],
      6: [{ ...s, crew: [replacement], date: '2026-06-01', start: '05:00', end: '07:00' }],
    },
  }
  const around = nearbyDuties(sample, s, replacement)
  assert.equal(around.previous.before, 30)
  assert.equal(around.next.after, 0)
  assert.equal(around.conflicts.length, 0)
})
