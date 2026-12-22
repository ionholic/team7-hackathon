import test from 'node:test'
import assert from 'node:assert/strict'
import { createDesk, rank } from '../scripts/shift-change.mjs'
test('후보 필터, 수락 전 확정 차단, 확정 후 두 근무표와 인력 유지', () => {
  const api = createDesk()
  const w = api('worker', { op: 'request', reason: '누적 업무 피로', sleep: 5 })
  const m = api('manager', { op: 'join', code: w.pair })
  assert.equal(m.sleep, undefined)
  assert.equal(api('manager', { op: 'join', code: w.pair }).error, 'code')
  assert.deepEqual(
    rank([])
      .filter((c) => !c.blocked)
      .map((c) => c.name),
    ['손현우', '강민지', '이도현'],
  )
  const manager = (op, version, name) => api('manager', { op, key: m.key, version, name })
  assert.equal(manager('offer', 1, '박서윤').error, 'invalid')
  const offer = manager('offer', 1, '손현우')
  assert.equal(manager('offer', 1, '강민지').error, 'stale')
  assert.equal(manager('finalize', 2).error, 'invalid')
  const t = api('worker', { op: 'join', code: offer.offer })
  assert.equal(t.reason, undefined)
  assert.equal(api('worker', { op: 'accept', key: w.key, version: 2 }).error, 'invalid')
  assert.equal(api('worker', { op: 'accept', key: t.key, version: 2 }).assigned, '김민수')
  const done = manager('finalize', 3)
  assert.equal(done.assigned, '손현우')
  assert.equal(done.roster.filter((r) => r.duty !== '휴무').length, 3)
  for (const key of [w.key, t.key])
    assert.deepEqual(api('worker', { op: 'read', key }).roster, done.roster)
})
test('거절한 후보 제외, 재추천, 요청 취소, 만료와 세션 격리', () => {
  let time = 0
  const api = createDesk(() => time)
  const start = () => api('worker', { op: 'request', reason: '휴식 필요' })
  const w = start(),
    other = start()
  const m = api('manager', { op: 'join', code: w.pair })
  const o = api('manager', { op: 'offer', key: m.key, version: 1, name: '손현우' })
  const t = api('worker', { op: 'join', code: o.offer })
  api('worker', { op: 'decline', key: t.key, version: 2 })
  const next = api('manager', { op: 'read', key: m.key })
  assert.equal(next.candidates[0].name, '강민지')
  assert.equal(api('worker', { op: 'read', key: t.key }).error, 'expired')
  assert.equal(api('worker', { op: 'cancel', key: w.key, version: 3 }).stage, 'cancelled')
  assert.equal(api('worker', { op: 'read', key: other.key }).stage, 'requested')
  time += 3600001
  assert.equal(api('worker', { op: 'read', key: other.key }).error, 'expired')
})

test('공유 정보 32조합, 대기자 비공개, 확정·취소 후 삭제', () => {
  const api = createDesk()
  const fields = {
    status: 'poor',
    sleepMinutes: 260,
    fatigue: 8,
    trend: [3, 3, 2, 3, 2, 2, 1],
    note: '휴식 요청',
  }
  for (let mask = 0; mask < 32; mask++) {
    const shared = mask
      ? Object.fromEntries(Object.entries(fields).filter((_, i) => mask & (1 << i)))
      : undefined
    const w = api('worker', { op: 'request', reason: '휴식 필요', shared })
    const m = api('manager', { op: 'join', code: w.pair })
    assert.deepEqual(m.shared, shared)
    assert.equal(m.consecutiveHigh, 3)
    const o = api('manager', { op: 'offer', key: m.key, version: 1, name: '손현우' })
    const t = api('worker', { op: 'join', code: o.offer })
    assert(!t.shared && !t.reason && !t.consecutiveHigh)
    api('worker', { op: 'accept', key: t.key, version: 2 })
    assert.equal(api('manager', { op: 'finalize', key: m.key, version: 3 }).stage, 'final')
    assert.equal(api('manager', { op: 'read', key: m.key }).shared, undefined)
  }
  const w = api('worker', { op: 'request', reason: '개인 사정', shared: fields })
  assert.equal(api('worker', { op: 'cancel', key: w.key, version: 1 }).shared, undefined)
  for (const shared of [
    { unknown: 'test' },
    { note: '가'.repeat(201) },
    { fatigue: 99 },
    { trend: [1] },
  ])
    assert.equal(api('worker', { op: 'request', reason: '휴식 필요', shared }).error, 'invalid')
})
