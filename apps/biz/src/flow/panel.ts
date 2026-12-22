import { initialLog, orders, recovery, type PrivateLog } from './casePanel.ts'
import {
  betweenInspections,
  category,
  clock,
  stamp,
  runNight,
  series,
  skies,
  effects,
  label,
  type Options,
  type Night,
  type Kind,
} from './night.ts'
import { csv, tables } from './tables.ts'
import { evidence, arrivals } from './observed.ts'
import { personalUrl } from '../appLinks.ts'
import styles from './panel.css?inline'

const all = series()
const examples = [
  [4, '출항 뒤 정정'],
  [6, '양하 후 대조'],
  [19, '입항 전 준비'],
  [10, '통보가 늦은 날'],
  [1, '여유가 나뉜 날'],
  [7, '6분 차 입항'],
  [13, '검수 중첩'],
  [3, '전조 미결 서류'],
  [17, '신규선 3척'],
] as const
const count = (r: Night) => r.ships.filter((s) => s.arrival >= 0 && s.arrival < 660).length
function tone(r: Night) {
  return r.best >= r.target ? 'good' : r.free >= r.target ? 'mid' : 'bad'
}
function explain(r: Night) {
  if (!r.followup.ship) return '배정된 의뢰가 없습니다. 대기와 퇴근 지시를 확인하세요.'
  if (r.followup.pending) return '후속 업무가 남았습니다. 인수 상태를 확인하세요.'
  if (r.followup.handed) return '당직 검수사가 회신 처리를 이어받습니다.'
  if (r.followup.review)
    return r.previousOnly
      ? '전조의 검수 기록을 사무실에서 대조합니다.'
      : r.scope === 4
        ? '양하 뒤 장치장과 검수 기록을 대조합니다.'
        : '출항 뒤에도 대조할 서류가 남습니다.'
  if (r.preCheck) return '입항 전에 작업 의뢰와 목록부터 확인합니다.'
  if (r.idle && r.best < r.target) return '이탈할 수 있는지 확인이 필요한 대기가 있습니다.'
  if (r.best >= r.target)
    return r.queue
      ? '검수가 밀려도 연속으로 쉴 시간이 남습니다.'
      : '비교 기준만큼 연속으로 비는 구간이 있습니다.'
  if (!r.free) return '검수가 이어져 자리를 비울 틈이 없습니다.'
  if (r.free >= r.target) return '여유를 합치면 충분하지만 한 번에 쓰기 어렵습니다.'
  if (r.watch) return '작업은 멈춰도 즉시 응답할 사람이 필요합니다.'
  return '검수와 인계가 이어져 쉴 시간이 짧습니다.'
}
function scale(r: Night) {
  const total = r.end
  const marks = [0, 180, 300, 480, ...(total >= 755 ? [660] : []), total]
  return `<div class="ticks">${marks.map((m) => `<span style="left:${(m / total) * 100}%">${clock(m)}</span>`).join('')}</div>
    <div class="track" role="img" aria-label="시간순 업무와 이탈 가능 구간">${r.blocks.map((b) => `<i class="${b.kind}" style="width:${(100 * (b.b - b.a)) / total}%" title="${clock(b.a)}–${clock(b.b)} · ${b.why} · ${b.b - b.a}분">${b.b - b.a > total * 0.13 ? category[b.kind].split('·')[0] : ''}</i>`).join('')}</div>
    <div class="legend">${(Object.keys(category) as Kind[]).map((k) => `<span><i class="${k}"></i>${category[k]} <b>${r[k]}분</b></span>`).join('')}</div>`
}
function summary(r: Night, worker: boolean) {
  const l = r.longest
  const w = r.windows.map((b) => `${b.b - b.a}분`).join(' + ')
  const gaps = betweenInspections(r)
  const delta = r.end - 660
  const newly = r.ships
    .filter((s) => !s.prior)
    .map((s) => s.code + '선 ' + stamp(s.arrival) + (s.excluded ? ' (의뢰 외)' : ''))
    .join(' · ')
  return `<section class="hero" aria-live="polite">
    <div class="line"><strong>${label(r.n)} 야간　·　${skies[r.sky]}　·　${count(r)}척 신규 입항</strong><b class="pill ${tone(r)}">${r.target}분 · 확인분 기준　${r.status}</b></div>
    <h2>${explain(r)}</h2>
    <p>${newly || '신규 입항 없음'}　/　${r.hasPrior ? '기접안 A선 포함' : r.previousOnly ? '전조 출항분' : '기접안선 배정 없음'} · ${worker ? '내 검수' : '야간 담당자 검수'} ${r.mine.length}건</p>
    <div class="stats">
      <div>직접 업무<b>${r.active}<small>분</small></b><span>강도 4–5 검수 ${r.high}분</span></div>
      <div>예상 퇴근<b>${clock(r.end)}</b><span>${delta ? '예정 +' + delta + '분' : '예정과 같음'}</span></div>
      <div>이탈 가능 합계<b>${r.free}<small>분</small></b><span>${r.windows.length}개 구간</span></div>
      <div>최장 연속<b class="bright" data-best>${r.best}<small>분</small></b><span>${l ? clock(l.a) + ' – ' + clock(l.b) : '해당 구간 없음'}</span></div>
    </div>
    <div class="intensity"><small>강도 4–5 검수　${r.high}분 / 검수 ${r.inspect}분</small><div><i style="width:${(100 * r.high) / Math.max(1, r.inspect)}%"></i></div></div>
    ${scale(r)}
    ${r.idle ? `<p class="unconfirmed">이탈 미확인 ${r.idle}분은 여유에서 제외했습니다. 실제 휴게는 별도 확인이 필요합니다.</p>` : ''}
    ${
      gaps.length
        ? `<div class="explain">${gaps
            .map(
              (
                g,
              ) => `<div><b>${g.from}선 ${clock(g.a)} 종료 – ${g.to}선 ${clock(g.b)} 시작　·　검수 사이 ${g.span}분</b>
      <small>정리·준비 ${g.duty}분　+　재확인 ${g.check}분${g.desk ? ' + 서류·대조 ' + g.desk + '분' : ''}${g.idle ? ' + 미확인 ' + g.idle + '분' : ''}　+　호출 대기 ${g.watch}분　+　<strong>이탈 가능 ${g.free}분</strong>${g.best < g.free ? ' (최장 ' + g.best + '분)' : ''}</small></div>`,
            )
            .join('')}</div>`
        : ''
    }
    <p class="outcome">${w ? '근무 전체 이탈 가능　' + w + '　/　' : ''}예상 퇴근 <b>${stamp(r.end)}</b>${delta ? '　+' + delta + '분' : ''}${worker ? ' · 아래에서 내 귀가 시간으로 계산' : ''}</p>
  </section>`
}
function comparison(r: Night, base: Night, worker: boolean) {
  return `<div class="compare">
    <div><small>최장 연속</small><b>${base.best} → ${r.best}분</b></div>
    <div><small>강도 4–5 검수</small><b>${base.high} → ${r.high}분</b></div>
    <div><small>예상 퇴근</small><b>${clock(base.end)} → ${clock(r.end)}</b></div>
    <div><small>추가 대조·서류</small><b>${base.desk} → ${r.desk}분</b></div></div>`
}
function detail(r: Night) {
  return `<details class="card"><summary>검수원 시간표　·　${r.blocks.length}개 구간</summary>
    <p>자정 이후는 다음 날입니다. 여기서 이탈 가능은 쉴 기회를 뜻합니다. 실제 휴게 여부는 미확인입니다.</p>
    <div class="entries">${r.blocks.map((b) => `<div><time>${clock(b.a)} – ${clock(b.b)}</time><span><i class="${b.kind}"></i>${b.why}</span><b>${b.b - b.a}분</b></div>`).join('')}</div></details>
    <section class="card"><div class="line"><h3>선박별 입항과 작업 순서</h3><small>시각은 한국 기준 · 가상 선박</small></div>
    <div class="fleet">${r.ships
      .map(
        (s) => `<div>
      <strong>${s.code}선　${s.carry ? '전조 출항' : s.prior ? '이미 접안' : '신규 입항'} · ${s.operation}</strong><small>${s.prior ? '전조에서 인계' : '표본 입항 ' + stamp(s.observed!)}</small>
      <div class="times">${[
        ['예정 입항', s.eta],
        ['적용 입항', s.arrival],
        ['접안', s.berth],
        ['대상분 종료', s.cargoEnd],
        ['출항 추정', s.depart],
      ]
        .map(([k, t]) => `<span>${k}<b>${stamp(+t)}</b></span>`)
        .join('')}</div>
    </div>`,
      )
      .join('')}</div>
    <div class="entries tasks">${r.tasks.map((t) => `<div><time>${clock(t.start)} – ${clock(t.finish)}</time><span>${t.ship.code}선 ${t.ship.operation}　${t.title} · ${t.work}분<small>착수 가능 ${stamp(t.ready)}　·　${t.queue ? '순번 지연 ' + t.queue + '분' : '바로 착수'}　·　강도 ${t.grade}/5</small></span><b>${t.backup ? '별도 조' : t.handover ? '주간조 가정' : '야간 담당'}</b></div>`).join('')}</div>
    ${r.routed.length ? `<p class="actionText">현장 반장 확인 · 예정된 재확인 중 ${r.routed.length}건은 기존 업무와 겹칩니다. 원담당 시간에는 포함하지 않았습니다. ${r.routed.map((c) => clock(c.t) + ' ' + c.reason + ' ' + c.len + '분').join(' / ')}</p>` : ''}
    <p>별도 조와 다음 조의 근무는 합산하지 않습니다. 착수 순서는 작업 준비가 끝나는 시각을 따릅니다. 주간조는 07시 이후 준비합니다. 06~07시 인수 공백은 반장이 확인해야 합니다. 의뢰 외 선박의 현장 작업은 집계하지 않습니다.</p></section>`
}
const ordered = [...Array(61)].map((_, i) => i + 1)
function pick(params: URLSearchParams, key: string, values: number[], fallback: number) {
  const v = Number(params.get(key))
  return params.has(key) && values.includes(v) ? v : fallback
}
const keys = ['early', 'relief', 'split', 'pass', 'hold', 'noCarry'] as const
export function decode(params: URLSearchParams) {
  const n = pick(params, 'night', ordered, 10)
  const opts: Options = {
    scope: pick(params, 'scope', [0, 1, 2, 3, 4], 0),
    support: pick(params, 'support', [0, 1, 2, 3], 0),
    reply: pick(params, 'reply', [0, -1, 30, 90, 180], 0),
    target: pick(params, 'target', [30, 60, 90], 60),
    extra: pick(params, 'extra', [0, 30, 45, 90], 0),
    shift: pick(params, 'shift', [0, 60, 120], 0),
  }
  if (params.has('sky')) opts.sky = pick(params, 'sky', [0, 1, 2, 3, 4], all[n - 1].sky)
  for (const k of keys) opts[k] = params.get(k) === '1'
  return { n, opts }
}
function encode(n: number, o: Options) {
  const p = new URLSearchParams({ night: String(n) })
  if (o.sky !== undefined) p.set('sky', String(o.sky))
  for (const k of ['target', 'extra', 'shift', 'scope', 'support', 'reply'] as const)
    if (o[k] && (k !== 'target' || o[k] !== 60)) p.set(k, String(o[k]))
  for (const k of keys) if (o[k]) p.set(k, '1')
  return p
}
function calendar(r: Night) {
  const groups = all.map((x) => (x.target === r.target ? x : runNight(x.n, { target: r.target })))
  return `<section class="card"><div class="line"><h3>61일 야간 근무 비교</h3><small>가상 근무일 · 기준 조건 · 연속 ${r.target}분</small></div>
    <div class="distribution">${['good', 'mid', 'bad'].map((t, i) => `<span class="${t}">${['연속 가능', '분할만 가능', '확인분 미달'][i]} <b>${groups.filter((x) => tone(x) === t).length}일</b></span>`).join('')}</div>
    <p>날짜를 누르면 해당 날짜의 기준 조건이 열립니다. 시간 기준은 유지합니다. 숫자는 연속으로 이탈할 수 있는 최장 시간(분)입니다.</p>
    <div class="days">${groups.map((x) => `<button data-day="${x.n}" class="${tone(x)}" aria-pressed="${x.n === r.n}" aria-label="${label(x.n)} ${x.status} ${x.best}분">${label(x.n)}<b>${x.best}</b></button>`).join('')}</div>
    <p>담당 한 자리의 61개 독립 가상 근무입니다. 이탈 미확인 시간은 제외한 하한입니다. 같은 근로자가 연속으로 근무하는 설정은 아닙니다. 실제 누락률이나 현장의 발생 확률로 볼 수 없습니다.</p></section>`
}
function source() {
  return `<details class="card"><summary>공개 자료와 가정은 어떻게 구분했나요?</summary>
  <h4>공개 입항 기록 · 2024–2025년</h4><p><a href="https://www.data.go.kr/data/15168164/fileData.do" target="_blank" rel="noreferrer">여수광양항만공사 입항 선박 정보 ↗</a>에서 광양항 제품부두의 일반화물선·산물선 벌크선·철강재운반선 ${evidence.arrivals.toLocaleString('ko-KR')}건을 추렸습니다. 여러 선석을 합친 입항 간격의 중앙값은 9시간 50분이고, 1시간 이내가 ${evidence.withinHour}쌍입니다.</p>
  <p>19시부터 다음 날 06시까지 모두 관찰할 수 있는 730일 중 신규 입항은 0척 407일, 1척 242일, 2척 이상 81일입니다. 이 중 2025년 4–5월 61일의 시각과 건수만 가상 2026년의 같은 월·일에 옮겼습니다. 선박명과 회사 정보는 사용하지 않습니다.</p>
  <h4>현장 가정 · 실제 휴게 이행 미확인</h4><p>입항과 검수 의뢰를 나눴습니다. 의뢰 외 선박, 기접안선이 없는 날과 전조에서 넘긴 서류도 포함합니다. 접안·작업·출항 시각, 작업량, 기상, 응답 의무와 지원 여력은 가정입니다. 새 배마다 접안까지 24–119분, 이후 착수 가능까지 12–54분을 둡니다. 검수를 동시에 두 건 진행하지 않습니다. 근무 마감 준비 전까지 착수하지 못한 현장 작업은 다음 조 한 자리에 순서대로 배정합니다. 인수 확인은 별도입니다.</p>
  <p>인계·이동과 재확인을 제외한 뒤 즉시 응답 의무가 풀린 구간만 합산합니다. 강도 3은 수량·외관 확인, 4는 개별 대조, 5는 반복 재확인까지 포함한 가상 척도입니다. 강도에서 개인 피로 점수를 추정하지 않습니다. 연속 시간 기준은 시연용입니다.</p>
  <p><a target="_blank" rel="noreferrer" href="https://www.work24.go.kr/wk/a/b/1500/empDetailAuthView.do?infoTypeGroup=tb_workinfoworknet&amp;wantedAuthNo=K162222611200013">광양 제품부두 공고 ↗</a>의 중심은 수출 철강제품 선적 검수입니다. <a href="https://www.pasc.co.kr/02m05" target="_blank" rel="noreferrer">동종업체의 작업 전후 분담 ↗</a>을 참고했습니다. 양하와 장치장 대조, 출항 뒤 회신은 계약 범위를 바꾼 가상 사례입니다.</p>
  <p><a href="https://github.com/ionholic/team7-hackathon/blob/main/docs/flow.md" target="_blank" rel="noreferrer">시간 산식과 가정 전체 보기 ↗</a></p></details>`
}

