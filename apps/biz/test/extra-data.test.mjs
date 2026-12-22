// 월별 운영 예시를 바꾸지 않고 추가 경계 조건을 재생한다.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { readSheet, validate } from '../src/import.ts'
import {
  people,
  candidates,
  coverOptions,
  keyOf,
  overlap,
  raw,
  release,
  relief,
  schedule,
  time,
} from '../src/model.ts'
import { anchorDate, coverCrew, simulate, stamp } from '../src/operations.ts'
import { mergedSleep } from '../src/sleep.ts'
const fixture = (name) => readFileSync(new URL('../fixtures/' + name, import.meta.url))
const cases = JSON.parse(fixture('boundaries.json'))
const csv = new File([fixture('sailing-may.csv')], 'sailing-may.csv')
const input = await readSheet(csv)
const known = new Set(schedule(5).map(keyOf))
const parsed = input.map((r) => validate(r, 5, known))
const valid = parsed.filter((x) => typeof x !== 'string')
test('추가 CSV · 정상 4건, 사유별 제외 9건, 같은 파일 재등록 방지', () => {
  assert.equal(cases.synthetic, true)
  assert.deepEqual(
    parsed.map((v) => (typeof v === 'string' ? v : '등록 가능')),
    cases.importMay,
  )
  assert.deepEqual(
    valid.map((j) => [keyOf(j), j.team, j.need]),
    [
      ['QA71-M01', 'A', 5],
      ['QA81-M02', 'A', 4],
      ['QA82-M03', 'A', 4],
      ['QA31-M04', 'C', 6],
    ],
  )
  const again = new Set(known)
  assert(input.every((r) => typeof validate(r, 5, again) === 'string'))
  assert.equal(again.size, 35)
})
test('파일 등록 · 100건과 101건, 용량 초과, 빈 표와 열 제목 오류', async () => {
  const [header, first] = fixture('sailing-may.csv').toString('utf8').trim().split(/\r?\n/)
  const sheet = (size) =>
    new File(
      [
        [
          header,
          ...Array.from({ length: size }, (_, i) => first.replace(',M01,', ',ROW' + i + ',')),
        ].join('\n'),
      ],
      'generated.csv',
    )
  const rows = await readSheet(sheet(100))
  const seen = new Set()
  assert.equal(rows.length, 100)
  assert(rows.every((r) => typeof validate(r, 5, seen) !== 'string'))
  await assert.rejects(readSheet(sheet(101)), /100건/)
  await assert.rejects(readSheet(new File([], 'empty.csv')), /열 제목/)
  await assert.rejects(readSheet(sheet(0)), /열 제목/)
  await assert.rejects(readSheet(new File([first, '\n', header], 'wrong.csv')), /열 제목/)
  await assert.rejects(readSheet(new File([new Uint8Array(2_000_001)], 'large.csv')), /2MB/)
})
test('휴게 지원 · 02시 직전, 정확히 겹침, 지원자 소진, 월말', () => {
  const [first, early, late, last] = valid
  const next = relief(first.date)
  assert.equal(overlap(early, next), false)
  assert.equal(overlap(late, next), true)
  assert.equal(relief(last.date).date, '2026-06-01')
  assert.equal(overlap(last, relief(last.date)), true)
  const assign = (s, crew) => ({ ...s, crew, confirmed: true })
  const job = assign(first, ['GM001', 'GM002', 'GM003', 'GM004', 'GM005'])
  const busy = people.slice(5, 16).map((p) => p.id)
  const other = assign(late, busy)
  const options = (jobs, actions = []) =>
    coverOptions(job, raw[4], [job, ...jobs], actions).map((p) => p.id)
  assert.equal(options([assign(early, busy)]).length, 12)
  assert.deepEqual(options([other]), ['GM017'])
  assert.deepEqual(options([other], [{ key: 'OTHER', date: first.date, cover: 'GM017' }]), [])
})
test('월말 편성 · 양쪽 달의 동시 배정만 막고 편성 횟수는 해당 월만 집계', async () => {
  const sheet = await readSheet(new File([fixture('sailing-june.csv')], 'sailing-june.csv'))
  const keys = new Set(schedule(6).map(keyOf))
  const [night, morning] = sheet.map((r) => validate(r, 6, keys))
  assert.deepEqual([keyOf(night), keyOf(morning)], ['QB01-J01', 'QB02-J02'])
  const ids = people.filter((p) => p.team === night.team).map((p) => p.id)
  const may = {
    ...valid[3],
    confirmed: true,
    crew: ids.slice(0, 6),
  }
  const cover = { date: may.date, key: keyOf(may), cover: ids[6] }
  const blocked = candidates(night, raw[5], [may], [cover]).filter((p) => p.blocked)
  assert.equal(blocked.length, 7)
  assert(blocked.every((p) => p.shifts === 0 && p.heavy === 0))
  assert(candidates(morning, raw[5], [may], [cover]).every((p) => !p.blocked))
  // 6월을 먼저 편성한 뒤 5월의 지원자를 고르는 순서도 확인한다.
  const june = { ...night, crew: [...ids.slice(6, 9)], confirmed: true }
  const later = { ...morning, crew: ['GM050'], confirmed: true }
  const remaining = coverOptions(may, raw[4], [may, june, later], [cover])
  assert.deepEqual(
    remaining.map((p) => [p.id, p.shifts]).sort(),
    ids
      .slice(9)
      .map((id) => [id, 0])
      .sort(),
  )
})
for (const c of cases.port) {
  test('선박 조건 · ' + c.label, () => {
    const r = simulate(c, c.cover ? coverCrew[0].id : undefined)
    assert.equal(stamp(anchorDate, r.end), '2026-04-03T' + c.end + ':00+09:00')
    assert.deepEqual([r.waiting, r.rest, r.work, r.load], [c.wait, c.rest, c.work, c.load])
    assert.equal(r.active + r.waiting + r.rest, r.duty)
    assert.equal(r.duty, r.end - 1140)
    let cursor = 1140
    for (const section of r.parts) {
      assert.equal(section.start, cursor)
      assert(section.end > cursor)
      cursor = section.end
    }
    assert.equal(cursor, r.end)
  })
}
test('집단 공개 · 참여자·응답·근무 건수 구분과 보완 집계 보류', () => {
  const fixed = { unique: 11, pairs: 14, up: 4 }
  for (const c of cases.disclosure) {
    const result = release([c, fixed], [25, 25])
    if (!c.show) assert.equal(result, null, c.label)
    else assert.deepEqual(result[0], { pairs: c.pairs, up: c.up, rate: (c.up * 100) / c.pairs }, c.label)
  }
})
test('개인 기기 · 전날, 자정, 월말, 겹친 구간과 출근 전 24시간 경계', () => {
  assert.equal(time(-75), '22:45')
  assert.equal(stamp('2026-04-01', -75), '2026-03-31T22:45:00+09:00')
  assert.equal(stamp('2026-04-01', -30), '2026-03-31T23:30:00+09:00')
  assert.equal(stamp('2026-04-01', -1440), '2026-03-31T00:00:00+09:00')
  assert.equal(stamp('2026-05-31', 1440), '2026-06-01T00:00:00+09:00')
  const s = mergedSleep([
    { start: -420, end: -270 },
    { start: -75, end: 60 },
    { start: 0, end: 90 },
    { start: 1100, end: 1220 },
  ])
  assert.deepEqual([s.minutes, s.longest, s.blocks.length], [235, 165, 3])
})
