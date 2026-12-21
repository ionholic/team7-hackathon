import { useState } from 'react'
import {
  ArrowRight,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  Coffee,
  Download,
  Info,
  LockKeyhole,
  ShieldCheck,
  TrendingUp,
  UsersRound,
} from 'lucide-react'
import {
  report,
  person,
  num,
  pct,
  teams,
  requests,
  burden,
  type Report,
  type Entry,
  type Level,
} from './model.ts'
import { Dialog, Head, Jump, MonthSelect, Persona, range, Rule, saveCSV, useBiz } from './ui.tsx'
import { MonthlyTabs, MonthlyNumbers, DayPreview } from './Monthly.tsx'
import { comparisonCSV } from './monthly.ts'
import { ChangeList, pendingTotal } from './Exchange.tsx'
import { useLink } from './link.tsx'
import { LabEntrance } from './PortLab.tsx'
import { Port } from './Port.tsx'

function Indicators({ r }: { r: Report }) {
  const metrics = [
    {
      label: '야간 근무',
      value: r.size,
      unit: '건',
      note: `검수원 ${r.workers}명 · 예상 고강도 ${r.groups[0].size}건`,
      icon: UsersRound,
      tone: 'teal',
    },
    {
      label: '전후 응답률',
      value: r.survey ? pct(r.survey.pairs, r.size) : null,
      unit: '%',
      note: r.survey ? `${r.size}건 중 ${r.survey.pairs}건 응답` : '집단 통계 비공개',
      icon: ClipboardCheck,
      tone: 'violet',
    },
    {
      label: '피로 2점 이상 상승',
      value: r.survey?.rate,
      unit: '%',
      note: r.survey ? `응답 ${r.survey.pairs}건 중 ${r.survey.up}건` : '집단 통계 비공개',
      icon: TrendingUp,
      tone: 'blue',
    },
    {
      label: '휴게 누락률',
      value: pct(r.lost, r.size),
      unit: '%',
      note: `전체 ${r.size}건 중 ${r.lost}건`,
      icon: Coffee,
      tone: 'orange',
    },
  ]
  return (
    <div className="metrics">
      {metrics.map(({ icon: Icon, label, value, unit, tone, note }) => (
        <article key={label} className={'card metric ' + tone}>
          <div className="flex">
            <b>{label}</b>
            <span className="tile">
              <Icon size={20} />
            </span>
          </div>
          <strong>
            {value == null ? (
              '비공개'
            ) : (
              <>
                {num(value)}
                <span>{unit}</span>
              </>
            )}
          </strong>
          <small>{note}</small>
        </article>
      ))}
    </div>
  )
}
function Compare({ r }: { r: Report }) {
  const { show } = useBiz()
  return (
    <section className="card compare">
      <div className="flex">
        <div className="row">
          <h2>예상 강도별 피로와 휴게</h2>
          <button className="mini" aria-label="집계 기준 확인" onClick={() => show({ kind: 'info' })}>
            <CircleHelp size={16} />
          </button>
        </div>
        <div className="legend">
          <span>피로 2점 이상 상승</span>
          <span>휴게 누락</span>
        </div>
      </div>
      <div className="chart">
        {r.groups.map(({ level, size, lost, survey, rate }) => (
          <div className="pair" key={level}>
            <div className="category">
              <b>{level}</b>
              <span>{size}건</span>
            </div>
            <div className="rails">
              {[
                { label: '피로 상승', v: survey?.rate, n: survey?.up, d: survey?.pairs },
                { label: '휴게 누락', v: rate, n: lost, d: size },
              ].map(({ label, v, n, d }) => (
                <div
                  className="rail"
                  key={label}
                  aria-label={label + (v == null ? ' 비공개' : ` ${v}% · ${n}/${d}건`)}
                >
                  {v == null ? (
                    <span className="hiddenRate">
                      <LockKeyhole size={13} /> 공개 보류
                    </span>
                  ) : (
                    <>
                      <div className="track">
                        <div style={{ width: v + '%' }} />
                      </div>
                      <b>{v}%</b>
                      <small>
                        {n} / {d}건
                      </small>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
        <div className="axis">
          {[0, 25, 50, 75, 100].map((n) => (
            <span style={{ left: n + '%' }} key={n}>
              {n}%
            </span>
          ))}
        </div>
      </div>
      {r.survey ? (
        <Rule>
          피로 변화는 전후 응답 {r.survey.pairs}건, 휴게 누락은 전체 근무 {r.size}건 기준입니다.
        </Rule>
      ) : (
        <Rule lock>조별 피로 통계는 참여 인원과 역산 가능성을 확인할 수 없어 공개하지 않습니다.</Rule>
      )}
    </section>
  )
}
function ratioText(times: string) {
  return Number.isInteger(Number(times)) ? times : '약 ' + times
}
function Insight({ r }: { r: Report }) {
  const { next, go, setDay, data } = useBiz()
  const [high, mid] = r.groups
  const times = num(high.lost / high.size / (mid.lost / mid.size))
  const count = data.actions[next].length
  return (
    <section className="card insight">
      <div className="row">
        <span className="signal"></span>
        {next}월 근무 편성 제안
      </div>
      <h2>
        예상 고강도군의 휴게 누락률이
        <br />
        보통 강도의 <strong>{ratioText(times)}배</strong>입니다
      </h2>
      <p>
        {high.size}건 중 {high.lost}건에서 쉬지 못했습니다.
        <br />
        새벽 2시 교대 인원을 먼저 검토하세요.
      </p>
      <button
        className="cta"
        onClick={() => {
          if (count) {
            go('record')
          } else {
            setDay(7)
            go('plan')
          }
        }}
      >
        {count ? `지원 ${count}건 확인하기` : `${next}월 배정 검토`}
        <ArrowRight size={16} />
      </button>
      <Port />
    </section>
  )
}
function TeamPanel() {
  const { logs, go } = useBiz()
  const roll = teams.map((team) => {
    const rows = logs.filter((e) => person(e.staff).team === team)
    const val = (plan: boolean) => rows.reduce((a, e) => a + burden(e, plan), 0) / rows.length
    return { team, before: val(true), after: val(false) }
  })
  return (
    <section className="card panel">
      <div className="flex">
        <h2>조별 평균 업무 부담</h2>
        <Jump page="staff">근무 기록</Jump>
      </div>
      <div className="flex desc">
        <small>근무 1건당 점·시간</small>
        <div className="legend loads">
          <span>예상</span>
          <span>실제</span>
        </div>
      </div>
      <div className="teamRows">
        {roll.map(({ team, before, after }) => (
          <button key={team} className="teamBar" onClick={() => go('staff', team)}>
            <b>{team}조</b>
            <div>
              <i style={{ width: (before / 40) * 100 + '%' }} />
              <i style={{ width: (after / 40) * 100 + '%' }} />
            </div>
            <span>
              {num(before)} <ArrowRight size={13} /> <b>{num(after)}</b>
            </span>
            <ChevronRight size={15} />
          </button>
        ))}
      </div>
    </section>
  )
}
function Pending() {
  const { data, show, month } = useBiz()
  const { live } = useLink()
  const total = pendingTotal(month, data, live.requested && !live.cover)
  const pending = requests(month, data).filter((q) => !data.decisions[q.requestId])
  return (
    <section className="card panel">
      <div className="flex">
        <div className="row">
          <h2>조정·정정 요청</h2>
          <span className="bubble">{total}</span>
        </div>
        <Jump page="inbox">전체 보기</Jump>
      </div>
      <ChangeList compact />
      {pending.length ? (
        pending.map((q) => (
          <button
            key={q.requestId}
            className="pending"
            onClick={() => show({ kind: 'request', id: q.requestId })}
          >
            <Persona {...person(q.log.staff)} />
            <span>
              {q.field} 정정
              <small>
                {month}월 {q.log.day}일 야간
              </small>
            </span>
            <ChevronRight size={17} />
          </button>
        ))
      ) : !total ? (
        <p className="empty">검토 대기 중인 요청이 없습니다.</p>
      ) : null}
    </section>
  )
}
export function Dashboard() {
  const { month, logs, show, go } = useBiz()
  const r = report(month, logs)
  return (
    <>
      <Head
        title="월간 대시보드"
        caption={range(month) + '　·　야간조 전체　·　검수원 ' + r.workers + '명'}
      >
        <MonthSelect />
        <button className="outline directStage" onClick={() => go('stage')}>
          발표 시작 <ArrowRight size={16} />
        </button>
        <button className="primary" onClick={() => show({ kind: 'export' })}>
          <Download />
          월간 보고서
        </button>
      </Head>
      <div className="monthlyNav flex wrap">
        <MonthlyTabs />
        <small>4월 → 5월 증감은 반올림 전 기준 · 고강도는 실제 4~5점</small>
      </div>
      <MonthlyNumbers />
      <div className="split">
        <Compare r={r} />
        <Insight r={r} />
      </div>
      <DayPreview />
      <LabEntrance />
      <div className="split bottom">
        <TeamPanel />
        <Pending />
      </div>
      <div className="privacy-note">
        <ShieldCheck size={15} /> 피로 응답은 참여자 10명 이상인 집단의 통계만 제공합니다.{' '}
        <button className="link" onClick={() => show({ kind: 'privacy' })}>
          공개 범위
        </button>
      </div>
    </>
  )
}
function detailed(logs: Entry[], level: Level) {
  const rows = logs.filter((e) => e.level === level)
  const avg = (f: (e: Entry) => number) => num(rows.reduce((s, e) => s + f(e), 0) / rows.length)
  return [
    level,
    rows.length,
    avg((e) => burden(e, true)),
    avg((e) => burden(e)),
    avg((e) => Math.abs(e.actual - e.expected)),
    rows.filter((e) => e.rest === '지연').length,
    rows.filter((e) => e.rest === '누락').length,
  ]
}
const historyLabels = [
  '예상 강도',
  '근무 건수',
  '평균 예상 부담',
  '평균 실제 부담',
  '평균 강도 오차',
  '휴게 지연',
  '휴게 누락',
]
export function Analysis() {
  const { month, logs, go, show, selectedTeam } = useBiz()
  const [team, setTeam] = useState(selectedTeam)
  const r = report(month, logs, team)
  const slice = logs.filter((x) => !team || person(x.staff).team === team)
  return (
    <>
      <Head title="피로·휴게 분석" caption="야간 근무를 대표 작업의 예상 강도에 따라 비교합니다.">
        <select aria-label="근무조 필터" value={team} onChange={(e) => setTeam(e.target.value)}>
          <option value="">전체 근무조</option>
          {teams.map((t) => (
            <option key={t} value={t}>
              {t}조
            </option>
          ))}
        </select>
        <MonthSelect />
        <button className="outline" onClick={() => show({ kind: 'info' })}>
          <Info />
          집계 기준
        </button>
      </Head>
      <Indicators r={r} />
      <div className="split">
        <Compare r={r} />
        <section className="card panel">
          <h2>전후 응답 현황</h2>
          {r.survey ? (
            <>
              <p className="muted">전후 응답을 갖춘 근무만 비교합니다.</p>
              {r.groups.map((g) => (
                <div key={g.level} className="ratio">
                  <div className="flex">
                    <b>{g.level}</b>
                    {g.survey!.pairs} / {g.size}건
                  </div>
                  <div className="track">
                    <div style={{ width: pct(g.survey!.pairs, g.size) + '%' }} />
                  </div>
                  <div className="flex">
                    <span>미완료 {g.size - g.survey!.pairs}건</span>
                    <b>{pct(g.survey!.pairs, g.size)}%</b>
                  </div>
                </div>
              ))}
              <Rule>미완료 {r.size - r.survey.pairs}건은 피로 변화 계산에서 제외합니다.</Rule>
            </>
          ) : (
            <div className="shield">
              <LockKeyhole />
              <h3>피로 통계 공개 보류</h3>
              <p>
                배정 인원과 통계 참여자 수는 다릅니다.
                <br />
                전체 근무조에서만 확인할 수 있습니다.
              </p>
              <button className="outline" onClick={() => setTeam('')}>
                전체 보기
              </button>
            </div>
          )}
        </section>
      </div>
      <section className="card panel">
        <div className="flex wrap">
          <h2>업무 부담과 휴게 이력</h2>
          <button className="link" onClick={() => go('staff', team)}>
            작업 이력 확인
            <ChevronRight />
          </button>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {historyLabels.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.groups.map((g) => (
                <tr key={g.level}>
                  {detailed(slice, g.level).map((v, i) => (
                    <td key={i}>
                      {v}
                      {['', '건', '점·시간', '점·시간', '점', '건', '건'][i]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Rule>
          강도 오차는 첫 작업의 예상과 실제 강도 차이를 절댓값으로 평균한 값입니다. 늦게 쉰 근무는
          누락에서 제외합니다.
        </Rule>
      </section>
    </>
  )
}
export function Help({ mode }: { mode: 'privacy' | 'info' | 'export' }) {
  const { month, logs, data, close, notify } = useBiz()
  const r = report(month, logs)
  function exportData() {
    saveCSV(`쉼표비즈_2026-${month}_야간조_집계`, [
      [`2026년 ${month}월 야간조 전체 · 가상 자료`, '검수원 수', r.workers, '근무 건수', r.size],
      [
        '예상 강도',
        '전체 근무',
        '전후 응답 근무',
        '피로 2점 이상 상승',
        '상승률(%)',
        '휴게 누락',
        '누락률(%)',
        '휴게 지연',
      ],
      ...r.groups.map((g) => [
        g.level,
        g.size,
        g.survey?.pairs ?? '보류',
        g.survey?.up ?? '보류',
        g.survey?.rate ?? '보류',
        g.lost,
        g.rate,
        g.late,
      ]),
      [],
      historyLabels,
      ...r.groups.map((g) => detailed(logs, g.level)),
      [],
      ['4월과 5월 운영 비교 · 근무 시작일 기준 · 실제 강도 4~5점'],
      ...comparisonCSV(data.edits),
      [],
      ['업무 부담 단위는 점·시간입니다. 피로 변화는 전후 응답, 휴게 누락은 전체 근무 기준입니다.'],
    ])
    close()
    notify('월간 집계 CSV를 만들었습니다.')
  }
  return (
    <Dialog title={{ privacy: '관리자 공개 범위', info: '집계 기준', export: '월간 보고서' }[mode]}>
      <div className="body copy">
        {mode === 'export' ? (
          <>
            <h3>2026년 {month}월 · 야간조 전체</h3>
            <p>
              검수원 {r.workers}명의 근무 {r.size}건을 예상 강도별로 요약합니다. 피로 변화와 휴게 누락,
              예상·실제 업무 부담과 4·5월 항차 및 근무 비교가 포함됩니다.
            </p>
            <Rule lock>이름, 개인별 근태, 응답자 명단과 건강 기록은 내보내지 않습니다.</Rule>
            <button className="primary" onClick={exportData}>
              <Download />
              집계 CSV 저장
            </button>
            <button
              className="outline"
              onClick={() => {
                close()
                setTimeout(() => window.print(), 120)
              }}
            >
              인쇄 / PDF 저장
            </button>
          </>
        ) : mode === 'privacy' ? (
          <>
            <h3>현장 관리자에게 보이는 정보</h3>
            <p>
              담당자의 배정, 실제 근무와 휴게, 관리자가 확인한 작업 강도, 제출된 정정 요청과 처리 결과를
              확인합니다.
            </p>
            <h3>근로자 기기에 남는 정보</h3>
            <p>
              수면 구간, 반응속도 검사 결과, 개인 컨디션과 피로 점수, 체감 강도는 이 앱에 가져오지
              않습니다.
            </p>
            <h3>통계로만 확인하는 정보</h3>
            <p>
              근무 전후 체크에 참여한 중복 제외 인원이 10명 이상인 집단만 비교합니다. 작은 집단을 역산할
              수 있는 다른 집계도 보류합니다.
            </p>
            <Rule lock>
              가상 데이터 시연입니다. 개인 앱 및 회사 시스템과 연결되지 않으며 실제 계정 인증은 포함하지
              않습니다.
            </Rule>
          </>
        ) : (
          <>
            <h3>피로 2점 이상 상승</h3>
            <p>
              근무 전후 1~5점 척도에서 2점 이상 오른 근무 ÷ 전후 모두 응답한 근무입니다. 개인의 업무
              적합성 판단에 사용할 수 없습니다.
            </p>
            <h3>휴게 누락과 지연</h3>
            <p>
              전체 야간 근무 중 예정된 휴게를 전혀 갖지 못한 경우가 누락입니다. 예정보다 늦게라도 쉰
              경우는 지연으로 따로 셉니다.
            </p>
            <h3>업무 부담과 예상 강도</h3>
            <p>
              실작업 시간에 작업별 강도(1~5)를 곱해 합산합니다. 대기와 휴게는 제외합니다. 가장 긴 작업의
              예상 강도를 기준으로 4~5점은 높음, 3점은 보통으로 분류합니다. 한 근무는 한 번만 셉니다.
            </p>
            <Rule>
              업무 부담은 배분을 비교하기 위한 예시 값입니다. 피로와의 인과관계나 실제 건강 상태를
              의미하지 않습니다.
            </Rule>
          </>
        )}
      </div>
    </Dialog>
  )
}
