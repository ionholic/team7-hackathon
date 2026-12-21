import assert from 'node:assert/strict'
import test from 'node:test'
import { cases, simulate, shiftTable, buildHistory, sameConditions } from '../src/operations.ts'
import { trials, recovery, trialTable, fromSky } from '../src/weatherLab.ts'
import { raw } from '../src/model.ts'
import { samplePersonal } from '../src/sleep.ts'
test('시정·강수·기온·강풍과 확인된 작업의 영향을 별도 적용', () => {
  const expected = [
    [29, 480, 120, 60, 1800, 600],
    [34, 480, 120, 60, 1800, 600],
    [31, 510, 90, 60, 1800, 600],
    [29, 480, 180, 60, 1860, 540],
    [29, 480, 90, 90, 1800, 600],
    [34, 480, 180, 60, 1860, 540],
  ]
  const base = samplePersonal()
  const t = trialTable()
  assert.equal(t.length, 7)
  trials.forEach(({ key, id }, i) => {
    const s = cases[key],
      a = simulate(s),
      w = recovery(s)
    assert.deepEqual([a.work, a.active, a.waiting, a.rest, a.end, w.total], expected[i])
    assert.equal(w.start, a.end + 90)
    if (id !== 'combined') assert(sameConditions(fromSky(id), s))
    assert.equal(t[i + 1].length, t[0].length)
    assert(!t[0].some((name) => name.includes('피로') || name.includes('개인')))
    assert.equal(simulate({ ...cases['정상 입항'], sky: s.sky }).work, 29)
  })
  assert.deepEqual(base, samplePersonal())
  const h = buildHistory([...raw[4], ...raw[5]])
  assert.equal(new Set(h.shifts.map((x) => x.sky.name)).size, 5)
  assert.equal(shiftTable(h)[0].length, 24)
})
test('기상·작업 분할·재확인·휴게·입항 지연 4680가지 조합의 시간 보존', () => {
  let n = 0
  for (const sky of ['clear', 'wind', 'rain', 'fog', 'heat'])
    for (const recheck of [true, false])
      for (const shortage of [true, false])
        for (const split of [true, false])
          for (let first = 240; first <= 360; first += 15)
            for (let slip = 0; slip <= 180; slip += 15) {
              const s = { sky, recheck, shortage, split, first, slip }
              const r = simulate(s)
              assert.equal(
                r.parts.reduce((a, p) => a + p.end - p.start, 0),
                r.duty,
              )
              assert.equal(
                r.parts.reduce((a, p, i) => {
                  assert.equal(p.start, i ? r.parts[i - 1].end : 1140)
                  return a + (p.type === 'pause' ? p.end - p.start : 0)
                }, 0),
                r.rest,
              )
              assert.equal(
                r.parts.filter((p) => p.type === 'work').reduce((t, p) => t + p.end - p.start, 0),
                first,
              )
              assert.equal(r.calls[0].finish, 1140 + first + (split ? 30 : 0))
              assert.equal(r.duty, r.rest + r.waiting + r.active)
              assert.equal(r.end, 1800 + Math.max(0, slip - 30))
              assert.equal(r.work, (first * (recheck ? 5 : 4)) / 60 + 9)
              assert.equal(simulate(s, 'GM007').rest - r.rest, shortage ? 60 : 0)
              n++
            }
  assert.equal(n, 4680)
})
