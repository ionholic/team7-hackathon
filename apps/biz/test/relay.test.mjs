import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cases, coverCrew, initialDispatch, reviseDispatch, simulate } from '../src/operations.ts'
import { assignRelay, recordRelay, fieldNote } from '../src/relay.ts'

const id = coverCrew[0].id
const gap = reviseDispatch(initialDispatch(), cases['휴게 공백'])
const ready = { ...gap, requested: true, seen: true, replies: { [id]: '가능' } }
const assigned = assignRelay(ready, id, true)
const seen = { ...assigned, seen: true }
test('미배정만으로 확정 불가 · 지원자별 응답 및 자격 확인', () => {
  for (const trial of [gap, { ...ready, replies: { [id]: '불가' } }, initialDispatch()])
    assert.equal(assignRelay(trial, id, true), trial)
  assert.equal(assignRelay(ready, coverCrew[1].id, true), ready)
  assert.equal(assignRelay(ready, id, false), ready)
  assert.equal(assigned.version, 3)
  assert.equal(assigned.cover, id)
  assert.equal(assigned.seen, false)
  assert.equal(assignRelay(assigned, id, true), assigned)
})
test('지원 응답·배정 수신과 실제 교대는 별도이며 편성 합계와 퇴근은 그대로', () => {
  assert.equal(recordRelay(assigned, 'start', 135), assigned)
  assert.equal(recordRelay(ready, 'start', 135), ready)
  assert.equal(recordRelay(seen, 'return', 180), seen)
  const begin = recordRelay(seen, 'start', 135)
  assert.equal(begin.field.state, 'started')
  assert.equal(recordRelay(begin, 'miss'), begin)
  const back = recordRelay(begin, 'return', 180)
  assert.match(fieldNote(back.field), /45분 · 15분 부족/)
  assert.equal(recordRelay(back, 'return', 170), back)
  assert.equal(recordRelay(back, 'clear').field, undefined)
  const planned = simulate(back.conditions, back.cover)
  assert.deepEqual(
    [planned.active, planned.waiting, planned.rest, planned.duty, planned.end],
    [510, 150, 60, 720, 1860],
  )
})
test('시각 역전·범위 밖·잘못된 입력 차단 및 모든 분 조합 계산', () => {
  for (const m of [119, 180, 181, 135.5, undefined, NaN])
    assert.equal(recordRelay(seen, 'start', m), seen)
  for (let start = 120; start < 180; start++) {
    const active = recordRelay(seen, 'start', start)
    for (let end = 120; end <= 181; end++) {
      const back = recordRelay(active, 'return', end)
      if (end <= start || end > 180) assert.equal(back, active)
      else assert.equal(back.field.finish - back.field.start, end - start)
    }
  }
})
test('미실시와 미확인을 구분하고 재배정 시 응답·현장 기록을 제거', () => {
  const missed = recordRelay(seen, 'miss')
  assert.match(fieldNote(missed.field), /미실시/)
  assert.match(fieldNote(seen.field), /확인 필요/)
  assert.equal(recordRelay(missed, 'start', 120), missed)
  const reset = reviseDispatch(missed, cases['정상 입항'])
  assert.equal(reset.field, undefined)
  assert.equal(reset.replies, undefined)
  assert.equal(reset.cover, undefined)
})
