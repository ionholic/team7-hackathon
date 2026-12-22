import { ClosedMonths } from './MonthOps.tsx'
import { ChangeEntry } from './ShiftChange.tsx'
import { ConditionStudy } from './ConditionStudy.tsx'
import { PairedPanel } from './PortEvidence.tsx'
import { FlowEntry } from './flow/Flow.tsx'
import { useState } from 'react'
import {
  CalendarDays,
  ClipboardList,
  ArrowRight,
  ChevronRight,
  ChartNoAxesColumnIncreasing,
  GitCompareArrows,
  CloudSun,
  CircleHelp,
  Download,
  Info,
  ShieldCheck,
  Ship,
} from 'lucide-react'
import {
  report,
  person,
  num,
  pct,
  teams,
  requests,
  burden,
  staffSummary,
  people,
  type Report,
  type Entry,
  type Level,
} from './model.ts'
import { Dialog, Head, Jump, MonthSelect, Persona, range, Rule, saveCSV, useBiz } from './ui.tsx'
import { KitPreview } from './KitSchedule.tsx'
import { MonthlyTabs, MonthlyNumbers } from './Monthly.tsx'
import { comparisonCSV } from './monthly.ts'
import { ChangeList, pendingTotal } from './Exchange.tsx'
import { useLink } from './link.tsx'
import './business.css'

