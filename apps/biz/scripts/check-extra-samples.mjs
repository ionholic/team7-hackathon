// 로컬 합성 패키지를 읽기만 한다. 생성기나 앱의 날짜·집계 함수를 가져오지 않는다.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import Papa from 'papaparse'
const root = resolve(
  process.argv[2] ||
    fileURLToPath(new URL('../../../../outputs/쉼표_통합시연_v10/가상데이터/', import.meta.url)),
)
const ops = join(root, '01_관리자_업무')
const personal = join(root, '02_개인기기_가상')
function rows(folder, file) {
  const parsed = Papa.parse(readFileSync(join(folder, file), 'utf8'), {
    header: true,
    skipEmptyLines: true,
  })
  assert.deepEqual(parsed.errors, [], file)
  assert(parsed.data.length > 0, file)
  const cols = parsed.meta.fields.join('|')
  if (folder === ops) assert.doesNotMatch(cols, /수면|졸림|잠든|깬 시각|개인 피로|원응답/)
  else assert.equal(cols, '기준일|잠든 시각|깬 시각|구간(분)|가상 출처')
  return parsed.data
}
function unique(list, key, expected) {
  const map = new Map(list.map((x) => [x[key], x]))
  assert.equal(map.size, list.length, key + ' 중복')
  assert.equal(map.size, expected, key + ' 건수')
  return map
}
function at(t) {
  assert.match(t, /^\d{4}-\d\d-\d\dT[012]\d:\d\d:00\+09:00$/)
  const m = Date.parse(t) / 60000
  assert(Number.isInteger(m), '유효하지 않은 KST 일시')
  assert.equal(new Date((m + 540) * 60000).toISOString().slice(0, 19), t.slice(0, 19))
  return m
}
const people = unique(rows(ops, '01_검수원.csv'), '코드', 50)
const calls = unique(rows(ops, '02_선박_입출항.csv'), '항차 키', 182)
const shifts = unique(rows(ops, '03_근무_이력.csv'), '근무 키', 366)
const monthly = new Map(),
  links = new Map(),
  workByPerson = new Map()
