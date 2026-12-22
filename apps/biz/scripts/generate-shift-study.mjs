import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { burden, levels, pct, raw, report, siteWeather } from '../src/model.ts'
import { buildHistory } from '../src/operations.ts'

const output = new URL('../src/shiftStudy.ts', import.meta.url)
const april = raw[4]
const participantsByIntensity = [38, 42]
const period = '2026년 4월'
const minimumParticipants = 10
const gapReasons = ['입항 일정 변경 후 교대 미조정', '호출 교대 인력 공백']

// 반복 실행해도 같은 예시가 나온다. 이름과 실제 센서 기록은 입력하지 않는다.
const randomFor = (key) => {
  let number = 2166136261
  for (const character of key) {
    number = Math.imul(number ^ character.charCodeAt(0), 16777619)
  }
  return ((number ^ (number >>> 16)) >>> 0) / 4294967296
}
const rank = (key, id) => randomFor(key + '-' + id)
const rounded = (value) => Math.round(value * 10) / 10
const bound = (value, lower, upper) => Math.max(lower, Math.min(upper, value))
const count = (rows, isMatch) => rows.filter(isMatch).length
const sizeOf = (rows) => new Set(rows.map((row) => row.entry.staff)).size

function prepareShift({ e, rest, wait, end }, index) {
  // 운영 일지와 선택적으로 응답하는 가상 사전 점검을 준비한다.
  const value = (key) => rank(key, e.id)
  const sleep = 310 + Math.round(value('sleep') * 155)
  const recovered =
    sleep < 360 ? 1 + Math.floor(value('recovered') * 3) : 2 + Math.floor(value('recovered') * 4)
  const before = bound(1 + Math.round((475 - sleep) / 82 + (value('before') - 0.5) * 2.5), 1, 5)
  const typicalMs = 225 + Math.round(rank('reaction-base', e.staff) * 125)
  const preTestMs = Math.round(
    typicalMs * (0.83 + value('reaction') * 0.42 + Number(recovered <= 2) * 0.18),
  )
  const performedTest = value('takes-test') > 0.16
  const possibleAfter = value('after')
  return {
    entry: e,
    shift: '야간',
    key: '가상야간-' + String(index + 1).padStart(3, '0'),
    // 모의 휴게가 부족한 이유를 예시로 부여한다. 일지로 실제 원인을 확인하는 상황을 상정한다.
    gapCause: rest ? null : gapReasons[end > 1800 ? 0 : 1],
    weather: siteWeather(e.month, e.day),
    plannedBurden: burden(e, true),
    actualBurden: burden(e),
    workMinutes: e.first + e.last,
    waitMinutes: wait,
    plannedRestMinutes: 60,
    actualRestMinutes: rest,
    extendedMinutes: end - 1800,
    performedRecheck: e.actual > e.expected,
    sleep,
    recovered,
    before,
    after: undefined,
    reportedBefore: false,
    typicalMs,
    preTestMs,
    performedTest,
    possibleAfter,
  }
}

function chooseParticipants(group, uniqueCount, responseCount) {
  const people = [...new Set(group.map((row) => row.entry.staff))]
  people.sort((a, b) => rank('consent', a) - rank('consent', b))
  const participants = people.slice(0, uniqueCount)
  const selectedStaff = new Set(participants)
  const availableRows = group
    .filter((row) => selectedStaff.has(row.entry.staff))
    .sort((a, b) => rank('response', a.key) - rank('response', b.key))
  const oncePerPerson = participants.map((id) => availableRows.find((row) => row.entry.staff === id))
  const firstRows = new Set(oncePerPerson)
  const remaining = availableRows.filter((row) => !firstRows.has(row))
  return [...oncePerPerson, ...remaining.slice(0, responseCount - uniqueCount)]
}

function simulatedChange(row) {
  // 가상 관찰에 작업·휴게·회복 여건을 섞는다. 실제 데이터에서 추정한 계수는 없다.
  const work = Math.max(0, row.actualBurden - 21) * 0.06
  const rest = ((row.plannedRestMinutes - row.actualRestMinutes) / 60) * 0.9
  const recovery = (5 - row.recovered) * 0.15
  return work + rest + recovery + row.extendedMinutes / 180 + row.possibleAfter * 2.9
}

