import test from 'node:test'
import assert from 'node:assert/strict'
import { empty } from '../src/model.ts'
import {
  available,
  change,
  key,
  member,
  myId,
  packageForCoach,
  record,
  referenceDay as day,
} from '../src/roster.ts'
import {
  job,
  ledger,
  ledgerCsv,
  nextNight,
  nightHours,
  periods,
  processWatch,
  publicMean,
  resetNight,
  reviewSignal,
  sampleRest,
  slotsLoad,
  spread,
  tick,
  weekly,
  who,
} from '../src/watch.ts'
import {
  assignment,
  berthOverlap,
  freshBoard,
  forecastAt,
  parseWeather,
  sampleFeed,
  sortBoard,
} from '../src/portFeed.ts'

const run = (s, ...events) => events.reduce(processWatch, s)

test('발표 원안에서 입항·접안·검수 시각과 실작업 시간의 근거를 재현한다', () => {
  const x = job(empty())
  assert.deepEqual([x.arrival, x.berth, x.start, x.now, x.finish].map(tick), [
    '22:00',
    '22:30',
    '23:00',
    '01:40',
    '03:15',
  ])
  assert.deepEqual([x.work, x.checking, x.standby, x.other, x.rest], [220, 160, 90, 30, 0])
  assert.equal(x.clash(6), 60)
  assert.equal(x.clash(8), 0)
  assert.equal(job({ watch: { delay: 0 } }).clash(6), 0)
  assert.equal(job({ watch: { delay: 120, recheck: true } }).clash(8), 15)
})

