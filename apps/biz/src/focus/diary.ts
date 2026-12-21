type SleepPeriod = { mode: 'period'; from: string; until: string; previousDay: boolean }
export type SleepEntry = SleepPeriod | { mode: 'none' | 'blank' }

export const diaryDates = Array.from({ length: 7 }, (_, i) => 15 + i)

export const sampleDiary: readonly SleepEntry[] = [
  { mode: 'period', from: '02:00', until: '08:45', previousDay: false },
  { mode: 'period', from: '09:00', until: '16:15', previousDay: false },
  { mode: 'period', from: '09:00', until: '14:30', previousDay: false },
  { mode: 'period', from: '23:00', until: '05:30', previousDay: true },
  { mode: 'period', from: '23:15', until: '07:00', previousDay: true },
  { mode: 'period', from: '23:00', until: '06:20', previousDay: true },
  { mode: 'period', from: '01:00', until: '06:30', previousDay: false },
]

function parseClock(value: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return NaN
  const [hours, minutes] = value.split(':').map(Number)
  return hours * 60 + minutes
}

export function sleepMinutes(entry: SleepEntry): number | null {
  if (entry.mode !== 'period') return entry.mode === 'none' ? 0 : null
  const minutes = parseClock(entry.until) - parseClock(entry.from) + (entry.previousDay ? 1440 : 0)
  return minutes > 0 && minutes < 1440 ? minutes : null
}

export function diaryStats(entries: readonly SleepEntry[]) {
  const minutes = entries.map(sleepMinutes)
  const recorded = minutes.filter((value): value is number => value !== null)
  const average = recorded.length
    ? Math.round(recorded.reduce((sum, value) => sum + value, 0) / recorded.length)
    : null
  return { minutes, count: recorded.length, average }
}

export function diaryEditError(entries: readonly SleepEntry[], index: number, entry: SleepEntry) {
  if (entry.mode !== 'period') return ''
  const minutes = sleepMinutes(entry)
  if (minutes === null) return '잠든 날과 시각을 확인해 주세요. 수면 구간은 24시간보다 짧아야 해요.'

  const end = index * 1440 + parseClock(entry.until)
  const start = end - minutes
  const overlaps = entries.some((other, i) => {
    if (i === index || other.mode !== 'period') return false
    const duration = sleepMinutes(other)
    if (duration === null) return false
    const otherEnd = i * 1440 + parseClock(other.until)
    return start < otherEnd && end > otherEnd - duration
  })
  return overlaps ? '다른 날에 입력한 수면 구간과 겹쳐요. 날짜와 시각을 확인해 주세요.' : ''
}

export function planTimes(travel: number, sleep: number) {
  const start = 8 * 60 + travel
  const end = start + sleep
  const beforeShift = 20 * 60 - end
  if (
    !Number.isInteger(travel) ||
    !Number.isInteger(sleep) ||
    travel < 0 ||
    sleep <= 0 ||
    beforeShift < 0
  ) {
    return null
  }
  return { start, end, beforeShift }
}

export function clock(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

export function durationLabel(minutes: number | null) {
  if (minutes === null) return '미기록'
  if (minutes === 0) return '0시간'
  const hours = Math.floor(minutes / 60)
  const remaining = minutes % 60
  return [hours > 0 && `${hours}시간`, remaining > 0 && `${remaining}분`].filter(Boolean).join(' ')
}
