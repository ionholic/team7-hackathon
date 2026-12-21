import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { strFromU8, unzipSync } from 'fflate'
import { groupAt, keyOf, schedule } from '../src/model.ts'
import { headings, toSchedule, validate } from '../src/import.ts'
import { fromTerminal, gradeFrom, terminalColumns, wallMinutes } from '../src/terminal.ts'
import { build, demoExpected, demoRows, templateRows, terminalHeader } from '../scripts/ship-samples.mjs'

const file = (name) => readFileSync(new URL('../public/samples/' + name, import.meta.url))
const parts = (bytes) =>
  Object.fromEntries(Object.entries(unzipSync(bytes)).map(([k, v]) => [k, strFromU8(v)]))
// 브라우저의 DOMParser 대신 같은 규칙으로 첫 시트를 표로 읽는다.
function firstSheet(bytes) {
  const xml = parts(bytes)['xl/worksheets/sheet1.xml']
  const unescape = (s) => s.replace(/&lt;|&gt;|&quot;|&amp;/g, (e) => ({ '&lt;': '<', '&gt;': '>', '&quot;': '"', '&amp;': '&' })[e])
  return [...xml.matchAll(/<row [^>]*>(.*?)<\/row>/g)].map(([, cells]) => {
    const row = []
    for (const [, col, body] of cells.matchAll(/<c r="([A-Z])\d+"[^>]*>(.*?)<\/c>/g))
      row[col.charCodeAt(0) - 65] = unescape(body.match(/<(?:v|t[^>]*)>(.*?)<\/(?:v|t)>/)?.[1] || '')
    return Array.from({ length: Math.max(row.length, 10) }, (_, i) => row[i] || '')
  })
}
const status = (rows, month = 5) => {
  const seen = new Set(schedule(month).map(keyOf))
  return rows.map((r) => {
    const result = validate(r.map(String), month, seen)
    return typeof result === 'string' ? result : '등록 가능'
  })
}

test('저장소의 가상 엑셀은 생성 스크립트 결과와 같다', () => {
  for (const [name, bytes] of Object.entries(build())) {
    assert.deepEqual(parts(file(name)), parts(bytes), name + '를 다시 만드세요')
    assert(parts(bytes)['[Content_Types].xml'].includes('/xl/worksheets/sheet1.xml'))
  }
})

test('가상 엑셀에는 가상 선박과 가상 선사만 있다', () => {
  for (const name of Object.keys(build())) {
    const text = Object.values(parts(file(name))).join('')
    assert(!/아르고|광양|포스코|GWCT|허치슨|HPG/i.test(text), name)
  }
  for (const r of demoRows) assert.match(r[2], /^가상해운\d{2}호$/)
})

test('양식 예시는 모두 등록되고 자정 이후 행은 전날 밤 조를 쓴다', () => {
  assert.deepEqual(status(templateRows), ['등록 가능', '등록 가능'])
  assert.equal(templateRows[1][5], '2026-05-11')
  assert.equal(templateRows[1][8], groupAt(10))
})

test('5월 시연 엑셀은 9건 등록, 중복·빈칸·다음 달 3건 제외', () => {
  const sheet = toSchedule(firstSheet(file('ship-schedule-2026-05-demo.xlsx')), true)
  assert.equal(sheet.note, '')
  assert.deepEqual(sheet.rows, demoRows.map((r) => r.map(String)))
  assert.deepEqual(status(sheet.rows), demoExpected)
  assert.equal(demoExpected.filter((s) => s === '등록 가능').length, 9)
  // 모든 행의 근무조는 그 날짜 밤의 야간조다.
  for (const r of demoRows.slice(0, -1)) assert.equal(r[8], groupAt(+r[5].slice(-2)))
})

