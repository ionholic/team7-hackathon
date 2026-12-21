import { cases, compact, sameConditions, simulate, type Scenario } from './operations.ts'
import { time } from './model.ts'

// 한 버튼은 관측 날씨와 한 가지 현장 조치의 조합이다. 날씨 숫자 자체는 강도에 가산하지 않는다.
export const trials = [
  {
    id: 'clear',
    label: '맑음',
    key: '정상 입항',
    note: '예정대로 검수',
    headline: '두 척을 검수하고 아침 6시에 퇴근해요.',
  },
  {
    id: 'wind',
    label: '강풍',
    key: '강풍·재확인',
    note: '표식 재확인',
    headline: '검수 시간은 같아도, 첫 작업의 강도는 높아져요.',
  },
  {
    id: 'rain',
    label: '비',
    key: '비·추가 대조',
    note: '젖은 표식 대조',
    headline: '추가 대조에 30분을 써도 퇴근 시각은 같아요.',
  },
  {
    id: 'fog',
    label: '안개',
    key: '안개·입항 지연',
    note: '입항 90분 지연',
    headline: '배는 90분 늦고, 퇴근은 60분 늦어져요.',
  },
  {
    id: 'heat',
    label: '고온',
    key: '고온·분할 작업',
    note: '작업 분할과 휴식',
    headline: '작업 중 30분을 더 쉬고 같은 양을 검수해요.',
  },
  {
    id: 'combined',
    label: '강풍 + 지연',
    key: '입항 90분 지연',
    note: '재확인과 대기',
    headline: '작업은 더 까다롭고, 다음 잠은 한 시간 밀려요.',
  },
] as const
export const findTrial = (s: Scenario) => trials.find((t) => sameConditions(cases[t.key], s))
export const fromSky = (s: Scenario['sky']) => ({ ...cases[trials.find((t) => t.id === s)!.key] })
export const prepAt = 1440 + 19 * 60 - 90
export function recovery(s: Scenario, cover?: string) {
  const r = simulate(s, cover)
  const start = r.end + 90
  return {
    start,
    until: prepAt,
    total: prepAt - start,
    delta: r.end - 1800,
    work: r.work,
    rest: r.rest,
    label: time(start) + ' – ' + time(prepAt),
    usable: compact(prepAt - start),
  }
}
export function cause(s: Scenario) {
  const r = simulate(s)
  const changes = [
    s.recheck ? '표식 재확인으로 첫 검수 강도 4 → 5점' : '',
    s.first !== 300
      ? (s.sky === 'rain' && s.first > 300 ? '젖은 표식 추가 대조로 ' : '') +
        '첫 검수 ' +
        (s.first > 300 ? '+' : '−') +
        Math.abs(s.first - 300) +
        '분'
      : '',
    s.split ? '21:30부터 30분간 작업을 나눠 쉬고, 대기를 30분 줄입니다.' : '',
    s.slip ? '입항 ' + s.slip + '분 지연 · 준비 여유 30분 적용 후 대기 ' + r.late + '분 추가' : '',
  ].filter(Boolean)
  return changes.join('  /  ') || '첫 작업 5시간과 다음 작업 3시간을 더해 총 8시간 검수합니다.'
}
export function trialTable() {
  return [
    [
      '시연 조건',
      '가상 작업 변화',
      '기온(°C)',
      '풍속(m/s)',
      '강수(mm/h)',
      '시정(km)',
      '입항 지연(분)',
      '첫 검수 강도',
      '검수(분)',
      '대기(분)',
      '휴게(분)',
      '작업 부담(점·시간)',
      '익일 퇴근',
      '수면 가능 시작',
      '준비 시작',
      '수면 가능(분)',
    ],
    ...trials.map((t) => {
      const s = cases[t.key],
        r = simulate(s),
        a = recovery(s)
      return [
        t.label,
        t.note,
        r.sky.temp,
        r.sky.speed,
        r.sky.rain,
        r.sky.visibility,
        s.slip,
        r.grade,
        r.active,
        r.waiting,
        r.rest,
        r.work,
        time(r.end),
        time(a.start),
        time(a.until),
        a.total,
      ]
    }),
  ]
}
