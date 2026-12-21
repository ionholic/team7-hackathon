import { category, dateKey, type Night, type Options, series, runNight, skies } from './night.ts'

function at(n: number, t: number) {
  return new Date(Date.parse(dateKey(n) + 'T19:00:00Z') + t * 60000)
    .toISOString()
    .slice(0, 16)
    .replace('T', ' ')
}
export function tables(rows: Night[] = series()) {
  return {
    야간근무: [
      [
        '가상 근무일',
        '신규 입항 원표본(척)',
        '조건 적용 후 야간 입항(척)',
        '가정 날씨',
        '본인 작업(건)',
        '검수(분)',
        '강도 4 이상 검수(분)',
        '준비·정리·이동·인계(분)',
        '재확인(분)',
        '즉시 호출 대기(분)',
        '이탈 가능 합계(분)',
        '최장 연속(분)',
        '비교 기준(분)',
        '기회 판정',
        '실제 휴게',
        '퇴근 예상 KST',
        '연장(분)',
        '수면 시작 가능 KST',
        '다음 근무 전 수면 기회(분)',
      ],
      ...rows.map((r) => [
        dateKey(r.n),
        r.ships.length - 1,
        r.ships.filter((s) => s.arrival >= 0 && s.arrival < 660).length,
        skies[r.sky],
        r.mine.length,
        r.inspect,
        r.high,
        r.duty,
        r.check,
        r.watch,
        r.free,
        r.best,
        r.target,
        r.status,
        '미확인',
        at(r.n, r.end),
        r.overtime,
        at(r.n, r.sleep),
        r.opportunity,
      ]),
    ],
    선박: [
      [
        '가상 근무일',
        '가상 선박',
        '구분',
        '원표본 입항 KST(2025)',
        '가상 예정 입항 KST',
        '적용 입항 KST',
        '가상 접안 KST',
        '가상 출항 KST',
      ],
      ...rows.flatMap((r) =>
        r.ships.map((s) => [
          dateKey(r.n),
          s.code,
          s.prior ? '기접안 가정' : '신규 표본',
          s.observed === undefined ? '' : at(r.n, s.observed).replace(/^2026/, '2025'),
          at(r.n, s.eta),
          at(r.n, s.arrival),
          at(r.n, s.berth),
          at(r.n, s.depart),
        ]),
      ),
    ],
    배정: [
      [
        '가상 근무일',
        '가상 선박',
        '작업',
        '담당',
        '착수 가능 KST',
        '검수 시작 KST',
        '검수 종료 KST',
        '순번 지연(분)',
        '작업 강도(가정)',
        '준비(분)',
        '정리(분)',
      ],
      ...rows.flatMap((r) =>
        r.tasks.map((t) => [
          dateKey(r.n),
          t.ship.code,
          t.title,
          t.backup ? '별도 조' : t.handover ? '다음 조' : '야간 담당',
          at(r.n, t.ready),
          at(r.n, t.start),
          at(r.n, t.finish),
          t.queue,
          t.grade,
          t.prep,
          t.close,
        ]),
      ),
    ],
    개인시간표: [
      ['가상 근무일', '시작 KST', '종료 KST', '분', '상태', '근거(가정)'],
      ...rows.flatMap((r) =>
        r.blocks.map((b) => [
          dateKey(r.n),
          at(r.n, b.a),
          at(r.n, b.b),
          b.b - b.a,
          category[b.kind],
          b.why,
        ]),
      ),
    ],
  }
}
export const sensitivity = (target = 60) => {
  const scenarios: [string, Options][] = [
    ['기준', {}],
    ['재개 통보 90분 앞당김', { early: true }],
    ['첫 호출 대기부터 무전 인수 90분', { relief: true }],
    ['중복 신규선 1척 분담', { split: true }],
    ['첫 신규 입항 60분 순연', { shift: 60 }],
    ['잔량 검수 45분 연장', { extra: 45 }],
  ]
  return [
    [
      '가상 근무일',
      '단일 변경 조건',
      '비교 기준(분)',
      '이탈 합계(분)',
      '최장 연속(분)',
      '판정',
      '연장(분)',
      '다음 조 이관(건)',
    ],
    ...series().flatMap((r) =>
      scenarios.map(([label, o]) => {
        const x = runNight(r.n, { ...o, target })
        return [
          dateKey(x.n),
          label,
          target,
          x.free,
          x.best,
          x.status,
          x.overtime,
          x.tasks.filter((t) => t.handover).length,
        ]
      }),
    ),
  ]
}
export const csv = (table: (string | number)[][]) =>
  '\ufeff' +
  table.map((row) => row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(',')).join('\n') +
  '\n'