const overlap = ([a, b], [c, d]) => a < d && b > c
const seen = []
for (const [key, c] of calls) {
  const times = ['실제 입항', '실제 접안', '검수 시작', '검수 종료', '실제 출항'].map((col) =>
    at(c[col]),
  )
  assert(
    times.slice(1).every((x, i) => x > times[i]),
    key,
  )
  const span = [times[1], times[4]]
  for (const other of seen) {
    if (other.call['선박 코드'] === c['선박 코드'] || other.call['선석'] === c['선석'])
      assert(!overlap(other.span, span), '동시간대 선박 또는 선석 중복 ' + key)
  }
  seen.push({ call: c, span })
}
for (const [key, s] of shifts) {
  const id = s['검수원 코드']
  assert.equal(people.get(id)?.['조'], s['근무조'])
  const from = at(s['근무 시작']),
    to = at(s['근무 종료'])
  assert.equal(key, s['근무 시작'].slice(0, 10) + '_' + id)
  const work = workByPerson.get(id) ?? []
  assert(!work.some((w) => overlap(w, [from, to])))
  work.push([from, to])
  workByPerson.set(id, work)
  const first = +s['첫 실작업(분)'],
    last = +s['다음 실작업(분)'],
    wait = +s['대기(분)'],
    rest = +s['휴게(분)']
  assert([first, last, wait, rest].every((v) => Number.isInteger(v) && v >= 0))
  assert.equal(first + last + wait + rest, to - from, key)
  assert.equal((+s['첫 실제 강도'] * first + +s['다음 강도'] * last) / 60, +s['실제(점·시간)'])
  assert.equal(+s['첫 예상 강도'] * 5 + 9, +s['예상(점·시간)'])
  const callIDs = [s['첫 항차'], s['두 번째 항차']]
  assert.notEqual(...callIDs)
  for (const [idx, k] of callIDs.entries()) {
    const call = calls.get(k)
    assert(call, key + ' 항차 미연결')
    const a = at(call['검수 시작']),
      b = at(call['검수 종료'])
    assert(a >= from && b <= to && b - a >= (idx ? last : first), key + ' 검수 범위')
    links.set(k, (links.get(k) ?? 0) + 1)
  }
  // 안개 등으로 늦어진 두 번째 검수는 예정 휴게 뒤에 추가 호출 대기를 둔다.
  const second = calls.get(callIDs[1])
  const drift = Math.max(0, at(second['실제 입항']) - at(second['예정 입항']) - 30)
  assert.equal(+s['06시 이후 추가 대기(분)'],drift)
  assert.equal(at(second['검수 종료']), to)
  assert.equal(to - from, 660 + drift)
  const status = s['휴게 상태']
  if (!rest) {
    assert.equal(status, '누락')
    assert.equal(s['휴게 시작'], '')
  } else {
    const start = at(s['휴게 시작'])
    assert.equal(start + rest + drift, to - last)
    assert(start >= from + first)
    assert.equal(status, start > from + 420 ? '지연' : '정상')
  }
  const group = Number(s['근무 시작'].slice(5, 7)) + '/' + (+s['첫 예상 강도'] >= 4 ? '높음' : '보통')
  const counts = monthly.get(group) ?? [0, 0, 0]
  counts[0]++
  counts[1] += Number(status === '누락')
  counts[2] += Number(status === '지연')
  monthly.set(group, counts)
}
for (const [k, c] of calls) assert.equal(links.get(k), +c['검수원 수'], k)
const aggregated = rows(ops, '04_집단_통계.csv')
const baseline = {
  '4/높음': [80, 16, 12, 60, 24],
  '4/보통': [100, 10, 8, 80, 16],
  '5/높음': [80, 8, 9, 66, 20],
  '5/보통': [106, 9, 8, 86, 17],
}
assert.equal(aggregated.length, 4)
assert.equal(new Set(aggregated.map((g) => g['월'] + '/' + g['예상 강도'])).size, 4)
for (const g of aggregated) {
  const key = g['월'] + '/' + g['예상 강도']
  const summary = ['근무', '휴게 누락', '휴게 지연', '전후 응답', '피로 2점 이상 상승'].map((k) => +g[k])
  assert.deepEqual(summary.slice(0, 3), monthly.get(key))
  // 응답은 별도 집단 예시다. 발표용 표본과만 대조하고 근무·수면에서 역산하지 않는다.
  assert.deepEqual(summary, baseline[key])
}
const comparison = rows(ops, '05_조건_비교.csv')
assert.equal(comparison.length, 7)
assert.deepEqual(
  comparison.map((c) => c['기상']),
  ['맑음', '강풍', '비', '안개', '고온', '강풍', '비'],
)
assert.deepEqual(
  comparison.map((c) => Number(c['작업 부담'])),
  [29, 34, 31, 29, 29, 34, 36.5],
)
for (const r of comparison) {
  const duration = at(r['퇴근']) - at('2026-04-02T19:00:00+09:00')
  const active = +r['검수(분)'],
    wait = +r['대기(분)'],
    rest = +r['휴게(분)']
  assert.equal(duration, active + wait + rest)
  assert.equal(duration, 660 + Math.max(0, +r['입항 지연(분)'] - 30))
  const work = ((active - 180) * (r['표식 재확인'] === '예' ? 5 : 4)) / 60 + 9
  assert.equal(work, +r['작업 부담'])
  assert.equal(work + wait / 120, +r['대기 포함 비교값'])
}
console.log(
  '관리자 5개 표 · 50명, 근무 366건, 항차 182개, 연결 732건, 집단별 휴게·표본 및 조건 비교 통과',
)
let days = 0,
  blocks = 0,
  prior = 0
assert.equal(readdirSync(personal).filter((n) => n.endsWith('.csv')).length, people.size)
for (const id of people.keys()) {
  const daily = new Map(),
    segments = []
  for (const r of rows(personal, id + '.csv')) {
    const day = r['기준일'],
      cut = at(day + 'T19:00:00+09:00')
    const start = at(r['잠든 시각']),
      end = at(r['깬 시각'])
    assert(day >= '2026-04-01' && day <= '2026-05-31')
    assert(cut - 1440 <= start && start < end && end <= cut)
    assert.equal(end - start, +r['구간(분)'])
    assert(!workByPerson.get(id).some((w) => overlap(w, [start, end])), '근무 중 수면')
    assert(!segments.some((q) => overlap(q, [start, end])), '기기 구간 중복')
    segments.push([start, end])
    daily.set(day, (daily.get(day) ?? 0) + end - start)
    if (r['잠든 시각'].slice(0, 10) < day) prior++
    blocks++
  }
  assert.equal(daily.size, 61)
  assert([...daily.values()].every((m) => m > 0 && m <= 540))
  if (id === 'GM001') assert.equal(daily.get('2026-04-02'), 300)
  days += daily.size
}
assert.deepEqual([days, blocks, prior], [3050, 3815, 762])
console.log(
  '개인기기 50개 파일 · 3,050일, 3,815구간, 전날 시작 762건, 시각·길이 일치, 근무 및 구간 중복 0건',
)
