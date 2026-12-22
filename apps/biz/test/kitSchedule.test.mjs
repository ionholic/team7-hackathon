import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { kitPlan, scheduleDates } from '../src/kitSchedule.ts'
import { hr, parseSnapshot } from '../src/portBoard.ts'
import { readPage } from '../scripts/kit.mjs'

const snapshot = JSON.parse(readFileSync('public/port.json', 'utf8'))
const { vessels } = parseSnapshot(snapshot).feed
test('수집한 선석표 전체를 교대별로 분리하고 검수 중복·휴게 침범·작업시간 누락을 검사한다', () => {
  const totals = new Map()
  for (const date of scheduleDates(vessels))
    for (const kind of ['D', 'N']) {
      const { jobs, shift, crew } = kitPlan(vessels, date, kind, {})
      const used = new Map()
      for (const job of jobs) {
        const { v, start, end, portions } = job
        assert(vessels.includes(v))
        assert(start >= shift.start && start < shift.end)
        if (!end || !v.boxes) {
          assert.equal(portions.length, 0)
          continue
        }
        assert(end <= shift.end)
        assert.equal(portions[0].start, start)
        assert.equal(portions.at(-1).end, end)
        let last = start
        for (const part of portions) {
          assert.equal(part.start, last)
          last = part.end
          totals.set(v.id, (totals.get(v.id) || 0) + part.end - part.start)
          if (!part.worker) continue
          const id = part.worker.id
          const rest = crew.find((p) => p.worker.id === id).pause
          assert(part.end <= rest || part.start >= rest + hr)
          const other = used.get(id) || []
          assert(other.every((p) => p.end <= part.start || part.end <= p.start))
          other.push(part)
          used.set(id, other)
        }
      }
    }
  for (const v of vessels)
    if (v.etd && v.boxes) {
      const first = Date.parse(v.eta),
        last = Date.parse(v.etd)
      let included = 0
      for (let at = first; at < last; at += 60000) {
        const hour = new Date(at + 9 * hr).getUTCHours()
        if (hour !== 6 && hour !== 18) included += Math.min(60000, last - at)
      }
      assert.equal(totals.get(v.id) ?? 0, included)
    }
})
test('IN/OUT 원본 보존 및 합계 검증, 기존 총물량 자료와 출항 미정·0개 처리', () => {
  const row = (xs) => '<tr class="list_td8">' + xs.map((x) => '<td>' + x + '</td>').join('') + '</tr>'
  const doc =
    '<input name=year value=2026><input name=month value=12><input name=day value=22><input name=currentPage value=1>Total: <b><font>1</font></b>' +
    row(['터미널항차', '선석', '접안예정일시', '출항예정일시', '모선명', '총물량 IN/OUT']) +
    row(['PHAR24', '10', '2026/12/22 08:10:00', '2026/12/22 09:38:00', 'PANCON HARMONY', '56 / 0']) +
    '</table>'
  const v = readPage(doc).vessels[0]
  assert.equal(v.boxes, 56)
  const job = (fields) => kitPlan([{ ...v, ...fields }], '2026-12-22', 'D', {}).jobs[0]
  assert.equal(job({}).task, 'IN 수량 검수')
  assert.equal(job({ inBoxes: 0, outBoxes: 56 }).task, 'OUT 수량 검수')
  assert.equal(job({ inBoxes: undefined, outBoxes: undefined }).task, '컨테이너 수량 검수')
  assert.equal(job({ boxes: 0, inBoxes: 0 }).portions.length, 0)
  assert.equal(job({ etd: undefined }).portions.length, 0)
  assert.throws(() => parseSnapshot({ feed: { ...snapshot.feed, vessels: [{ ...v, boxes: 5 }] } }))
  assert.equal(kitPlan([], '2026-12-22', 'D', {}).jobs.length, 0)
})
test('동시 작업이 가능한 인원을 초과하면 미배정으로 남긴다', () => {
  const calls = Array.from({ length: 13 }, (_, i) => ({
    ...vessels[0],
    id: String(i),
    eta: '2026-12-22T20:00:00+09:00',
    etd: '2026-12-23T06:00:00+09:00',
    boxes: 30,
  }))
  const { jobs } = kitPlan(calls, '2026-12-22', 'N', {})
  assert.equal(jobs.filter((j) => j.portions[0].worker).length, 12)
  assert.equal(kitPlan(calls, '2026-12-23', 'D', {}).jobs.length, 0)
})
