import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cases, simulate, coverCrew } from '../src/operations.ts'
import { chains, factors, normalRun, slices } from '../src/fatigueFactors.ts'
import { forecastUrl, nightOf, parseForecast, peak, skyFrom } from '../src/liveWeather.ts'

const close = (a, b) => Math.abs(a - b) < 1e-9

test('요인 분해와 막대 구성의 합이 모든 조건에서 simulate() 부담과 같다', () => {
  let n = 0
  for (const sky of ['clear', 'wind', 'rain', 'fog', 'heat'])
    for (const recheck of [false, true])
      for (let first = 240; first <= 360; first += 15)
        for (let slip = 0; slip <= 180; slip += 15)
          for (const shortage of [false, true])
            for (const split of [false, true])
              for (const cover of [undefined, coverCrew[0].id]) {
                const s = { sky, recheck, first, slip, shortage, split }
                const r = simulate(s, cover)
                const sum = factors(s, r).reduce((a, f) => a + f.value, normalRun.load)
                assert.ok(close(sum, r.load), JSON.stringify(s) + ' ' + sum + ' ≠ ' + r.load)
                const bar = slices(s, r).reduce((a, x) => a + x.value, 0)
                assert.ok(close(bar, r.load), 'slices ' + JSON.stringify(s))
                assert.equal(factors(s, r)[0].value, 0)
                n++
              }
  assert.equal(n, 5 * 2 * 9 * 13 * 2 * 2 * 2)
})

test('발표 숫자는 그대로이고 요인별 몫이 설명과 맞는다', () => {
  const load = (k) => simulate(cases[k]).load
  assert.equal(normalRun.load, 30)
  assert.equal(load('강풍·재확인'), 35)
  assert.equal(load('입항 90분 지연'), 35.5)
  assert.equal(load('휴게 공백'), 38.25)
  const s = cases['휴게 공백']
  const f = Object.fromEntries(factors(s, simulate(s)).map((x) => [x.key, x.value]))
  assert.deepEqual(f, { weather: 0, grade: 5.5, late: 0.5, first: 1.75, rest: 0.5, split: 0 })
  const heat = cases['고온·분할 작업']
  const h = simulate(heat)
  assert.equal(h.extra, 30)
  assert.equal(factors(heat, h).find((x) => x.key === 'split').value, -0.25)
})

test('원인 → 결과 문장은 조건마다 마지막에 결과를 둔다', () => {
  const s = cases['입항 90분 지연']
  const c = chains(s, simulate(s))
  assert.deepEqual(c[0], [
    '벌크선 90분 늦게 입항',
    '준비 여유 30분 사용',
    '검수 1시간 늦게 시작',
    '07:00 퇴근',
  ])
  assert.deepEqual(c[1], ['강풍 12 m/s', '화물 표식 재확인', '첫 검수 4→5점'])
  const small = { ...cases['정상 입항'], slip: 30 }
  assert.deepEqual(chains(small, simulate(small))[0].at(-1), '03:00 검수 그대로')
  const gap = cases['휴게 공백']
  assert.equal(chains(gap, simulate(gap)).at(-1).at(-1), '지원자 배정 필요')
  assert.equal(
    chains(gap, simulate(gap, coverCrew[0].id), { cover: '서민재' }).at(-1).at(-1),
    '휴게 1시간 확보',
  )
  assert.deepEqual(chains(cases['정상 입항'], normalRun), [
    ['정시 입항', '03:00 검수 시작', '06:00 퇴근'],
  ])
  const fog = cases['안개·입항 지연']
  assert.match(chains(fog, simulate(fog))[0][0], /^안개로 /)
  const heat = cases['고온·분할 작업']
  assert.equal(chains(heat, simulate(heat)).at(-1).at(-1), '호출 대기 30분 줄어듦')
  const rain = cases['비·추가 대조']
  assert.match(chains(rain, simulate(rain))[0].join(' '), /젖은 표식 추가 대조/)
})

