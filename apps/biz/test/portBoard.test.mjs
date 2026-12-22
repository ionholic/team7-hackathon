import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseSnapshot, parseHourly, estimate, workDate, clockAt, hr } from '../src/portBoard.ts'
import { statuses, observation } from '../scripts/refresh-port.mjs'
const date = '2026-12-22'
const at = (h) =>
  '2026-12-' + (h < 24 ? '22' : '23') + 'T' + String(h % 24).padStart(2, '0') + ':00:00+09:00'
const vessel = (a, b, boxes) => ({ eta: at(a), etd: b ? at(b) : undefined, boxes })
const shift = (v, type = 'D', hours = []) => estimate(v, hours, date, type)
test('한국 시각 07시가 근무일 경계이고 19시 이후는 익일 06시까지 야간이다', () => {
  assert.equal(workDate(Date.parse(at(7)) - 1), '2026-12-21')
  assert.equal(workDate(Date.parse(at(7))), date)
  const ships = [vessel(6, 7), vessel(7, 18), vessel(19, 30), vessel(30, 34),vessel(18,19)]
  assert.equal(shift(ships).calls.length, 1)
  assert.deepEqual(shift(ships, 'N').calls, [ships[2]])
  assert.equal(clockAt(shift(ships, 'N').end), '06:00')
})
test('정박이 교대 경계를 걸치면 물량도 시간에 맞춰 나누고 중복하지 않는다', () => {
  const v = [vessel(14, 26, 1200)]
  const day = shift(v),
    night = shift(v, 'N')
  assert.deepEqual([day.avg, night.avg, day.perHour, night.perHour], [4/11,7/11,36.36363636,63.63636364])
  assert.equal(shift([vessel(7, 18, 551)]).grade, '보통')
  assert.equal(shift([vessel(7, 18, 991)]).grade, '높음')
})
test('매뉴얼 계산 25시간 ÷ 11시간은 높음, 11시간 ÷ 11시간은 보통', () => {
  const day = shift([vessel(7, 18), vessel(8, 16), vessel(12, 18)])
  assert.equal(day.avg, 25 / 11)
  assert.equal(day.grade, '높음')
  assert.equal(shift([vessel(19, 27), vessel(27, 30)], 'N').grade, '보통')
})
test('비어 있는 표·미정 출항을 낮음으로 만들지 않고 0인 물량은 미확정으로 둔다', () => {
  assert.equal(shift([]).grade, '확인 필요')
  assert.equal(shift([vessel(9), vessel(10, 12)]).grade, '확인 필요')
  assert.equal(shift([vessel(9, 14, 342), vessel(9, 12, 0)]).perHour, null)
})
test('접안 시간에 겹치는 기상만 주의로 표시한다. 직전 1시간 누적 강수의 위치를 확인한다', () => {
  const hours = Array.from({ length: 13 }, (_, i) => ({
    at: Date.parse(at(7)) + i * hr,
    temp: 16,
    wind: i === 1 ? 12 : 1,
    rain: i === 4 ? 1.2 : 0,
    vis: 2000,
  }))
  const v = [vessel(10, 12, 22)]
  const s = shift(v, 'D', hours)
  assert.deepEqual(s.flags, ['비'])
  assert.equal(clockAt(s.attention[0].at), '10:00')
  assert.equal(s.grade, shift(v).grade)
  assert.equal(s.forecast.length, 11)
})
test('시계열 시간대·단위와 관측 누락을 구분한다', () => {
  const raw = {
    timezone: 'Asia/Seoul',
    hourly_units: { temperature_2m: '°C', wind_speed_10m: 'm/s', precipitation: 'mm', visibility: 'm' },
    hourly: {
      time: ['2026-12-22T14:00'],
      wind_speed_10m: [1.2],
      temperature_2m: [2],
      precipitation: [0],
      visibility: [null],
    },
  }
  assert.equal(parseHourly(raw)[0].vis, null)
  assert.throws(() => parseHourly({ ...raw, timezone: 'UTC' }))
  raw.hourly.temperature_2m[0] = null
  assert.equal(parseHourly(raw).length, 0)
  raw.hourly_units.wind_speed_10m = 'km/h'
  assert.throws(() => parseHourly(raw))
})
test('터미널 명시 상태, 기상청 광양시 관측만 읽는다', () => {
  assert.equal(
    statuses(
      `class="berthing1 balloonDivs"><a href=javascript:gotoBonsun('T03','00','ABC001','2026')>`,
    ).get('ABC001'),
    '접안 중',
  )
  const row =
    '<strong>기상실황표</strong>2026.12.22.08:00<tr><td><a href="city-obs.do?stn=266">광양시</a></td>' +
    ['', 18.5, '', '', -0.7, '', '', '', '', '', '북', "<script>writeWindSpeed('0.5', false)</script>"]
      .map((x) => '<td>' + x + '</td>')
      .join('') +
    '</tr>'
  assert.deepEqual(observation(row), {
    time: '2026-12-22T08:00+09:00',
    temp: -0.7,
    visibility: 18.5,
    wind: 0.5,
  })
  assert.throws(() => observation(row.replace('광양시', '광주시')))
})
test('배포 자료는 검증된 항차만 사용하고 중복, 역순 및 음수 물량을 차단한다', () => {
  const doc = JSON.parse(readFileSync('public/port.json', 'utf8')),
    v = doc.feed.vessels[0]
  assert.ok(parseSnapshot(doc).feed.vessels.length > 0)
  for (const vessels of [[v, v], [{ ...v, boxes: -1 }], [{ ...v, etd: v.eta }]])
    assert.throws(() => parseSnapshot({ ...doc, feed: { ...doc.feed, vessels } }))
})
