// 가상 자료만 생성한다. 근로자별 기기 파일은 dist와 Git 작업 트리 밖에서 사용한다.
import { resolve, relative, join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import Papa from 'papaparse'
import { people, raw, report } from '../src/model.ts'
import {
  callTable,
  buildHistory,
  shiftTable,
  stamp,
  offsetDate,
  anchorDate,
  cases,
  simulate,
} from '../src/operations.ts'
import { daySleep, mergedSleep } from '../src/sleep.ts'
import assert from 'node:assert/strict'
const root = fileURLToPath(new URL('../../../', import.meta.url))
const out = resolve(process.argv[2] || join(root, '..', 'outputs', '쉼표_통합시연_v10', '가상데이터'))
if (!relative(root, out).startsWith('../'))
  throw Error('결과 폴더는 Git 저장소 밖의 새 폴더를 지정하세요.')
const ops = join(out, '01_관리자_업무'),
  personal = join(out, '02_개인기기_가상')
for (const path of [ops, personal]) mkdirSync(path, { recursive: true })
function csv(path, name, rows) {
  writeFileSync(
    join(path, name + '.csv'),
    '\ufeff' + Papa.unparse(rows, { escapeFormulae: true }) + '\r\n',
  )
}
const logs = [...raw[4], ...raw[5]],
  h = buildHistory(logs)
csv(ops, '01_검수원', [['코드', '가상 이름', '조'], ...people.map((p) => [p.id, p.name, p.team])])
csv(ops, '02_선박_입출항', callTable(h))
csv(ops, '03_근무_이력', shiftTable(h))
csv(ops, '04_집단_통계', [
  ['월', '예상 강도', '근무', '전후 응답', '피로 2점 이상 상승', '휴게 누락', '휴게 지연'],
  ...[4, 5].flatMap((m) =>
    report(m, raw[m]).groups.map((g) => [
      m,
      g.level,
      g.size,
      g.survey.pairs,
      g.survey.up,
      g.lost,
      g.late,
    ]),
  ),
])
csv(ops, '05_조건_비교', [
  [
    '시나리오',
    '기상',
    '기온(°C)',
    '시정(km)',
    '강수(mm/h)',
    '풍속(m/s)',
    '표식 재확인',
    '입항 지연(분)',
    '퇴근',
    '검수(분)',
    '대기(분)',
    '휴게(분)',
    '작업 부담',
    '대기 포함 비교값',
    '기준 대비(%)',
  ],
  ...Object.entries(cases).map(([name, s]) => {
    const r = simulate(s)
    return [
      name,
      r.sky.name,
      r.sky.temp,
      r.sky.visibility,
      r.sky.rain,
      r.sky.speed,
      s.recheck ? '예' : '아니요',
      s.slip,
      stamp(anchorDate, r.end),
      r.active,
      r.waiting,
      r.rest,
      r.work,
      r.load,
      r.diff,
    ]
  }),
])
let nights = 0,
  blocks = 0
for (const p of people) {
  const rows = [['기준일', '잠든 시각', '깬 시각', '구간(분)', '가상 출처']]
  const work = new Map(h.shifts.filter((s) => s.e.staff === p.id).map((s) => [s.date, s.end - 1440]))
  for (let date = '2026-04-01'; date <= '2026-05-31'; date = offsetDate(date, 1)) {
    const intervals = daySleep(p.id, date)
    const m = mergedSleep(intervals)
    assert(m.minutes > 0 && m.minutes <= 540)
    for (const b of intervals) {
      const end = work.get(offsetDate(date, -1))
      if (end) assert(b.start >= end)
      assert(b.end <= 1140)
      rows.push([
        date,
        stamp(date, b.start),
        stamp(date, b.end),
        b.end - b.start,
        b.start >= 840 ? '직접 입력' : '모의 기기',
      ])
      blocks++
    }
    nights++
  }
  csv(personal, p.id, rows)
}
const info = {
  people: people.length,
  nights,
  blocks,
  shifts: logs.length,
  vessels: new Set(h.calls.map((s) => s.code)).size,
  calls: h.calls.length,
  links: h.calls.reduce((a, c) => a + c.count, 0),
}
writeFileSync(
  join(out, '먼저_읽기.txt'),
  `쉼표 × 쉼표 비즈   |   7팀 가상 데이터
2026년 4~5월 · 한국시간 · 인물과 기록은 모두 가상

검수원 ${info.people}명 / 야간 ${info.shifts}건 / 선박 ${info.vessels}척 / 입출항 ${info.calls}항차
한 근무에서 두 항차를 검수합니다. 항차 연결은 ${info.links}건입니다.
기기별 수면 ${nights}일 / ${blocks}구간입니다. 자정 경과는 날짜를 포함해 비교하세요.

관리자 시연에는 01 폴더만 씁니다. 02 폴더는 각 근로자의 별도 기기를 흉내 낸 생성 예시로, 관리자용 자료와 함께 배포하지 마세요.
수면은 근무일 19시 직전 24시간의 겹치지 않는 구간을 합산합니다. GM001의 4월 2일은 07:45–10:45와 14:10–16:10입니다.
피로 집계는 발표용으로 구성한 별도 집단 표본입니다. 수면에서 피로 통계를 추정하지 않습니다.
선박과 기상은 실시간 정보가 아닙니다. 계산 결과는 교육용으로만 사용합니다.
시연은 쉼표비즈.html의 기상·근무 시연에서 시작합니다. 6개 기상 사례와 별도 휴게 공백 예시 1개를 실었습니다.
`,
)
console.log(info)