test('v10 날씨 사례마다 설명 문장이 하나 이상 있고 결과로 끝난다', () => {
  for (const [k, s] of Object.entries(cases)) {
    const c = chains(s, simulate(s))
    assert.ok(c.length >= 1, k)
    for (const line of c) assert.ok(line.length >= 2 && line.every(Boolean), k + ' ' + line)
  }
})

const sample = {
  timezone: 'Asia/Seoul',
  hourly_units: {
    time: 'iso8601',
    wind_speed_10m: 'm/s',
    wind_gusts_10m: 'm/s',
    precipitation: 'mm',
    temperature_2m: '°C',
    visibility: 'm',
  },
  hourly: {
    time: ['2026-12-21T19:00', '2026-12-22T02:00', '2026-12-22T05:00'],
    wind_speed_10m: [6.1, 11.2, 3.0],
    wind_gusts_10m: [8.4, 9.0, null],
    precipitation: [0, 0.4, 1.2],
    temperature_2m: [4.2, 2.1, null],
    visibility: [24000, 800, null],
  },
}

test('Open-Meteo 응답을 근무일 기준 분으로 바꾸고 단위가 다르면 거절한다', () => {
  const hours = parseForecast(sample, '2026-12-21')
  assert.deepEqual(
    hours.map((h) => h.at),
    [1140, 1560, 1740],
  )
  assert.equal(hours[1].gust, 11.2, '순간풍속이 평균보다 낮으면 평균을 쓴다')
  assert.equal(hours[2].gust, 3, '순간풍속이 비면 평균을 쓴다')
  const p = peak(hours, 1140, 1800)
  assert.deepEqual(p, { wind: 11.2, gust: 11.2, rain: 1.2, temp: 4.2, visibility: 0.8, windy: 1 })
  assert.equal(hours[0].visibility, 24, '시정은 m를 km로 바꾼다')
  assert.equal(hours[2].visibility, Infinity, '시정이 비면 제한 없음으로 본다')
  assert.ok(Number.isNaN(hours[2].temp), '기온이 비면 판정에서 뺀다')
  assert.equal(skyFrom(hours, 1140, 1800), 'wind')
  assert.equal(skyFrom(hours, 1600, 1800), 'rain')
  assert.equal(skyFrom(hours, 1100, 1500), 'clear')
  const calm = (o) => [{ at: 1500, wind: 3, gust: 4, rain: 0, temp: 20, visibility: 20, ...o }]
  assert.equal(skyFrom(calm({ visibility: 0.6 }), 1140, 1800), 'fog')
  assert.equal(skyFrom(calm({ temp: 33 }), 1140, 1800), 'heat')
  assert.equal(skyFrom(calm({ temp: 32.9 }), 1140, 1800), 'clear')
  assert.equal(skyFrom(calm({ visibility: 0.6, rain: 2 }), 1140, 1800), 'rain', '비가 안개보다 먼저')
  assert.throws(() =>
    parseForecast(
      { ...sample, hourly_units: { wind_speed_10m: 'km/h', precipitation: 'mm' } },
      '2026-12-21',
    ),
  )
  assert.throws(() => parseForecast({ ...sample, timezone: 'GMT' }, '2026-12-21'))
  assert.throws(() => parseForecast(sample, '2026-12-25'), /날짜/)
})

test('오전 9시 전에는 전날 시작한 야간 근무의 16시~다음 날 10시를 조회한다', () => {
  assert.equal(nightOf(Date.parse('2026-12-22T03:00:00+09:00')), '2026-12-21')
  assert.equal(nightOf(Date.parse('2026-12-22T09:00:00+09:00')), '2026-12-22')
  assert.equal(nightOf(Date.parse('2026-12-31T23:30:00+09:00')), '2026-12-31')
  const url = new URL(forecastUrl('2026-12-31'))
  assert.equal(url.searchParams.get('start_hour'), '2026-12-31T16:00')
  assert.equal(url.searchParams.get('end_hour'), '2027-01-01T10:00')
  assert.equal(url.searchParams.get('wind_speed_unit'), 'ms')
  assert.ok(!/key|token/i.test(url.search))
})