test('요청, 승인, 배정 확인, 실제 시작, 복귀를 구분하고 중복 처리를 막는다', () => {
  const pending = run(empty(), '요청')
  assert.equal(job(pending).free, 5)
  assert.equal(job(pending).at, 360)
  assert.equal(run(pending, '요청', '휴게 시작'), pending)
  for (const action of ['반려', '철회']) assert.equal(job(run(pending, action)).at, 360)
  const approved = run(pending, '승인')
  assert.equal(job(approved).at, 480)
  assert.equal(slotsLoad(approved.roster, day).at(-1).free, 4)
  assert.equal(job(approved).rest, 0)
  assert.equal(run(approved, '복귀 확인', '휴게 시작'), approved)
  const started = run(approved, '확인', '휴게 시작')
  assert.equal(job(started).state, '휴게 중')
  assert.equal(run(started, '휴게 시작', '요청'), started)
  const done = run(started, '복귀 확인')
  assert.equal(run(done, '복귀 확인'), done)
  assert.equal(job(done).state, '이행 확인')
  assert.equal(job(done).rest, 60)
  assert.equal(change(done.roster, day, myId, { kind: '변경', to: 7 }), done.roster)
  assert.equal(resetNight(done).roster[key(day, myId)], undefined)
  assert.doesNotMatch(
    JSON.stringify(packageForCoach(done.roster, '2026-12', who)),
    /actual|수면|tired|fatigue|rating|request|미확인/,
  )
})
test('예정 종료가 지났어도 이행으로 간주하지 않고 대체 휴게 이력 유지', () => {
  const missed = run(empty(), '미확인 재현')
  assert.equal(job(missed).state, '이행 미확인')
  assert.equal(job(missed).rest, 0)
  assert.equal(ledger(missed)[0].done, false)
  assert.equal(job(run(missed, '확인', '휴게 시작')).rest, 0)
  const done = run(missed, '요청', '승인', '확인', '휴게 시작', '복귀 확인')
  const csv = ledgerCsv(done)
  assert.equal(csv.length, 18)
  assert(csv.every((row) => row.length === csv[0].length))
  assert.equal(csv[1][16], 170)
  assert.equal(csv[1].at(-1), '2026-12-22 03:00')
  assert.equal(csv[1][11], '2026-12-22 04:00')
  assert.equal(csv[1][12], '2026-12-22 05:00')
  assert.equal(csv[2][13], '')
  assert.doesNotMatch(JSON.stringify(csv), /수면|자가|피로|김민수|건강|rating|sleep|fatigue/)
})
test('작업 중 휴게를 차감하고 지연, 재확인, 휴게 변경 조합에서 분 단위 보존', () => {
  for (const units of [110, 130, 150, 170, 190, 210])
    for (const delay of [0, 60, 90, 120])
      for (const recheck of [true, false])
        for (const slot of [6, 7, 8]) {
          const data = empty()
          data.watch = { delay, recheck, units }
          data.roster = slot === 6 ? {} : change({}, day, myId, { kind: '변경', to: slot })
          const end = run(data, '확인', '휴게 시작', '복귀 확인')
          const x = job(end)
          assert.equal(x.rest, 60)
          assert.equal(x.work + x.standby + x.rest + x.other, x.now)
          assert.equal(x.checking, Math.min(x.finish, x.now) - x.start - x.clash(slot))
          assert(x.other >= 0)
        }
})
test('승인 직전 04시 지원 인력이 소진된 경우 보류', () => {
  const v = run(empty(), '요청')
  for (let n = 2; n <= 6; n++) v.roster = change(v.roster, day, 'GM00' + n, { kind: '변경', to: 8 })
  assert.equal(job(v).free, 0)
  assert.equal(run(v, '승인'), v)
  assert.equal(job(v).pending, true)
})
test('다음 차수는 확인된 근로자와 진행 중 요청을 제외한다. 1명 예비를 남기고 지원 부족을 차단', () => {
  const s = spread({})
  assert.deepEqual(
    s.before.map((x) => x.count),
    [0, 4, 4, 4, 0],
  )
  assert.deepEqual(
    s.after.map((x) => x.count),
    [2, 3, 3, 3, 1],
  )
  assert.deepEqual(
    s.after.map((x) => x.free),
    [1, 2, 2, 2, 4],
  )
  const full = change(s.proposed, nextNight, 'GM006', { kind: '변경', to: 4 })
  assert.equal(available(full, nextNight, member('GM007'), 4), false)
  assert.equal(available(full, nextNight, member('GM013'), 4), false)
  assert.equal(spread(s.proposed).changes.length, 0)
  const locked = change({}, nextNight, myId, { kind: '확인' })
  const pending = change(locked, nextNight, 'GM002', { kind: '요청', to: 8 })
  const active = spread(pending)
  assert.equal(record(active.proposed, nextNight, who).slot, 6)
  assert.equal(active.proposed[key(nextNight, 'GM002')].request.state, '검토 중')
  assert.deepEqual(resetNight({ ...empty(), roster: active.proposed }).roster, pending)
})
test('미기록과 0시간 수면, 자정 넘김, 잘못된 구간을 분리한다', () => {
  assert.equal(nightHours({ ...sampleRest, from: '23:00', until: '06:00' }), 420)
  assert.equal(nightHours({ ...sampleRest, from: '18:00', until: '07:00' }), null)
  assert.equal(nightHours({ ...sampleRest, from: '23:00', until: '23:00' }), null)
  assert.equal(nightHours({ ...sampleRest, from: '23:70', until: '06:00' }), null)
  const a = weekly({ ...sampleRest, mode: 'none' }),
    b = weekly({ ...sampleRest, mode: 'blank' })
  assert.equal(a.today, 0)
  assert.equal(a.count, 7)
  assert.equal(b.today, null)
  assert.equal(b.count, 6)
  assert(a.mean < b.mean)
})
test('공유 집계는 참여자 10명과 유효 범위를 확인한다', () => {
  assert.equal(publicMean({ n: 9, minutes: 3000, fatigue: 30 }), null)
  assert.equal(publicMean({ n: 10, minutes: 3500, fatigue: 54 }), null)
  assert.equal(publicMean({ n: 10, minutes: 3500, fatigue: 30 }).sleep, 350)
  assert.equal(reviewSignal(null, periods[0].mean), '비교 보류')
  assert.equal(reviewSignal(periods[2].mean, periods[3].mean), '교대 여력 우선 검토')
})
test('공개 선석표는 08시 기준으로 야간 교대를 구분하고 접안·출항 경계가 겹치지 않는다', () => {
  const [a, b] = sampleFeed.vessels
  assert.equal(assignment({ ...a, eta: '2026-12-22T07:59:00+09:00' }).date, day)
  assert.equal(assignment({ ...a, eta: '2026-12-22T08:00:00+09:00' }).date, nextNight)
  assert.equal(assignment({ ...a, eta: '2026-12-22T20:00:00+09:00' }).type, 'N')
  assert.equal(berthOverlap(sampleFeed, b).calls, 2)
  assert.equal(berthOverlap(sampleFeed, { ...b, eta: a.etd }).calls, 1)
  assert.equal(sortBoard(freshBoard(sampleFeed))[0].name, a.name)
  assert.throws(() => freshBoard({ ...sampleFeed, vessels: [] }))
  assert.throws(() => freshBoard({ ...sampleFeed, vessels: [{ ...a, etd: a.eta }] }))
})
test('기상 조회는 단위, 누락, 시간대와 기준일을 확인하고 다른 날의 기상을 끌어오지 않는다', () => {
  const units = { temperature_2m: '°C', wind_speed_10m: 'm/s', precipitation: 'mm' }
  const current = { time: '2026-12-22T02:00', temperature_2m: 1, wind_speed_10m: 2, precipitation: 0 }
  const raw = {
    timezone: 'Asia/Seoul',
    current_units: units,
    hourly_units: units,
    current,
    hourly: Object.fromEntries(Object.entries(current).map(([k, v]) => [k, [v]])),
  }
  const f = parseWeather(raw)
  assert.equal(forecastAt(f, '2026-12-22T02:35:00+09:00').wind, 2)
  assert.equal(forecastAt(f, '2026-12-21T02:35:00+09:00'), undefined)
  assert.throws(() => parseWeather({ ...raw, timezone: 'UTC' }))
  assert.throws(() => parseWeather({ ...raw, current: { ...current, precipitation: null } }))
  assert.throws(() => parseWeather({ ...raw, current_units: { ...units, wind_speed_10m: 'km/h' } }))
})
