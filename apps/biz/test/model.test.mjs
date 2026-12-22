import test from 'node:test'
import assert from 'node:assert/strict'
import {
  aprilAssignment,
  decide,
  restartDemo,
  resetDemoProgress,
  sendCorrection,
  trainingLog,
  trainingPlan,
  cargo,
  shipName,
  raw,
  people,
  teams,
  person,
  report,
  burden,
  release,
  records,
  requests,
  candidates,
  coverOptions,
  overlap,
  keyOf,
  schedule,
  staffSummary,
  relief,
  empty,
} from '../src/model.ts'
import { sample, validate } from '../src/import.ts'
test('월별 근무 1건당 고유 식별자 하나, 총 50명', () => {
  assert.equal(people.length, 50)
  assert.equal(new Set(people.map((p) => p.name)).size, 50)
  for (const month of [4, 5]) {
    const list = raw[month]
    assert.equal(new Set(list.map((e) => e.staff)).size, 50)
    assert.equal(new Set(list.map((e) => e.id)).size, list.length)
    assert.equal(list.length, month === 4 ? 180 : 186)
    for (const row of list) {
      assert(person(row.staff))
      assert.equal(row.rest === '지연', row.delay > 0)
      assert(row.first + row.last <= 660 && row.actual >= 1 && row.actual <= 5)
    }
  }
})
test('4월 전후 응답 140건, 전체 휴게 180건 및 5월 고강도 누락률', () => {
  const r = report(4, raw[4])
  assert.deepEqual(r.survey, { pairs: 140, up: 40, rate: 28.6 })
  assert.deepEqual(
    r.groups.map((g) => [g.size, g.survey.pairs, g.survey.up, g.survey.rate, g.lost, g.rate]),
    [
      [80, 60, 24, 40, 16, 20],
      [100, 80, 16, 20, 10, 10],
    ],
  )
  assert.equal(r.lost, 26)
  assert.equal(r.late, 20)
  assert.equal(report(5, raw[5]).groups[0].rate, 10)
})
test('집단 보호는 응답 건수와 참여 인원을 분리하고 보완 집계도 차단', () => {
  const t = { unique: 10, pairs: 32, up: 18 }
  assert.ok(release([t, t], [45, 45]))
  assert.equal(release([t, { ...t, unique: 9 }], [45, 45]), null)
  for (const team of teams) {
    const g = report(4, raw[4], team)
    assert.equal(g.survey, null)
    assert(g.groups.every((l) => l.survey === null))
  }
  assert.equal(release([{ ...t, up: 33 }], [45]), null)
  assert.equal(release([t], [14]), null)
})
test('김민수 4월 2일 야간 8시간 예상 29, 실제 34. 시간 정정은 한 번만 반영', () => {
  const row = raw[4][6]
  assert.equal(person(row.staff).name, '김민수')
  assert.equal(row.first + row.last, 480)
  assert.equal(burden(row, true), 29)
  assert.equal(burden(row), 34)
  const q = requests(4)[0]
  const v = { [q.log.id]: { ...q.proposal, memo: '검수 종료' } }
  const list = records(4, v)
  assert.equal(list.length, 180)
  assert.equal(list.filter((x) => x.id === q.log.id).length, 1)
  assert.equal(staffSummary(raw[4], q.log.staff).minutes - staffSummary(list, q.log.staff).minutes, 30)
  assert.deepEqual(report(4, list), report(4, raw[4]))
})
test('자정과 월말을 걸친 시간 충돌 및 대체자 중복을 제외', () => {
  const jobs = schedule(5),
    s = jobs[6],
    id = keyOf(s)
  assert(overlap(s, relief(s.date)))
  assert(overlap(jobs.at(-1), relief(jobs.at(-1).date)))
  assert(!overlap({ ...s, end: '02:00' }, relief(s.date)))
  const assigned = { ...s, confirmed: true, crew: ['GM001', 'GM004', 'GM005'] }
  const plans = [...jobs.filter((x) => keyOf(x) !== id), assigned]
  const options = coverOptions(assigned, raw[4], plans, [])
  assert(options.every((x) => !assigned.crew.includes(x.id)))
  const other = { ...s, code: 'NEW', confirmed: true, crew: [options[0].id] }
  assert(!coverOptions(assigned, raw[4], [...plans, other], []).some((v) => v.id === options[0].id))
  const actions = [{ key: id, date: s.date, cover: options[1].id }]
  assert(candidates(s, raw[4], plans, actions).find((p) => p.id === options[1].id).blocked)
  assert.equal(empty().plans[5].filter((x) => x.confirmed).length, 5)
})
test('같은 달에 이미 많이 배정된 근무자의 추천 순위를 조정', () => {
  const jobs = schedule(5),
    s = jobs[6]
  const before = candidates(s, raw[4], jobs, [])
  jobs[11].crew = [before[0].id]
  jobs[11].confirmed = true
  assert.notEqual(candidates(s, raw[4], jobs, [])[0].id, before[0].id)
})
test('가져오기에서 기존·행간 중복, 누락, 시간 오류와 다른 달을 차단', () => {
  const keys = new Set(schedule(5).map(keyOf)),
    [a, b, c] = sample(5)
  assert.equal(validate(a, 5, keys), '중복 항차')
  assert.equal(validate(b, 5, keys).team, 'B')
  assert.equal(validate(b, 5, keys), '중복 항차')
  assert.equal(validate(c, 5, keys), '필수 항목 누락')
  assert.match(validate(b, 6, new Set()), /날짜/)
  b[6] = '25:00'
  assert.match(validate(b, 5, new Set()), /시각/)
})