export function createStudy() {
  const rows = buildHistory(april).shifts.map(prepareShift)
  const published = report(4, april)
  levels.forEach((level, i) => {
    const group = rows.filter((row) => row.entry.level === level)
    const { pairs, up } = published.groups[i].survey
    const paired = chooseParticipants(group, participantsByIntensity[i], pairs)
    const eligible = paired.filter((row) => row.before <= 3)
    eligible.sort((a, b) => simulatedChange(b) - simulatedChange(a))
    const rose = new Set(eligible.slice(0, up))
    const pairedKeys = new Set(paired)
    paired.forEach((row) => {
      row.reportedBefore = true
      const change = rose.has(row)
        ? row.before <= 2 && row.possibleAfter >= 0.72
          ? 3
          : 2
        : [-1, 0, 1][Math.floor(row.possibleAfter * 3)]
      row.after = bound(row.before + change, 1, 5)
    })
    // 전 응답만 있고 퇴근 후 기록을 남기지 않는 경우도 집계한다.
    group
      .filter((row) => !pairedKeys.has(row))
      .sort((a, b) => rank('pre-only', a.key) - rank('pre-only', b.key))
      .slice(0, 10)
      .forEach((row) => {
        row.reportedBefore = true
      })
  })
  return rows
}

const answered = (row) => row.reportedBefore && row.after !== undefined
const slower = (row) => row.preTestMs >= row.typicalMs * 1.2
const rose = (row) => row.after - row.before >= 2

function summary(label, rows) {
  const paired = rows.filter(answered)
  const rises = count(paired, rose)
  const missed = count(rows, (row) => row.actualRestMinutes === 0)
  return {
    label,
    shifts: rows.length,
    pairs: paired.length,
    rises,
    rate: pct(rises, paired.length),
    missed,
    missedRate: pct(missed, rows.length),
  }
}

function compare(label, note, rows, first, second, classifier) {
  const groups = [rows.filter(classifier), rows.filter((row) => !classifier(row))]
  // 비교하는 두 쪽을 함께 확인해 작은 집단을 역산하기 어렵게 한다.
  if (groups.some((group) => sizeOf(group.filter(answered)) < minimumParticipants)) return null
  return { label, note, groups: groups.map((group, i) => summary([first, second][i], group)) }
}

// 같은 사람이 두 강도에서 응답했으면 강도 내 개인 평균을 먼저 내고 각 사람에게 같은 가중치를 준다.
// 상승 여부를 만들 때 쓰는 목표 건수는 여기서 사용하지 않는다.
export function pairedSummary(rows) {
  const completed = rows.filter(answered)
  const pairs = [...new Set(completed.map((x) => x.entry.staff))]
    .map((id) =>
      levels.map((level) => completed.filter((x) => x.entry.staff === id && x.entry.level === level)),
    )
    .filter((groups) => groups.every((group) => group.length))
  if (pairs.length < minimumParticipants) return null
  const mean = (arr, fn) => arr.reduce((sum, x) => sum + fn(x), 0) / arr.length
  return {
    people: pairs.length,
    groups: levels.map((label, i) => ({
      label,
      burden: rounded(mean(pairs, (g) => mean(g[i], (x) => x.actualBurden))),
      delta: rounded(mean(pairs, (g) => mean(g[i], (x) => x.after - x.before))),
      count: pairs.reduce((n, g) => n + g[i].length, 0),
    })),
  }
}