function controls(r: Night, o: Options, worker: boolean) {
  const select = (
    name: string,
    title: string,
    values: (string | number)[][],
    v: number,
    disabled = false,
  ) =>
    `<label>${title}<select aria-label="${title}" data-name="${name}" ${disabled ? 'disabled' : ''}>${values.map(([value, text]) => `<option value="${value}" ${value === v ? 'selected' : ''}>${text}</option>`).join('')}</select></label>`
  const conditional = (k: (typeof keys)[number], title: string, text: string) =>
    `<button data-option="${k}" aria-pressed="${!!o[k]}"><b>${o[k] ? '✓ ' : '＋ '}${title}</b><small>${text}</small></button>`
  const extra = [
    [0, '기준'],
    [30, '+30분'],
    [45, '+45분'],
    [90, '+90분'],
  ]
  const delayed = [
    [0, '표본 시각'],
    [60, '+60분'],
    [120, '+120분'],
  ]
  const effect = effects[r.sky]
  const ref = all[r.n - 1]
  const duration = (a: Night) => a.best + '분'
  return `<section class="card">
    <div class="line"><h3>${worker ? '어떤 지원이 도움이 될까요?' : '같은 날, 운영 조건 바꾸기'}</h3><button data-reset>기준으로 복원</button></div>
    <div class="selectors">
      ${select(
        'sky',
        '날씨와 조치',
        skies.map((s, i) => [i, s + (r.defaultSky === i ? ' · 기준' : '')]),
        r.sky,
      )}
      ${select('shift', '첫 신규선 입항', !arrivals[r.n - 1].length ? [[0, '신규선 없음']] : delayed, o.shift || 0, !arrivals[r.n - 1].length)}
      ${select('extra', '잔량 검수 연장', extra, o.extra || 0, !r.hasPrior)}
      ${select(
        'target',
        '연속 시간 기준',
        [30, 60, 90].map((v) => [v, v + '분']),
        r.target,
      )}
    </div>
    <p>${effect.note}　·　신규선 접안 +${effect.berth}분　·　검수 건당 +${effect.work}분</p>
    <div class="options">
      ${conditional('early', '재개 통보 앞당김', '90분 먼저 통보 · 최장 ' + duration(runNight(r.n, { ...o, early: true })))}
      ${conditional('relief', '무전 90분 인수', '첫 대기부터 응답 분담 · 최장 ' + duration(runNight(r.n, { ...o, relief: true })))}
      ${conditional('split', '중복 검수 분담', '겹친 신규선 1척 · 최장 ' + duration(runNight(r.n, { ...o, split: true })))}
    </div>
    <div class="options extraops">
      ${conditional('hold', '이탈 승인 미확인', '남은 시간을 여유에서 제외')}
      ${conditional('noCarry', '전조 배정 제외', '신규 의뢰만 남기기')}
    </div>
    ${!r.canHelp && (o.split || o.relief) ? '<p class="actionText">지원 인수가 성립되지 않아 원래 담당자가 계속 맡습니다.</p>' : ''}
    ${o.relief && r.canHelp ? `<p>${r.reliefAt === undefined ? '인수할 호출 대기가 없습니다.' : clock(r.reliefAt) + '부터 최대 90분 동안 무전만 넘깁니다. 서류와 실물 재확인은 본인이 맡습니다.'}</p>` : ''}
    ${o.split && r.canHelp ? `<p>${r.assigned ? '별도 조가 ' + r.tasks.find((t) => t.backup)!.ship.code + '선 검수를 맡습니다. 뒤의 작업을 야간에 더 맡으면 퇴근이 늦어질 수도 있습니다.' : '별도 조에 넘길 중복 신규선이 없습니다.'}</p>` : ''}
    <h4>기준 → 현재 조건</h4>
    ${comparison(r, ref, worker)}
    <p>확정 통보, 무전 인수, 검수 분담은 서로 다른 조치입니다. 지원조는 자격과 배정 가능 시간이 확인된 경우만 투입한다고 가정합니다.</p>
  </section>`
}
const tablesNames = Object.keys(tables([])) as (keyof ReturnType<typeof tables>)[]
function save(name: string, table: (string | number)[][]) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv(table)], { type: 'text/csv;charset=utf-8' }))
  a.download = '쉼표_가상_' + name + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