test('4월 시연 배정과 5월 근무 편성에 같은 화물 명칭을 사용', () => {
  const job = aprilAssignment()
  const log = raw[4].find((e) => e.id === trainingLog)
  assert.equal(job.date, '2026-04-04')
  assert.equal(job.team, person(log.staff).team)
  assert(job.crew.includes(log.staff))
  assert.equal(job.vessel, shipName(log))
  const normal = raw[4].find((e) => e.level === '보통')
  const plan = schedule(5).find((s) => s.grade === 3)
  assert.equal(plan.vessel, shipName(normal))
  assert.equal(plan.cargo, cargo(normal))
  assert.equal(plan.cargo, '벌크')
  assert.equal(plan.vessel, '가상해운02호')
})

test('동일 요청함에서 정정 검토, 한 번 승인, 180건 유지, 재시작', () => {
  const base = empty()
  const issued = { ...base, demo: { job: aprilAssignment() } }
  const pending = sendCorrection(issued, 300, 5, '표식 재확인')
  const q = requests(4, pending)[0]
  assert.equal(requests(4, pending).length, 4)
  assert.equal(requests(5, pending).length, 3)
  assert.equal(q.log.id, trainingLog)
  assert.equal(q.field, '시간·강도')
  assert.equal(sendCorrection(pending, 240, 3, '중복 요청'), pending)
  assert.equal(decide(pending, q, '반려', '  '), pending)
  const rejected = decide(pending, q, '반려', '현장 일지 재확인')
  assert.deepEqual(rejected.edits, {})
  assert.deepEqual(restartDemo(rejected), base)
  assert.equal(decide(pending, q, '승인', '  '), pending)
  const approved = decide(pending, q, '승인', '작업 일지 대조')
  assert.equal(decide(approved, q, '반려', '이중 처리'), approved)
  const list = records(4, approved.edits)
  const corrected = list.find((e) => e.id === trainingLog)
  assert.deepEqual([q.log.first, q.log.actual], [270, 4])
  assert.deepEqual([corrected.first, corrected.actual], [300, 5])
  assert.equal(list.length, 180)
  assert.equal(burden(corrected), 34)
  assert.deepEqual(report(4, list), report(4, raw[4]))
  assert.deepEqual(restartDemo(approved), base)
})
test('연결 시연 초기화는 기존 정정과 휴게 지원 편성을 보존', () => {
  const base = empty()
  base.edits[trainingLog] = { first: 225, actual: 4, memo: '시연 전 수정' }
  const job = base.plans[5].find((s) => keyOf(s) === trainingPlan)
  const prior = {
    key: trainingPlan,
    date: job.date,
    cover: 'GM008',
    owner: '야간조 반장',
    due: job.date,
    done: true,
    note: '이전 조치',
  }
  base.actions[5] = [prior]
  const issued = { ...base, demo: { job: aprilAssignment() } }
  assert.equal(sendCorrection(issued, 225, 4, '동일한 값'), issued)
  const pending = sendCorrection(issued, 300, 5, '일지')
  const saved = decide(pending, pending.demo.ticket, '승인', '확인')
  saved.demo.priorPlan = { job, action: prior }
  saved.plans = {
    ...saved.plans,
    5: saved.plans[5].map((s) => (s === job ? { ...job, confirmed: true, crew: ['GM003'] } : s)),
  }
  saved.actions = { ...saved.actions, 5: [{ ...prior, cover: 'GM009', done: false }] }
  assert.deepEqual(restartDemo(JSON.parse(JSON.stringify(saved))), base)
})

test('시연 진행 초기화는 예시 요청을 다시 열고 저장된 기록과 편성을 보존한다', () => {
  const data = empty()
  const sample = requests(4, data)[0]
  data.decisions[sample.requestId] = { status: '승인', reason: '연습' }
  data.decisions['unrelated'] = { status: '승인', reason: '보존' }
  data.edits[trainingLog] = { first: 225, actual: 4, memo: '저장 기록' }
  data.roster = { '2026-05': { GM001: { '2026-05-01': { type: 'N' } } } }
  const input = { ...data, demo: { job: aprilAssignment() } }
  const result = resetDemoProgress(input)
  assert.equal(result.decisions[sample.requestId], undefined)
  assert.deepEqual(result.decisions.unrelated, data.decisions.unrelated)
  assert.equal(result.demo, undefined)
  assert.deepEqual(result.edits, data.edits)
  assert.deepEqual(result.plans, data.plans)
  assert.deepEqual(result.actions, data.actions)
  assert.deepEqual(result.roster, data.roster)
  assert.equal(data.decisions[sample.requestId].status, '승인')
})
