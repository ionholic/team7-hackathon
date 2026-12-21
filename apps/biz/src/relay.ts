import { coverCrew, type Dispatch } from './operations.ts'
import { time } from './model.ts'

// 4월 3일 02:00–03:00의 호출 교대만 기록한다. 시각은 자정 이후 분 단위.
export const opening = 120
export const closing = 180
export type Reply = '가능' | '불가'
export type FieldRecord =
  | { state: 'missed' }
  | { state: 'started'; start: number }
  | { state: 'returned'; start: number; finish: number }

export function assignRelay(live: Dispatch, id: string, qualified: boolean): Dispatch {
  if (
    live.cover ||
    !qualified ||
    live.replies?.[id] !== '가능' ||
    !(live.requested || live.conditions.shortage) ||
    !coverCrew.some((p) => p.id === id)
  )
    return live
  return { ...live, version: live.version + 1, cover: id, seen: false, field: undefined }
}

export function recordRelay(
  live: Dispatch,
  action: 'start' | 'return' | 'miss' | 'clear',
  minute?: number,
): Dispatch {
  if (!live.cover || !live.seen) return live
  const previous = live.field
  if (action === 'clear') return { ...live, field: undefined }
  if (action === 'miss' && !previous) return { ...live, field: { state: 'missed' } }
  if (minute === undefined || !Number.isInteger(minute) || minute < opening || minute > closing)
    return live
  if (action === 'start' && !previous && minute < closing)
    return { ...live, field: { state: 'started', start: minute } }
  if (action === 'return' && previous?.state === 'started' && minute > previous.start)
    return { ...live, field: { state: 'returned', start: previous.start, finish: minute } }
  return live
}

export function fieldNote(record?: FieldRecord) {
  if (!record) return '현장 인계 확인 필요'
  if (record.state === 'missed') return '휴게 미실시 · 0분'
  if (record.state === 'started') return time(record.start) + ' 인계 · 복귀 확인 필요'
  const minutes = record.finish - record.start
  return '복귀 완료 · 휴게 ' + minutes + '분' + (minutes < 60 ? ' · ' + (60 - minutes) + '분 부족' : '')
}
