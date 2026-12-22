import { orderId } from './cargo.ts'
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
        '추가 서류와 대조(분)',
        '이탈 미확인(분)',
        '후속 의뢰',
        '회신 업무 상태',
        '동시 재확인 후보(건)',
        '직접 업무(분)',
      ],
      ...rows.map((r) => [
        dateKey(r.n),
        r.ships.filter((s) => !s.prior).length,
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
        r.desk,
        r.idle,
        r.followup.review ? (r.scope === 4 ? '장치 위치 대조' : '출항 뒤 정정 문의') : '통상 마감',
        r.followup.pending
          ? '반장 재확인'
          : r.followup.handed
            ? '당직 인수'
            : r.followup.review
              ? '검토 요청 예정'
              : '해당 없음',
        r.routed.length,
        r.active,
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
        '의뢰 구분',
        '대상분 종료 KST',
        '참조 번호',
      ],
      ...rows.flatMap((r) =>
        r.ships.map((s) => [
          dateKey(r.n),
          s.code,
          s.carry ? '전조 출항분' : s.prior ? '기접안 가정' : '신규 표본',
          s.observed === undefined ? '' : at(r.n, s.observed).replace(/^2026/, '2025'),
          at(r.n, s.eta),
          at(r.n, s.arrival),
          at(r.n, s.berth),
          at(r.n, s.depart),
          s.operation,
          at(r.n, s.cargoEnd),
          orderId(r.n, s.code),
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
        '작업 방향',
        '참조 번호',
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
          t.ship.operation,
          orderId(r.n, t.ship.code),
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
    후속업무: [
      [
        '가상 근무일',
        '참조 번호',
        '추가 의뢰',
        '처리 장소',
        '할 일',
        '담당 가정',
        '요청 또는 재확인 KST',
        '착수 예상 KST',
        '종료 예상 KST',
        '담당 시간(분)',
        '출항 후 착수',
        '근거와 다음 조치',
      ],
      ...rows.flatMap((r) => {
        const f = r.followup,
          s = f.ship
        if (!s) return []
        return f.log.map((x) => [
          dateKey(r.n),
          orderId(r.n, s.code),
          f.item,
          x.where,
          x.name,
          x.owner,
          at(r.n, x.due),
          x.start === undefined ? '' : at(r.n, x.start),
          x.end === undefined ? '' : at(r.n, x.end),
          x.end === undefined ? '' : x.end - x.start!,
          x.start === undefined ? '미배정' : x.start >= s.depart ? '예' : '아니요',
          x.note,
        ])
      }),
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
    ['후속 회신 당직자 인수', { pass: true }],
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
      '추가 서류와 대조(분)',
      '이탈 미확인(분)',
      '회신 처리 인수',
      '후속 담당 확인 필요',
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
          x.desk,
          x.idle,
          x.followup.handed ? '인수' : '해당 없음',
          x.followup.pending ? '예' : '아니요',
        ]
      }),
    ),
  ]
}
export const csv = (table: (string | number)[][]) =>
  '\ufeff' +
  table.map((row) => row.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(',')).join('\n') +
  '\n'
