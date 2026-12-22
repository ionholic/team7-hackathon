import { clock, stamp, runNight, type Night, type Options } from './night.ts'
import { decisions, scopes, orderId, scopeOn } from './cargo.ts'

const duration = (minutes: number) => Math.floor(minutes / 60) + '시간 ' + (minutes % 60) + '분'
export function choices(
  name: string,
  title: string,
  values: (string | number)[][],
  v: number,
  disabled = false,
) {
  return `<label>${title}<select aria-label="${title}" data-name="${name}" ${disabled ? 'disabled' : ''}>${values.map(([value, text]) => `<option value="${value}" ${value === v ? 'selected' : ''}>${text}</option>`).join('')}</select></label>`
}

export function orders(r: Night, o: Options, worker: boolean) {
  const f = r.followup,
    s = f.ship
  if (!s) return ''
  const yard = r.scope === 4
  const next = runNight(r.n, { ...o, pass: true })
  const title = f.review
    ? yard
      ? '양하 뒤 장치 위치가 다릅니다'
      : '출항 뒤 표식 번호를 다시 확인합니다'
    : r.scope === 3
      ? '양하 검수표를 넘기면 담당 구간이 끝납니다'
      : '선적 물량을 확인하고 검수표를 넘깁니다'
  const lead = f.review
    ? f.item + ' · 대조 대상 ' + s.code + '-24'
    : '일치분을 기록합니다. 추가 대조 의뢰는 없는 조건입니다.'
  const point = (name: string, time: number, note: string) =>
    `<div><small>${name}</small><b>${stamp(time)}</b><small>${note}</small></div>`
  const take = f.log[0]?.end
  const pass = !!o.pass && f.handed
  const title2 = worker ? '내가 넘길 일' : '후속 업무 담당'
  const receiver = decisions[o.support || 0]
  const state = f.pending
    ? '미결 · 재확인 필요'
    : f.handed
      ? '당직자 인수 가정'
      : f.review
        ? '검토 요청 예정'
        : '통상 마감'
  const first = scopeOn(r.n)
  return `<section class="card ticket" data-ticket>
    <div class="line"><small>${orderId(r.n, s.code)}　·　${s.code}선 ${s.operation}　/　${title2}</small><strong class="pill ${f.pending ? 'mid' : 'good'}">${state}</strong></div>
    <h3>${title}</h3>
    <p>${lead}${yard ? ' · 별도 육상 확인 의뢰를 가정합니다. 운반과 적치는 하역사 몫입니다.' : ''}</p>
    <div class="milestones">
      ${r.preCheck ? point('작업 목록 대조', r.preCheck.a, '입항 전 준비') : point('입항', s.arrival, s.carry ? '전조 처리분' : s.prior ? '기접안' : '신규선')}
      ${point(s.operation + ' 대상분 종료', s.cargoEnd, '해당 화물 구간')}
      ${point('가상 출항', s.depart, '선박 일정')}
      ${point(worker ? '내 예상 퇴근' : '야간 담당 퇴근', r.end, r.overtime ? '예정 대비 +' + r.overtime + '분' : '예정과 같음')}
    </div>
    ${
      f.review
        ? `<div class="entries ledger">${f.log
            .map(
              (x) => `<div>
      <time>${x.end === undefined ? '확인 ' + stamp(x.due) : clock(x.start!) + ' – ' + clock(x.end)}</time>
      <span>${x.name} · ${x.where}<small>${x.note}${x.start !== undefined && x.start > x.due ? ' · 요청 ' + stamp(x.due) : ''}</small></span>
      <b>${x.owner}${x.end === undefined ? '' : ' · ' + (x.end - x.start!) + '분'}</b></div>`,
            )
            .join('')}</div>
      <p class="actionText">${
        f.pending
          ? `${f.nextOwner} · ${stamp(f.nextAt!)} 재확인. ${worker ? '인계 상태를 반장에게 알리세요.' : '후속 담당과 인수 시각을 확인하세요.'} 퇴근자에게 자동 재배정하지 않습니다.`
          : `${f.nextOwner}에게 근거와 함께 전달합니다. 최종 정정 승인은 별도입니다.`
      }</p>`
        : ''
    }
    <div class="selectors settings">
      ${choices(
        'scope',
        '기준 의뢰 변경',
        scopes.map((name, i) => [i, i === 0 ? '기준 · ' + scopes[first] : name]),
        o.scope || 0,
      )}
      ${choices(
        'reply',
        '대조 뒤 회신까지',
        [
          [0, '날짜별 가정'],
          [30, '30분'],
          [90, '90분'],
          [180, '180분'],
          [-1, '회신 미정'],
        ],
        o.reply || 0,
        !take,
      )}
      ${choices(
        'support',
        '지원 인력 조건',
        decisions.map((name, i) => [i, name]),
        o.support || 0,
      )}
    </div>
    ${
      f.review
        ? `<div class="delegate"><button data-option="pass" aria-pressed="${!!o.pass}" ${take ? '' : 'disabled'}>${o.pass ? '✓ ' : ''}${worker ? '당직자에게 인계 가정' : '당직 검수사 인수 비교'}</button>
    <div>${!take ? '야간에 착수할 수 없어 반장에게 담당 지정을 요청합니다.' : pass ? '기록 전달 8분 포함 · 당직자 인수 뒤 내 회신 대기 해제' : !r.canHelp ? receiver + ' · 인수 미성립, 원담당 유지' : !next.followup.handed ? '마감 전 8분을 확보하지 못해 원담당 유지' : `인수하면 야간 퇴근 ${clock(next.end)} · 최장 여유 ${next.best}분`}</div></div>`
        : ''
    }
    <p>${worker ? '조건을 바꿔도 실제 요청이 전송되거나 근무가 확정되지 않습니다.' : '당직 검수사와 현장 지원조는 별도 인력으로 가정합니다. 요청만 한 상태에서는 업무를 넘기지 않습니다.'} ${r.scope >= 3 ? '양하는 배에서 화물을 내리는 작업입니다. 이 회사의 양하 계약은 미확인입니다.' : '수출 철강제품 선적 검수를 기본으로 둡니다.'}</p>
  </section>`
}