class ShiftFlow extends HTMLElement {
  private pane = this.attachShadow({ mode: 'open' })
  private worker = false
  private logs = new Map<number, PrivateLog>()
  private record() {
    const n = this.state.n
    if (!this.logs.has(n)) this.logs.set(n, initialLog())
    return this.logs.get(n)!
  }
  private state = decode(new URLSearchParams())
  private read = () => {
    const q = location.hash.split('?')[1] || ''
    this.state = decode(new URLSearchParams(q))
    this.draw()
  }
  constructor() {
    super()
    this.pane.addEventListener('click', (e) => {
      const btn = (e.target as Element).closest('button')
      if (!btn) return
      const { day, option, reset, download } = btn.dataset
      const { opts: o } = this.state
      if (download !== undefined) {
        const table = tablesNames[Number(download)]
        if (table) save('61일_기준_' + table, tables()[table])
        else save('선택일_적용_시간표', tables([runNight(this.state.n, o)]).개인시간표)
        return
      }
      if (day !== undefined) this.state = { n: +day, opts: { target: o.target } }
      if (reset !== undefined) this.state.opts = {}
      if (option && keys.includes(option as (typeof keys)[number])) {
        const k = option as (typeof keys)[number]
        o[k] = !o[k]
      }
      this.update()
      if (day !== undefined) this.scrollIntoView({ block: 'start' })
      else if (option)
        this.pane
          .querySelector<HTMLButtonElement>('[data-option="' + option + '"]')
          ?.focus({ preventScroll: true })
    })
    this.pane.addEventListener('change', (e) => {
      const el = e.target as HTMLSelectElement
      if (el.hasAttribute('data-actual')) {
        const time = (el as unknown as HTMLInputElement).valueAsNumber / 60000
        this.record().actual = Number.isFinite(time) ? 300 + time : 0
        this.draw()
        return
      }
      const name = el.dataset.name
      if (name && ['home', 'prep', 'next', 'fatigue', 'rest'].includes(name)) {
        this.record()[name as keyof PrivateLog] = Number(el.value)
        this.draw()
        this.pane
          .querySelector<HTMLSelectElement>('[data-name="' + name + '"]')
          ?.focus({ preventScroll: true })
        return
      }
      if (name === 'night') this.state = { n: +el.value, opts: { target: this.state.opts.target } }
      else if (name) this.state.opts = { ...this.state.opts, [name]: +el.value }
      this.update()
      this.pane
        .querySelector<HTMLSelectElement>('[data-name="' + name + '"]')
        ?.focus({ preventScroll: true })
    })
  }
  connectedCallback() {
    this.worker = this.hasAttribute('worker')
    window.addEventListener('hashchange', this.read)
    this.read()
  }
  disconnectedCallback() {
    window.removeEventListener('hashchange', this.read)
  }
  private update() {
    const { n, opts } = this.state
    try {
      history.replaceState(null, '', (this.worker ? '#worker?' : '#flow?') + encode(n, opts))
    } catch {
      /* Offline file */
    }
    this.draw()
  }
  private draw() {
    const { n, opts: o } = this.state
    const worker = this.worker,
      r = runNight(n, o)
    const params = encode(n, o)
    const url = worker
      ? (location.protocol === 'file:'
          ? './쉼표비즈.html'
          : 'https://ionholic.github.io/team7-hackathon/') +
        '#flow?' +
        params
      : personalUrl(location.origin, params)
    const opened = [...this.pane.querySelectorAll('details')].map((d) => d.open)
    this.pane.innerHTML = `<style>${styles}</style>
    <article>
      <div class="line head"><div><small>광양항 제품부두　/　2026년 4–5월 가상 근무</small>
        <h1>${worker ? '내 근무와 회복 시간' : '선적·양하와 야간 근무'}</h1></div>
        <select data-name="night" aria-label="야간 근무일">${all.map((x) => `<option value="${x.n}" ${x.n === n ? 'selected' : ''}>${label(x.n)}　신규 ${arrivals[x.n - 1].length}척</option>`).join('')}</select>
      </div>
      <div class="examples">${examples.map(([d, txt]) => `<button data-day="${d}" aria-pressed="${d === n}"><small>${label(d)}</small>${txt}</button>`).join('')}</div>
      ${summary(r, worker)}
      <div class="line note"><span>입항 시각은 공개 표본에서 가져왔습니다. 접안·출항·작업·휴게 기회는 가정입니다.</span>
      <a href="${url}" target="_blank" rel="noreferrer">${worker ? '같은 조건으로 쉼표 비즈 열기' : '같은 조건으로 개인용 쉼표 열기'} ↗</a></div>
      ${orders(r, o, worker)}
      ${worker ? recovery(r, this.record()) : ''}
      ${controls(r, o, worker)}
      ${detail(r)}
      ${calendar(r)}
      ${source()}
      ${worker ? '' : `<section class="card"><h3>가상 데이터 내려받기</h3><p><a href="./night-shifts.xlsx" download="광양항_야간근무_가상데이터_61일.xlsx">61일 가상 데이터와 조건별 비교표 · 엑셀 ↓</a></p><div class="downloads">${tablesNames.map((x, i) => `<button data-download="${i}">61일 기준 · ${x} CSV ↓</button>`).join('')}<button data-download="9">현재 조건 · 시간표 CSV ↓</button></div></section>`}
      <a href="${worker ? '#worker' : '#home'}">← ${worker ? '개인 근무 기록' : '월간 대시보드'}으로 돌아가기</a>
    </article>`
    this.pane.querySelectorAll('details').forEach((d, i) => {
      d.open = !!opened[i]
    })
  }
}
if (!customElements.get('shift-flow')) customElements.define('shift-flow', ShiftFlow)
