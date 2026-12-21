// 선박·근무 연동 화면의 요인 분해. simulate() 계산식은 바꾸지 않고 화면 설명만 만든다.
import { time } from './model.ts'
import { cases, compact, simulate, standByWeight, type Scenario, type Simulation } from './operations.ts'

export const normal = cases['정상 입항']
export const normalRun = simulate(normal)
export const offDuty = 1800 // 익일 06:00 정시 퇴근
const hours = (m: number) => m / 60

export type FactorKey = 'weather' | 'grade' | 'late' | 'first' | 'rest' | 'split'
export type Factor = { key: FactorKey; label: string; value: number; note: string }

// 날씨별로 현장에서 가장 먼저 보는 관측값
export function skyMetric(sky: Simulation['sky']) {
  if (sky.rain) return sky.name + ' ' + sky.rain + ' mm/h'
  if (sky.visibility < 1) return sky.name + ' · 시정 ' + sky.visibility + ' km'
  if (sky.temp >= 30) return sky.name + ' ' + sky.temp + '°C'
  return sky.name + ' ' + sky.speed + ' m/s'
}

// 정상 입항 30점·시간에서 각 요인이 더하거나 뺀 몫. 합은 simulate()의 load와 같다.
export function factors(s: Scenario, r: Simulation): Factor[] {
  const longer = s.first - normal.first
  const lost = normalRun.scheduledRest - r.scheduledRest
  const extraGrade = r.grade - normalRun.grade
  return [
    {
      key: 'weather',
      label: '날씨',
      value: 0,
      note: s.sky === 'clear' ? '맑음' : skyMetric(r.sky) + ' · 점수에 직접 더하지 않음',
    },
    {
      key: 'grade',
      label: '고강도 검수',
      value: hours(s.first) * extraGrade,
      note: extraGrade
        ? '표식 재확인 ' + compact(s.first) + ' × ' + extraGrade + '점'
        : '번호·봉인 대조 4점 그대로',
    },
    {
      key: 'late',
      label: '입항 지연',
      value: hours(r.late) * standByWeight,
      note: r.late
        ? '지연 대기 ' + compact(r.late) + ' × ' + standByWeight
        : s.slip
          ? s.slip + '분 늦었지만 준비 여유 안'
          : '정시 입항',
    },
    {
      key: 'first',
      label: '첫 검수 시간',
      value: hours(longer) * (normalRun.grade - standByWeight),
      note: longer
        ? compact(Math.abs(longer)) +
          (longer > 0 ? ' 연장 · 검수 늘고 대기 줄어듦' : ' 단축 · 검수 줄고 대기 늘어남')
        : '예정 ' + compact(normal.first),
    },
    {
      key: 'rest',
      label: '휴게 공백',
      value: hours(lost) * standByWeight,
      note: lost ? '휴게 ' + compact(lost) + '이 대기로' : '휴게 ' + compact(r.scheduledRest) + ' 확보',
    },
    {
      key: 'split',
      label: '분할 휴식',
      value: r.extra ? -hours(r.extra) * standByWeight : 0,
      note: r.extra ? '검수 중 ' + compact(r.extra) + ' 휴식 · 대기 줄어듦' : '없음',
    },
  ]
}

export type Slice = {
  key: 'first' | 'bulk' | 'wait'
  label: string
  hours: number
  rate: number
  value: number
}
// 막대 한 줄의 구성. 첫 검수 + 다음 검수 + 호출 대기 = load
export function slices(s: Scenario, r: Simulation): Slice[] {
  const bulk = r.active - s.first
  return [
    {
      key: 'first',
      label: '첫 검수',
      hours: hours(s.first),
      rate: r.grade,
      value: hours(s.first) * r.grade,
    },
    { key: 'bulk', label: '다음 검수', hours: hours(bulk), rate: 3, value: hours(bulk) * 3 },
    { key: 'wait', label: '호출 대기', hours: hours(r.waiting), rate: standByWeight, value: r.standBy },
  ]
}

// 조건 → 현장 변화 → 결과를 한 줄씩. 화면 상단 배너에 쓴다.
export function chains(s: Scenario, r: Simulation, opts: { weather?: string; cover?: string } = {}) {
  const out: string[][] = []
  const sky = opts.weather ?? skyMetric(r.sky)
  if (s.slip) {
    const cause = (s.sky === 'fog' ? '안개로 ' : '') + '벌크선 ' + s.slip + '분 늦게 입항'
    out.push(
      r.late
        ? [cause, '준비 여유 30분 사용', '검수 ' + compact(r.late) + ' 늦게 시작', time(r.end) + ' 퇴근']
        : [cause, '준비 여유 30분 안', '03:00 검수 그대로'],
    )
  }
  if (s.recheck)
    out.push([
      ...(s.sky === 'clear' ? [] : [sky]),
      '화물 표식 재확인',
      '첫 검수 ' + normalRun.grade + '→' + r.grade + '점',
    ])
  if (s.first !== normal.first)
    out.push([
      s.sky === 'rain' && s.first > normal.first
        ? sky + ' · 젖은 표식 추가 대조'
        : '첫 검수 ' + compact(s.first),
      '고강도 검수 ' +
        compact(Math.abs(s.first - normal.first)) +
        (s.first > normal.first ? ' 늘어남' : ' 줄어듦'),
      s.first > normal.first ? '현장 대기 줄어듦' : '현장 대기 늘어남',
    ])
  if (r.extra)
    out.push([
      ...(s.sky === 'heat' ? [sky] : []),
      '21:30 검수 중 ' + compact(r.extra) + ' 휴식',
      '호출 대기 ' + compact(r.extra) + ' 줄어듦',
    ])
  if (s.shortage)
    out.push(
      opts.cover
        ? ['02시 교대 인원 부족', opts.cover + ' 지원', '휴게 1시간 확보']
        : ['02시 교대 인원 부족', '휴게 1시간이 대기로', '지원자 배정 필요'],
    )
  if (!out.length && s.sky !== 'clear') out.push([sky, '작업 변화 확인 안 됨', '강도·시간 그대로'])
  if (!out.length) out.push(['정시 입항', '03:00 검수 시작', '06:00 퇴근'])
  return out
}
