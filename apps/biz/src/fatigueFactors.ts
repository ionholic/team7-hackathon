// 선박·근무 연동 화면의 요인 분해. simulate() 계산식은 바꾸지 않고 화면 설명만 만든다.
import { time } from './model.ts'
import {
  cases,
  compact,
  simulate,
  standByWeight,
  weather,
  type Scenario,
  type Simulation,
} from './operations.ts'

export const normal = cases['정상 입항']
export const normalRun = simulate(normal)
export const offDuty = 1800 // 익일 06:00 정시 퇴근
const hours = (m: number) => m / 60

export type FactorKey = 'weather' | 'grade' | 'late' | 'first' | 'rest'
export type Factor = { key: FactorKey; label: string; value: number; note: string }

// 정상 입항 30점·시간에서 각 요인이 더하거나 뺀 몫. 합은 simulate()의 load와 같다.
export function factors(s: Scenario, r: Simulation): Factor[] {
  const longer = s.first - normal.first
  const lost = normalRun.rest - r.rest
  const extraGrade = r.grade - normalRun.grade
  return [
    {
      key: 'weather',
      label: '날씨',
      value: 0,
      note: s.sky === 'clear' ? '맑음' : r.sky.name + ' · 점수에 직접 더하지 않음',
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
      note: lost ? '휴게 ' + compact(lost) + '이 대기로' : '휴게 ' + compact(r.rest) + ' 확보',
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

type ChainKey = 'slip' | 'weather' | 'rest' | 'first' | 'normal'
type ChainOpts = { weather?: string; cover?: string }
// 조건 → 현장 변화 → 결과를 한 줄씩. 화면 상단 배너에 쓴다.
function chainList(s: Scenario, r: Simulation, opts: ChainOpts) {
  const out: { key: ChainKey; steps: string[] }[] = []
  if (s.slip)
    out.push({
      key: 'slip',
      steps: r.late
        ? [
            '벌크선 ' + s.slip + '분 늦게 입항',
            '준비 여유 30분 사용',
            '검수 ' + compact(r.late) + ' 늦게 시작',
            time(r.end) + ' 퇴근',
          ]
        : ['벌크선 ' + s.slip + '분 늦게 입항', '준비 여유 30분 안', '03:00 검수 그대로'],
    })
  const weather = opts.weather ?? r.sky.name + ' ' + r.sky.speed + ' m/s'
  if (s.recheck)
    out.push({
      key: 'weather',
      steps: [
        ...(s.sky === 'clear' ? [] : [weather]),
        '화물 표식 재확인',
        '첫 검수 ' + normalRun.grade + '→' + r.grade + '점',
      ],
    })
  else if (s.sky !== 'clear')
    out.push({ key: 'weather', steps: [weather, '표식 재확인 없음', '강도 그대로'] })
  if (s.shortage)
    out.push({
      key: 'rest',
      steps: opts.cover
        ? ['02시 교대 인원 부족', opts.cover + ' 지원', '휴게 1시간 확보']
        : ['02시 교대 인원 부족', '휴게 1시간이 대기로', '지원자 배정 필요'],
    })
  if (s.first !== normal.first)
    out.push({
      key: 'first',
      steps: [
        '첫 검수 ' + compact(s.first),
        '고강도 검수 ' +
          compact(Math.abs(s.first - normal.first)) +
          (s.first > normal.first ? ' 늘어남' : ' 줄어듦'),
        s.first > normal.first ? '현장 대기 줄어듦' : '현장 대기 늘어남',
      ],
    })
  if (!out.length) out.push({ key: 'normal', steps: ['정시 입항', '03:00 검수 시작', '06:00 퇴근'] })
  return out
}
export function chains(s: Scenario, r: Simulation, opts: ChainOpts = {}) {
  return chainList(s, r, opts).map((c) => c.steps)
}
// 발표 화면은 시연 순서상 가장 나중에 더해진 요인 한 줄만 보여 준다.
const recent: ChainKey[] = ['rest', 'slip', 'weather', 'first', 'normal']
export function leadChain(s: Scenario, r: Simulation, opts: ChainOpts = {}) {
  const list = chainList(s, r, opts)
  return recent.map((k) => list.find((c) => c.key === k)).find(Boolean)!.steps
}

// 시연 단계 사이에 바뀐 조건. 단계가 누적인지, 한 번에 여러 조건이 바뀌는지 화면에 드러낸다.
export function stepChanges(prev: Scenario | null, next: Scenario) {
  if (!prev) return ['기준 근무']
  const out: string[] = []
  if (prev.sky !== next.sky) out.push('날씨 ' + weather[next.sky].name)
  if (prev.recheck !== next.recheck) out.push(next.recheck ? '표식 재확인' : '재확인 없음')
  if (prev.slip !== next.slip) out.push(next.slip ? '입항 +' + next.slip + '분' : '정시 입항')
  if (prev.first !== next.first) out.push('첫 검수 ' + compact(next.first))
  if (prev.shortage !== next.shortage) out.push(next.shortage ? '02시 교대 공백' : '교대 인원 충분')
  return out
}
