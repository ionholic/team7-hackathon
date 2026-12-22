import { offsetDate } from './operations.ts'
import { kst, workDate, type DutyKind, type WatchInfo } from './portBoard.ts'

type Filters = { date: string; kind: DutyKind; query: string; all: boolean; hourly: boolean }
let last: Filters | undefined
let briefing: WatchInfo | undefined
function stored(key: string) {
  try {
    return JSON.parse(sessionStorage.getItem(key) || 'null')
  } catch {
    return null
  }
}
function remember(key: string, v: unknown) {
  try {
    sessionStorage.setItem(key, JSON.stringify(v))
  } catch {
    /* 이 탭의 메모리로 유지 */
  }
}
export function initialBoard(now = Date.now()): Filters {
  const day = workDate(now),
    h = Number(kst(now).slice(11, 13))
  const v = history.state?.portView ?? last ?? stored('kit.filters.v2')
  if (
    v &&
    ['D', 'N'].includes(v.kind) &&
    typeof v.query === 'string' &&
    typeof v.date === 'string' &&
    v.date >= offsetDate(day, -1) &&
    v.date <= offsetDate(day, 31) &&
    /^\d{4}-\d\d-\d\d$/.test(v.date)
  )
    return v
  return { date: day, kind: h >= 7 && h < 19 ? 'D' : 'N', query: '', all: false, hourly: false }
}
export function rememberBoard(v: Filters) {
  last = v
  remember('kit.filters.v2', v)
  if (location.hash === '#port' || location.hash === '#schedule')
    try {
      history.replaceState({ ...history.state, portView: v }, '')
    } catch {
      /* 브라우저 제한 */
    }
}
export function passWatch(info: WatchInfo) {
  briefing = info
  remember('kit.briefing.v2', info)
}
export function watchFor(date: string, type: string): WatchInfo | undefined {
  const b = briefing ?? stored('kit.briefing.v2')
  return b?.date === date &&
    b.type === type &&
    b.slots?.length === 11 &&
    Array.isArray(b.peaks) &&
    Array.isArray(b.weather)
    ? b
    : undefined
}