test('터미널 선석배정 엑셀은 야간조 구간만 앱 일정으로 바뀐다', () => {
  const sheet = toSchedule(firstSheet(file('terminal-berth-2026-05.xlsx')), true)
  const byKey = Object.fromEntries(sheet.rows.map((r) => [r[0] + '-' + r[1], r]))
  assert.deepEqual(Object.keys(byKey), [
    'VORI-012', 'VPEA-021', 'VAUR-015-1', 'VAUR-015-2', 'VLUN-031', 'VSOL-007', 'VMER-019', 'VZEN-003',
  ])
  // 18:30 시작 → 19:00부터, 물량 800개 / 11시간 → 강도 4
  assert.deepEqual(byKey['VORI-012'], ['VORI', '012', 'VIRTUAL ORION', '컨테이너', '2선석', '2026-05-12', '19:00', '05:30', groupAt(12), '4'])
  // 자정 이후 시작 → 검수일은 16일, 근무조는 15일 밤 조, 06:00에서 자른다.
  assert.deepEqual(byKey['VPEA-021'].slice(5), ['2026-05-16', '01:00', '06:00', groupAt(15), '3'])
  // 이틀 밤에 걸치면 밤마다 한 줄
  assert.deepEqual(byKey['VAUR-015-1'].slice(5), ['2026-05-18', '20:00', '06:00', groupAt(18), '4'])
  assert.deepEqual(byKey['VAUR-015-2'].slice(5), ['2026-05-19', '19:00', '02:00', groupAt(19), '4'])
  assert.equal(byKey['VSOL-007'][9], '5')
  assert.equal(byKey['VLUN-031'][9], '3')
  assert.equal(byKey['VMER-019'][4], '')
  assert.match(sheet.note, /야간 검수 8건/)
  assert.match(sheet.note, /제외한 3건/)
  assert.match(sheet.note, /VIRTUAL CORAL · 야간 작업 없음/)
  assert.match(sheet.note, /VIRTUAL CORAL · 작업 일시 확인/)
  assert.match(sheet.note, /물량이 비어 있는 1척/)
  const results = status(sheet.rows)
  assert.equal(results.filter((s) => s === '등록 가능').length, 7)
  assert.equal(results[sheet.rows.indexOf(byKey['VMER-019'])], '필수 항목 누락')
})

test('터미널 열 이름은 공백과 순서가 달라도 찾고 작업 완료를 출항보다 먼저 쓴다', () => {
  const col = terminalColumns(terminalHeader)
  assert.equal(col.end, terminalHeader.indexOf('작업 완료일시'))
  assert.equal(col.start, terminalHeader.indexOf('작업 시작일시'))
  const short = terminalColumns(['모선명', '선석', '터미널 항차', '접안 일시', '출항 일시'])
  assert.deepEqual([short.vessel, short.berth, short.voyage, short.start, short.end], [0, 1, 2, 3, 4])
  assert.equal(terminalColumns(['선석', '선박명']), null)
})

test('엑셀 날짜 일련번호와 여러 날짜 표기를 같은 분으로 읽는다', () => {
  const at = Date.UTC(2026, 4, 12, 21, 30) / 60000
  const serial = String(at / 1440 + 25569)
  assert.equal(wallMinutes(serial), at)
  for (const v of ['2026/05/12 21:30', '2026-05-12 21:30:00', '2026.5.12 21:30']) assert.equal(wallMinutes(v), at)
  assert.equal(wallMinutes('미정'), null)
  const converted = fromTerminal([
    ['선석', '모선항차', '선박명', '작업시작일시', '작업완료일시', '양하', '선적'],
    ['3', 'vtest-1', '테스트', serial, String((at + 300) / 1440 + 25569), '600', '0'],
  ])
  assert.deepEqual(converted.rows[0], ['VTEST', '1', '테스트', '컨테이너', '3선석', '2026-05-12', '21:30', '02:30', groupAt(12), '5'])
})

test('시간당 물량 기준 예상 강도', () => {
  assert.equal(gradeFrom(0, 600), 3)
  assert.equal(gradeFrom(500, 600), 3)
  assert.equal(gradeFrom(510, 600), 4)
  assert.equal(gradeFrom(910, 600), 5)
})

test('앱 양식은 위쪽 메모 행을 건너뛰고 엑셀 서식 날짜·시각을 바꾼다', () => {
  const date = String(Date.UTC(2026, 4, 9) / 86400000 + 25569)
  const sheet = toSchedule(
    [['가상 자료'], headings, ['AR31', '0509', '가상해운31호', '벌크', '2선석', date, '0.875', '0.125', 'C', '3']],
    true,
  )
  assert.deepEqual(sheet.rows[0].slice(5, 8), ['2026-05-09', '21:00', '03:00'])
  assert.throws(() => toSchedule([['아무 열'], ['값']]), /열 제목/)
  assert.throws(() => toSchedule([headings]), /한 행 이상/)
})
