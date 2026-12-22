import assert from 'node:assert/strict'
import test from 'node:test'
import { headings, reviewRows, toSchedule } from '../src/import.ts'
import { empty, groupAt, keyOf, staffingGap } from '../src/model.ts'
import { gradeFrom, wallMinutes } from '../src/terminal.ts'
import { dayCell, timeCell } from '../src/workbook.ts'
const template = [
  'AR12',
  '0507',
  '가상해운12호',
  '철재',
  '4선석',
  '2026-05-07',
  '19:30',
  '03:30',
  'A',
  '4',
]
test('엑셀 날짜와 소수 시각, 자정 및 0으로 시작하는 항차', () => {
  const typed = template.with(5, '46149').with(6, '0.8125').with(7, '0.14583333333333334')
  assert.deepEqual(toSchedule([['가상 선박'], headings, typed], true).rows, [template])
  assert.equal(dayCell('46149.0'), '2026-05-07')
  assert.equal(timeCell('0'), '00:00')
  assert.equal(timeCell(''), '')
  assert.equal(timeCell('25:00'), '25:00')
})
test('터미널 작업의 이틀 야간 분리와 미정·주간 제외', () => {
  const { rows, note } = toSchedule([
    ['모선항차', '선 박 명', '선석', '작업 시작일시', '작업 완료일시', '양하', '선적'],
    ['VAUR-015', 'VIRTUAL AURORA', '2', '2026-05-18 20:00', '2026-05-20 02:00', '1100', '1000'],
    ['VAUR-016', 'VIRTUAL AURORA', '2', '2026-05-23 06:00', '2026-05-23 19:00', '', ''],
    ['VAUR-017', 'VIRTUAL AURORA', '2', '2026-05-25 19:00', '미정', '', ''],
    ['VCOR-018', 'VIRTUAL CORAL', '3', '2026-05-26 00:30', '2026-05-26 08:30', '', ''],
  ])
  assert.deepEqual(
    rows.map((r) => [r[1], ...r.slice(5)]),
    [
      ['015-1', '2026-05-18', '20:00', '06:00', groupAt(18), '4'],
      ['015-2', '2026-05-19', '19:00', '02:00', groupAt(19), '4'],
      ['018', '2026-05-26', '00:30', '06:00', groupAt(25), '3'],
    ],
  )
  assert.match(note, /제외한 2건/)
  assert.match(note, /물량이 비어 있는 1척/)
})
test('날짜 오류, 미상 항차와 시간당 물량 경계', () => {
  assert.equal(wallMinutes('2026-02-29 23:00'), null)
  assert.equal(wallMinutes('2026.5.7 19:30'), wallMinutes('46149.8125'))
  const { rows } = toSchedule([
    ['선석', '터미널항차', '모선명', '접안일시', '출항일시'],
    ['3', 'VORI', '가상호', '2026-05-07 19:30', '2026-05-07 23:30'],
  ])
  assert.equal(reviewRows(rows, 5, [])[0], '필수 항목 누락')
  assert.deepEqual(
    [0, 50, 51, 90, 91].map((n) => gradeFrom(n, 60)),
    [3, 3, 4, 4, 5],
  )
})
test('겹치는 선박과 선석의 중복을 막고, 앞 행에서 제외한 항차의 올바른 수정을 허용', () => {
  const other = template.with(0, 'AR11').with(2, '가상해운11호').with(4, '04 번 선석')
  const later = other.with(5, '2026-05-08').with(6, '03:30').with(7, '04:30')
  const results = reviewRows(
    [template, template, template.with(1, '0508').with(4, '7선석'), other, later],
    5,
    [],
  )
  assert.deepEqual(
    results.map((i) => (typeof i === 'string' ? i : keyOf(i))),
    ['AR12-0507', '중복 항차', '선박 시간 중복', '선석 시간 중복', 'AR11-0507'],
  )
})
test('다른 달의 같은 선석은 새벽에 겹치고 06시부터 비어 있음', () => {
  const may = reviewRows([template.with(5, '2026-05-31').with(7, '06:00')], 5, [])[0]
  const june = template.with(0, 'AR11').with(5, '2026-06-01').with(6, '02:00').with(7, '03:00')
  const result = reviewRows([june, june.with(6, '06:00').with(7, '07:00')], 6, [may])
  assert.equal(result[0], '선석 시간 중복')
  assert.equal(result[1].start, '06:00')
})
test('동시 필요 인원과 지원자만 합산하고 대체 배정 시점에 따라 다시 계산', () => {
  const data = empty()
  const base = data.plans[5][6]
  const added = reviewRows([template], 5, data.plans[5])[0]
  added.team = base.team
  added.need = 12
  data.plans[5].push(added)
  assert.deepEqual(staffingGap(base, data), { at: '19:30', required: 18, capacity: 17 })
  added.need = 11
  assert.equal(staffingGap(base, data), null)
  data.actions[5].push({ key: keyOf(base), date: base.date, cover: 'GM024' })
  assert.deepEqual(staffingGap(base, data), { at: '익일 02:00', required: 18, capacity: 17 })
  added.end = '02:00'
  assert.equal(staffingGap(base, data), null)
})
