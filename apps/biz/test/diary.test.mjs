import test from 'node:test'
import assert from 'node:assert/strict'
import {
  diaryDates,
  diaryEditError,
  diaryStats,
  planTimes,
  sampleDiary,
  sleepMinutes,
} from '../src/focus/diary.ts'
import { duty } from '../src/roster.ts'

test('7일 개인 예시는 A조 근무와 겹치지 않고 21일 수면은 5시간 30분이다', () => {
  const week = diaryStats(sampleDiary)
  assert.deepEqual(week, { minutes: [405, 435, 330, 390, 465, 440, 330], average: 399, count: 7 })
  const minuteAt = (date, clock) => date * 1440 + Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3))
  const shifts = Array.from({ length: 8 }, (_, i) => 14 + i).flatMap((date) => {
    const shift = duty(`2026-12-${date}`, 'A')
    if (shift === 'OFF') return []
    return [
      shift === 'N'
        ? [minuteAt(date, '20:00'), minuteAt(date + 1, '08:00')]
        : [minuteAt(date, '08:00'), minuteAt(date, '20:00')],
    ]
  })
  sampleDiary.forEach((entry, i) => {
    const date = diaryDates[i]
    const start = minuteAt(date - Number(entry.previousDay), entry.from)
    const end = minuteAt(date, entry.until)
    assert.ok(shifts.every(([shiftStart, shiftEnd]) => end <= shiftStart || start >= shiftEnd))
  })
})

test('미기록은 평균에서 빠지고 못 잔 날의 0시간은 평균에 포함된다', () => {
  const period = sampleDiary.at(-1)
  assert.deepEqual(diaryStats([{ mode: 'blank' }, period]), {
    minutes: [null, 330],
    average: 330,
    count: 1,
  })
  assert.deepEqual(diaryStats([{ mode: 'none' }, period]), { minutes: [0, 330], average: 165, count: 2 })
  assert.deepEqual(diaryStats([{ mode: 'blank' }]), { minutes: [null], average: null, count: 0 })
})

test('자정 넘김은 전날을 명시하고 유효하지 않거나 겹친 구간은 저장을 막는다', () => {
  const period = { mode: 'period', from: '23:25', until: '06:10', previousDay: true }
  assert.equal(sleepMinutes(period), 405)
  assert.equal(sleepMinutes({ ...period, previousDay: false }), null)
  assert.equal(sleepMinutes({ ...period, from: '06:10' }), null)
  assert.equal(sleepMinutes({ ...period, until: '' }), null)
  assert.equal(sleepMinutes({ ...period, from: '24:00' }), null)
  const entries = [
    { mode: 'period', from: '18:00', until: '23:45', previousDay: false },
    { mode: 'blank' },
  ]
  assert.match(diaryEditError(entries, 1, period), /겹쳐요/)
  assert.equal(diaryEditError(entries, 1, { ...period, from: '23:45' }), '')
  assert.match(diaryEditError(entries, 1, { ...period, until: '' }), /시각을 확인/)
})

test('계획은 08:00 퇴근과 20:00 출근 사이에서 계산한다', () => {
  assert.deepEqual(planTimes(90, 420), { start: 570, end: 990, beforeShift: 210 })
  assert.deepEqual(planTimes(120, 480), { start: 600, end: 1080, beforeShift: 120 })
  assert.equal(planTimes(90, 631), null)
  assert.equal(planTimes(-1, 420), null)
  assert.equal(planTimes(90, 0), null)
  assert.equal(planTimes(NaN, 420), null)
  assert.equal(planTimes(90, 7.5), null)
})