export type PrivateLog = {
  home: number
  prep: number
  next: number
  actual: number
  fatigue: number
  rest: number
}
export const initialLog = (): PrivateLog => ({
  home: 90,
  prep: 90,
  next: 1440,
  actual: 0,
  fatigue: 0,
  rest: -1,
})
export function recovery(r: Night, log: PrivateLog) {
  const out = log.actual || r.end
  const begin = out + log.home,
    limit = log.next - log.prep
  const available = Math.max(0, limit - begin)
  const hours = [
    [45, '45분'],
    [60, '60분'],
    [90, '90분'],
    [120, '120분'],
    [150, '150분'],
  ]
  return `<section class="card personal">
    <div class="line"><h3>내 퇴근과 다음 근무</h3><small>나만 보는 연습 기록 · 이 화면에만 유지</small></div>
    <div class="privateResult" data-plan>${log.actual ? '입력한' : '예상'} 퇴근 ${stamp(out)}　/　귀가 후 ${stamp(begin)}부터
    <b>${log.next ? (available ? duration(available) + ' 확보 가능' : '출근 준비와 겹침') : '다음 근무 미정'}</b>
    <small>${log.next ? '다음 출근 ' + stamp(log.next) + ' · 준비 시작 ' + stamp(limit) : '다음 출근이 정해지면 시간을 계산합니다.'} · 실제 수면은 따로 기록하세요.</small></div>
    <div class="selectors settings">
    ${choices('home', '귀가와 식사', hours, log.home)}
    ${choices(
      'next',
      '다음 근무 시작',
      [
        [0, '미정 또는 휴무'],
        [1320, '다음 날 17:00'],
        [1440, '다음 날 19:00'],
        [1500, '다음 날 20:00'],
        [2160, '이틀 뒤 07:00'],
      ],
      log.next,
    )}
    ${choices('prep', '출근 준비와 이동', hours, log.prep)}
    <label>퇴근 기록 · 다음 날<input aria-label="퇴근 기록" type="time" data-actual value="${log.actual ? clock(log.actual) : ''}"></label>
    ${choices(
      'rest',
      '실제 휴게 합계 예시',
      [
        [-1, '미기록'],
        [0, '사용 못함'],
        [15, '15분'],
        [30, '30분'],
        [60, '60분'],
        [90, '90분'],
      ],
      log.rest,
    )}
    ${choices(
      'fatigue',
      '퇴근 시 느낀 피로',
      [
        [0, '미기록'],
        [1, '1 · 낮음'],
        [2, '2'],
        [3, '3'],
        [4, '4'],
        [5, '5 · 매우 높음'],
      ],
      log.fatigue,
    )}
    </div><p>${log.actual && log.actual !== r.end ? '퇴근 기록이 예상과 다릅니다. 근무 기록의 업무 종료와 인수 시각을 대조하세요. ' : ''}${log.rest > r.free ? '입력한 휴게가 예상 여유보다 깁니다. 실제 배정 변동을 확인하세요. ' : ''}${log.fatigue ? '자가 응답　' + '●'.repeat(log.fatigue) + '○'.repeat(5 - log.fatigue) + '　' : ''}개인 입력은 링크·관리자 화면·내보내기에 포함되지 않습니다. 새로고침하면 지워집니다.</p>
  </section>`
}
