import { strict as assert } from 'node:assert'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { aggregateStudy, createStudy } from '../scripts/generate-shift-study.mjs'
import { shiftStudy } from '../src/shiftStudy.ts'
import { raw, report } from '../src/model.ts'

test('가상 야간 근무는 운영 표본과 같은 50명과 180건을 사용한다', () => {
  const rows = createStudy()
  assert.equal(rows.length, raw[4].length)
  assert.equal(new Set(rows.map(({ key }) => key)).size, 180)
  assert.equal(new Set(rows.map(({ entry }) => entry.staff)).size, 50)
  assert.deepEqual(rows, createStudy())
  for (const row of rows) {
    assert.equal(row.shift, '야간')
    assert.equal(row.workMinutes + row.waitMinutes + row.actualRestMinutes, 660 + row.extendedMinutes)
    assert.equal(row.actualRestMinutes === 0, Boolean(row.gapCause))
    assert.equal(row.actualRestMinutes === 0, row.entry.rest === '누락')
    if (row.reportedBefore) {
      assert(row.before >= 1 && row.before <= 5)
      assert(row.recovered >= 1 && row.recovered <= 5)
    }
    if (row.after !== undefined) {
      assert(row.reportedBefore)
      assert(row.after >= 1 && row.after <= 5)
    }
  }
})

test('근무 전후 설문 예시와 강도별 휴게 통계는 기존 공개 수치와 일치한다', () => {
  const rows = createStudy()
  const summary = aggregateStudy(rows)
  const published = report(4, raw[4])
  assert.deepEqual(summary.responses, {
    pairs: 140,
    rises: 40,
    rate: 28.6,
    preChecks: 160,
    reactionChecks: 126,
  })
  assert.deepEqual(summary, shiftStudy)
  assert.deepEqual(
    summary.byIntensity.map(({ shifts, pairs, rises, rate, missed, missedRate }) => [
      shifts,
      pairs,
      rises,
      rate,
      missed,
      missedRate,
    ]),
    published.groups.map(({ size, survey, lost, rate }) => [
      size,
      survey.pairs,
      survey.up,
      survey.rate,
      lost,
      rate,
    ]),
  )
  assert.deepEqual(
    summary.byIntensity.map(
      ({ label }) =>
        new Set(
          rows
            .filter((row) => row.entry.level === label && row.after !== undefined)
            .map((row) => row.entry.staff),
        ).size,
    ),
    [38, 42],
  )
})

test('설문과 반응 비교는 참여 집단만 사용하며 너무 작은 집단은 함께 보류한다', () => {
  assert.deepEqual(
    shiftStudy.observations.map(({ groups }) =>
      groups.map(({ shifts, pairs, rises }) => [shifts, pairs, rises]),
    ),
    [
      [
        [26, 23, 10],
        [154, 117, 30],
      ],
      [
        [78, 56, 19],
        [102, 84, 21],
      ],
      [
        [59, 45, 14],
        [101, 95, 26],
      ],
      [
        [26, 21, 8],
        [100, 90, 24],
      ],
    ],
  )
  const rows = createStudy()
  const participants = [...new Set(rows.map((row) => row.entry.staff))].slice(0, 9)
  assert.equal(
    aggregateStudy(rows.filter((row) => participants.includes(row.entry.staff))).observations.length,
    0,
  )
})

test('관리 화면용 집계에는 개인 점수가 없고 가상 행은 별도로 추출할 수 있다', () => {
  const cli = new URL('../scripts/generate-shift-study.mjs', import.meta.url)
  const args = ['--experimental-strip-types', decodeURIComponent(cli.pathname)]
  const checked = spawnSync(process.execPath, [...args, '--check'], { encoding: 'utf8' })
  assert.equal(checked.status, 0, checked.stderr)
  const generated = spawnSync(process.execPath, [...args, '--events'], { encoding: 'utf8' })
  assert.equal(generated.status, 0, generated.stderr)
  const rows = JSON.parse(generated.stdout)
  assert.equal(rows.length, shiftStudy.shifts)
  assert.equal(rows.filter((row) => row.selfCheck !== null).length, shiftStudy.responses.preChecks)
  assert.equal(rows.filter((row) => row.reaction !== null).length, shiftStudy.responses.reactionChecks)
  assert.doesNotMatch(generated.stdout, /GM\d{3}|김민수/)
  assert.doesNotMatch(
    JSON.stringify(shiftStudy),
    /"(staff|selfCheck|sleepMinutes|typicalMs|measuredMs|sampleWorker|fatigue|after)"\s*:/,
  )
})