export function aggregateStudy(rows = createStudy()) {
  const pre = rows.filter((row) => row.reportedBefore)
  const tested = pre.filter((row) => row.performedTest)
  const { pairs, rises, rate } = summary(period, rows)
  const comparisons = [
    compare(
      '휴게 누락 여부',
      '예정 휴게 60분을 전혀 갖지 못한 경우를 누락으로 기록합니다. 일부 늦게라도 쉰 경우는 다른 그룹에 포함됩니다.',
      rows,
      '휴게 누락',
      '휴게 실시',
      (row) => row.actualRestMinutes === 0,
    ),
    compare(
      '작업 중 재확인 여부',
      '수량·외관, 번호·봉인 확인에 재대조가 있었던 근무를 분리했습니다. 기본 작업량과 날씨도 다를 수 있습니다.',
      rows,
      '재확인 있었음',
      '재확인 없었음',
      (row) => row.performedRecheck,
    ),
    compare(
      '근무 전 회복감',
      '자가 점검에서 회복감 1~2점을 선택한 근무를 비교했습니다. 퇴근 후 응답까지 남긴 건수를 사용합니다.',
      pre,
      '회복감 1~2점',
      '회복감 3~5점',
      (row) => row.recovered <= 2,
    ),
    compare(
      '근무 전 반응 테스트',
      '평소 응답 시간보다 20% 이상 느린 경우를 나눈 가상 비교입니다. 참여한 응답끼리 비교합니다.',
      tested,
      '평소보다 20% 이상 느림',
      '그 외 완료',
      slower,
    ),
  ]
  const conditions = [
    { label: '맑음', names: ['clear'] },
    { label: '강풍·비·안개', names: ['wind', 'rain', 'fog'] },
  ].map(({ label, names }) => {
    const group = rows.filter((row) => names.includes(row.weather))
    const rechecks = count(group, (row) => row.performedRecheck)
    const delayed = count(group, (row) => row.extendedMinutes > 0)
    return {
      label,
      shifts: group.length,
      rechecks,
      delayed,
      avgWork: rounded(group.reduce((sum, row) => sum + row.actualBurden, 0) / group.length),
    }
  })
  return {
    period,
    workers: sizeOf(rows),
    shifts: rows.length,
    responses: { pairs, rises, rate, preChecks: pre.length, reactionChecks: tested.length },
    byIntensity: levels.map((level) =>
      summary(
        level,
        rows.filter((row) => row.entry.level === level),
      ),
    ),
    observations: comparisons.filter(Boolean),
    paired: pairedSummary(rows),
    weather: conditions,
    gapReasons: gapReasons.map((label) => ({
      label,
      shifts: count(rows, (row) => row.gapCause === label),
    })),
  }
}

function virtualEvents(rows = createStudy()) {
  const workers = [...new Set(rows.map((row) => row.entry.staff))]
  return rows.map((row) => ({
    shiftKey: row.key,
    sampleWorker: '가상참여자-' + String(workers.indexOf(row.entry.staff) + 1).padStart(2, '0'),
    startDate: '2026-04-' + String(row.entry.day).padStart(2, '0'),
    shift: row.shift,
    weather: row.weather,
    expectedGrade: row.entry.expected,
    actualGrade: row.entry.actual,
    performedRecheck: row.performedRecheck,
    plannedBurden: row.plannedBurden,
    actualBurden: row.actualBurden,
    workMinutes: row.workMinutes,
    waitMinutes: row.waitMinutes,
    plannedRestMinutes: row.plannedRestMinutes,
    actualRestMinutes: row.actualRestMinutes,
    extendedMinutes: row.extendedMinutes,
    gapCause: row.gapCause,
    selfCheck: row.reportedBefore
      ? { sleepMinutes: row.sleep, recovered: row.recovered, fatigue: row.before }
      : null,
    reaction:
      row.reportedBefore && row.performedTest
        ? { typicalMs: row.typicalMs, measuredMs: row.preTestMs }
        : null,
    after: row.after ?? null,
  }))
}

export const studySource = (data = aggregateStudy()) =>
  '// 가상 4월 야간 근무 분석 집계. scripts/generate-shift-study.mjs --write로 다시 만듭니다.\n' +
  'export const shiftStudy = ' +
  JSON.stringify(data, null, 2) +
  '\n'

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.argv.includes('--write')) writeFileSync(output, studySource())
  else if (process.argv.includes('--check')) {
    if (readFileSync(output, 'utf8') !== studySource()) {
      console.error('집계 파일을 다시 생성하세요.')
      process.exitCode = 1
    }
  } else {
    const data = process.argv.includes('--events') ? virtualEvents() : aggregateStudy()
    console.log(JSON.stringify(data, null, 2))
  }
}
