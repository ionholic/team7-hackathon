import test from 'node:test'
import assert from 'node:assert/strict'
import { berthings, completedWork, planned } from '../scripts/refresh-port.mjs'
import { estimateResult } from '../src/autoResult.ts'
import { historyOf } from '../src/observations.ts'
import {
  withObservations,
  checked,
  settle,
  summary,
  resultSheet,
  readSheet,
  score,
} from '../src/monthOps.ts'

const at = (n) => Date.parse('2025-01-01T19:00:00+09:00') + n * 60000
const now = at(400)
const task = {
  key: '2025-01-01/D/kitl-JWON12',
  vessel: 'JAEWON NIKE',
  start: at(0),
  end: at(60),
  eta: at(0),
  published: at(-200),
  grade: 3,
  spans: [],
}
const markup = `<div class="departure1 balloonDivs"><a href="javascript:gotoBonsun('T03','00','JWON12','2025')">JWON12</a><table>모선명 JAEWON NIKE 모선항차(선사항차) JWON12 / 12D 접안시간 2025/01/01 20:15:00 출항시간 2025/01/01 22:55:00</table>`
const detail =
  'JWON12 작업현황 작업시작시간 2025/01/01&nbsp;20:30 작업진척률 100.00 % 작업 종료(예상) 시간 2025/01/01 22:43'
const call = berthings(markup, now)[0]
const completed = completedWork(detail, call)
const hour = (h, dailyRain) => ({
  time: '2025-01-01T' + h + ':00+09:00',
  temp: 12,
  wind: 2,
  visibility: 12,
  dailyRain,
})
const history = historyOf(
  { calls: [completed, call], hours: [hour(19, 1), hour(20, 3), hour(20, 3)] },
  now,
)
test('본선 예정, 진행, 미래 출항과 미완료 작업을 완료 실적으로 사용하지 않는다', () => {
  assert.equal(berthings(markup.replace('departure', 'plan'), now).length, 0)
  assert.equal(berthings(markup, at(50)).length, 0)
  assert.equal(berthings(markup, at(100))[0].departed, undefined)
  assert.equal(completedWork(detail.replace('100.00', '95.00'), call).finished, undefined)
  assert.equal(completedWork(detail.replace('JWON12', 'OTHER'), call).started, undefined)
  assert.equal(completed.finished, at(223))
  assert.equal(history.calls.length, 1)
  assert.equal(history.hours.length, 2)
})
test('교대 경계를 넘는 75분 접안 지연은 60분과 15분으로 나누고 기상은 중복 가산하지 않는다', () => {
  const r = estimateResult(task, history, now)
  assert.equal(r.delay, 60)
  assert.equal(r.work, 0)
  assert.equal(r.weatherMinutes, 60)
  assert.equal(score(task, r), 93)
  const night = estimateResult(
    { ...task, key: task.key.replace('/D/', '/N/'), start: at(60), end: at(235) },
    history,
    now,
  )
  assert.equal(night.delay, 15)
  assert.equal(night.work, 133)
  assert.equal(night.observed, 60)
  assert.equal(night.rainSamples, 0)
  const bad = estimateResult(
    { ...task, start: at(20) },
    { calls: [], hours: [{ ...hour(19, 1), wind: 10, visibility: 0.8, temp: 33 }, hour(20, 2)] },
    now,
  )
  assert.equal(bad.weatherMinutes, 40)
  assert.deepEqual(bad.flags, ['비', '강풍', '저시정', '고온'])
})
test('누락·다른 항차·사후 일정·미래 근무에는 지연 0이나 임의 실적을 부여하지 않는다', () => {
  assert.equal(estimateResult(task, history, at(59)), undefined)
  assert.equal(estimateResult({ ...task, vessel: 'OTHER' }, { ...history, hours: [] }, now), undefined)
  assert.equal(estimateResult({ ...task, key: 'plan' }, history, now), undefined)
  const late = { ...task, published: at(100) }
  assert.equal(estimateResult(late, history, now).delay, undefined)
  const feed = {
    fetchedAt: new Date(at(-10)).toISOString(),
    vessels: [{ name: task.vessel, voyage: 'JWON12', eta: new Date(task.eta).toISOString() }],
  }
  const archived = historyOf({ ...history, plans: planned(feed), hours: [] }, now)
  const r = estimateResult(late, archived, now)
  assert.equal(r.delay, 60)
  assert.equal(r.weatherMinutes, undefined)
  assert.equal(historyOf(history, now + 94 * 86400000).calls.length, 0)
})
test('자동 집계 후 CSV 직접 등록이 우선하며 확정 결산은 이후 갱신에도 유지된다', () => {
  const b = withObservations({ fixed: [task] }, history, now)
  assert.equal(checked(task, b).delay, 60)
  const sheet = resultSheet([task], b)
  assert.deepEqual(sheet[1].slice(5), Array(6).fill(''))
  sheet[1].splice(5, 6, '강풍', '40', '3', '20', '10', '5')
  const manual = readSheet([task], sheet, b).next
  assert.equal(checked(task, withObservations(manual, history, now)).delay, 20)
  const closed = JSON.parse(JSON.stringify(settle([task], b)))
  assert.equal(summary([task], closed).applied, true)
  assert.equal(withObservations(closed, { calls: [], hours: [] }, now), closed)
})
