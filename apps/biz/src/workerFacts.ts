import { time } from './model.ts'
import { compact, type Dispatch, type Simulation } from './operations.ts'

// 개인 피로와 구분해 배정표에서 확인할 수 있는 사실만 표시한다.
export function workerShiftFacts(r: Simulation, live: Dispatch) {
  const planned = r.calls[1].plannedEnd
  const change = r.end - planned
  const finish = change
    ? `예정 ${time(planned)} → ${time(r.end)} · ${compact(Math.abs(change))} ${change > 0 ? '늦어짐' : '빨라짐'}`
    : `예정대로 ${time(planned)}`
  const rest =
    live.requested && !live.cover
      ? '지원 요청 중'
      : r.scheduledRest
        ? compact(r.scheduledRest) + ' 확보'
        : '확보 못 함'
  const first =
    r.grade +
    '점 · ' +
    (live.conditions.recheck
      ? '표식 재확인'
      : r.extra
        ? '분할 검수'
        : live.conditions.sky === 'rain' && live.conditions.first > 300
          ? '젖은 표식 추가 대조'
          : '일반 검수')
  return { finish, rest: '02:00–03:00 · ' + rest + (r.extra ? ' · 별도 휴식 30분' : ''), first }
}