function FatiguePanel({ r }: { r: Report }) {
  const { show } = useBiz()
  const [high, ordinary] = r.groups
  const difference =
    high.survey && ordinary.survey
      ? pct(high.survey.up, high.survey.pairs) - pct(ordinary.survey.up, ordinary.survey.pairs)
      : null
  return (
    <section className="card panel fatiguePanel">
      <div className="flex wrap">
        <div className="row">
          <h2>근무 전후 피로 변화</h2>
          <button className="mini" aria-label="집계 기준 확인" onClick={() => show({ kind: 'info' })}>
            <CircleHelp size={16} />
          </button>
        </div>
        {difference !== null && (
          <span className="fatigueDelta">
            고강도–보통 {difference > 0 ? '+' : ''}
            {num(difference)}%p
          </span>
        )}
      </div>
      <p className="muted">예상 강도별로 피로가 2점 이상 오른 근무의 비율</p>
      {r.survey ? (
        <>
          <div className="fatigueGroups">
            {r.groups.map(({ level, size, survey }) => {
              const s = survey!
              return (
                <div className="fatigueGroup" data-level={level} key={level}>
                  <span className="fatigueLabel">{level === '높음' ? '예상 고강도' : '예상 보통'}</span>
                  <div className="fatigueNumber">
                    <strong>
                      {num(s.rate)}
                      <span>%</span>
                    </strong>
                    <small>
                      {s.up} / {s.pairs}건
                    </small>
                  </div>
                  <div className="fatigueTrack" aria-hidden="true">
                    <i style={{ width: s.rate + '%' }} />
                  </div>
                  <small>
                    {size}건 중 {s.pairs}건 전후 응답 · {num(pct(s.pairs, size))}%
                  </small>
                </div>
              )
            })}
          </div>
          <div className="fatigueSummary">
            <b>전후 응답률 {num(pct(r.survey.pairs, r.size))}%</b>
            <span>
              {r.survey.pairs} / {r.size}건 · 동의 집단 집계
            </span>
          </div>
        </>
      ) : (
        <Rule lock>조별 피로 통계는 참여 인원과 역산 가능성을 확인할 수 없어 공개를 보류합니다.</Rule>
      )}
    </section>
  )
}
function ActualPanel({ logs }: { logs: Entry[] }) {
  const n = logs.length
  const mean = (planned: boolean) => (n ? logs.reduce((sum, e) => sum + burden(e, planned), 0) / n : 0)
  const actual = mean(false)
  const planned = mean(true)
  const high = logs.filter((e) => e.actual >= 4).length
  const max = Math.max(34, actual, planned)
  return (
    <section className="card panel actualPanel">
      <div className="flex wrap">
        <h2>실제 작업 부담</h2>
        <span className="actualIcon">
          <ChartNoAxesColumnIncreasing size={17} />
        </span>
      </div>
      <p className="muted">검수 시간 × 확인한 작업 강도 · 근무 1건 평균</p>
      <strong>
        {num(actual)} <span>점·시간</span>
      </strong>
      <div className="actualBars">
        {[
          ['예상', planned],
          ['실제', actual],
        ].map(([label, amount]) => (
          <div className="actualBar" data-kind={label} key={label}>
            <span>{label}</span>
            <div className="actualTrack" aria-hidden="true">
              <i style={{ width: (Number(amount) / max) * 100 + '%' }} />
            </div>
            <b>{num(Number(amount))}</b>
          </div>
        ))}
      </div>
      <div className="actualSummary">
        <b>
          실제 고강도 {high} / {n}건
        </b>
        <span>확인 강도 4~5점</span>
      </div>
    </section>
  )
}
function Concentration({ logs, team = '' }: { logs: Entry[]; team?: string }) {
  const { go } = useBiz()
  const workers = people
    .filter((p) => !team || p.team === team)
    .map((p) => ({
      ...p,
      ...staffSummary(logs, p.id),
    }))
    .filter((p) => p.rows.length)
  const top = workers.sort((a, b) => b.high - a.high || b.actual - a.actual).slice(0, 5)
  const max = Math.max(1, ...top.map((p) => p.rows.length))
  return (
    <section className="card panel concentration">
      <div className="flex wrap">
        <h2>검수원별 고강도 작업 집중</h2>
        <button className="link" onClick={() => go('staff', team)}>
          전체 근무 기록 <ChevronRight />
        </button>
      </div>
      <p className="muted">실제 고강도 검수가 가장 많았던 5명 · 고강도 / 전체 야간 근무</p>
      <div className="concentrationRows">
        {top.map((p) => (
          <div className="concentrationRow" key={p.id}>
            <div>
              <b>{p.name}</b> <small>{p.team}조</small>
            </div>
            <div className="concentrationTrack" aria-hidden="true">
              <span style={{ width: (p.rows.length / max) * 100 + '%' }}>
                <i style={{ width: (p.high / p.rows.length) * 100 + '%' }} />
              </span>
            </div>
            <b>
              {p.high} / {p.rows.length}건
            </b>
          </div>
        ))}
      </div>
    </section>
  )
}
function NextPlan() {
  const { next, go } = useBiz()
  return (
    <section className="card panel nextComparison">
      <div className="row">
        <span className="actualIcon">
          <GitCompareArrows size={17} />
        </span>
        <span>{next}월 야간 근무</span>
      </div>
      <h2>
        연속 고강도 배정을
        <br />
        줄일 수 있을까요?
      </h2>
      <p>같은 선박과 필요 인원으로 편성안을 비교합니다.</p>
      <button className="cta" onClick={() => go('compare')}>
        {next}월 편성안 비교 <ArrowRight size={16} />
      </button>
    </section>
  )
}
function RestPanel({ r }: { r: Report }) {
  return (
    <section className="card panel restPanel">
      <h2>휴게 운영</h2>
      <p className="muted">전체 야간 근무 {r.size}건 · 배정 당시 예상 강도 기준</p>
      <div className="restGroups">
        {r.groups.map((g) => (
          <div key={g.level}>
            <b>
              예상 {g.level === '높음' ? '고강도' : '보통'} · {g.size}건
            </b>
            <p>
              누락{' '}
              <strong>
                {g.lost}건{g.size ? ' (' + num(g.rate) + '%)' : ''}
              </strong>{' '}
              · 지연 <strong>{g.late}건</strong>
            </p>
          </div>
        ))}
      </div>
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
  const { month, next, data, logs, show, go } = useBiz()
  const { live } = useLink()
  const pending = pendingTotal(month, data, live.requested && !live.cover)
  const remaining = data.plans[next].filter((job) => !job.confirmed).length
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
      <ChangeEntry />
      <section className="workLinks" aria-label="주요 업무">
        <button className="card" onClick={() => go('inbox')}>
          <span className="workIcon">
            <ClipboardList />
          </span>
          <span>
            <small>교체·근태 정정</small>
            <strong>
              검토 대기 <b>{pending}건</b>
            </strong>
          </span>
          <ChevronRight />
        </button>
        <button className="card" onClick={() => go('plan')}>
          <span className="workIcon">
            <CalendarDays />
          </span>
          <span>
            <small>{next}월 근무 편성</small>
            <strong>
              미확정 <b>{remaining}건</b>
            </strong>
          </span>
          <ChevronRight />
        </button>
        <button className="card" onClick={() => go('port')}>
          <span className="workIcon">
            <Ship />
          </span>
          <span>
            <small>광양항 KIT · 공개 자료</small>
            <strong>선박 현황</strong>
          </span>
          <ChevronRight />
        </button>
      </section>
      <ConditionStudy month={month} />
      <FlowEntry note="입항 전 준비와 출항 후 서류, 검수 분담 비교" />
      <div className="monthlyNav flex wrap">
        <MonthlyTabs />
        <small>시간표는 KIT 공개 일정 · 월간 분석은 야간 {r.size}건의 연습용 표본</small>
      </div>
      <ClosedMonths />
      <KitPreview />
      <div className="businessSplit">
        <FatiguePanel r={r} />
        <ActualPanel logs={logs} />
      </div>
      <div className="businessSplit">
        <Concentration logs={logs} />
        <NextPlan />
      </div>
      <section className="businessMonthly" aria-label="월별 운영 비교">
        <h2>4월과 5월 운영 비교</h2>
        <MonthlyNumbers />
      </section>
      <div className="businessSplit">
        <TeamPanel />
        <RestPanel r={r} />
      </div>
      <div className="businessSplit">
        <Pending />
        <section className="card panel businessShortcuts">
          <h2>선박 일정과 작업 조건</h2>
          <button className="outline" onClick={() => go('port')}>
            <CloudSun /> 입출항·날씨 조회
          </button>
          <button className="outline" onClick={() => go('plan')}>
            <Ship /> 선박 일정 엑셀 등록
          </button>
        </section>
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
      <Head
        title="작업 강도와 피로"
        caption={
          range(month) + ' · 가상 응답 · 예상 작업 강도별 집계 · 개인별 수면과 반응 기록은 비공개'
        }
      >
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
      <div className="businessSplit">
        <FatiguePanel r={r} />
        <ActualPanel logs={slice} />
      </div>
      {!team && month === 4 && <PairedPanel />}
      {team && (
        <button className="outline businessResetTeam" onClick={() => setTeam('')}>
          전체 근무조 피로 통계 보기
        </button>
      )}
      <div className="businessSplit">
        <Concentration logs={slice} team={team} />
        <RestPanel r={r} />
      </div>
      <section className="card panel">
        <div className="flex wrap">
          <h2>업무 부담과 휴게 이력</h2>
          <button className="link" onClick={() => go('staff', team)}>
            작업 이력 확인
            <ChevronRight />
          </button>
        </div>
        <div className="scroll wideReport" role="region" aria-label="강도별 집계" tabIndex={0}>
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
            <h3>월간 표본과 선박 연동 실습</h3>
            <p>
              관리자가 선박 연동에서 연습한 교대와 개인 수면 기록은 합산하지 않습니다. 예상 강도는 배정
              시점의 분류이고 실제 강도는 작업 후 확인한 값입니다. 강도별 누락률만으로 특정 시간대가
              위험하다고 판단할 수 없습니다.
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
