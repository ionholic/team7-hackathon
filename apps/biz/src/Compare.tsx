import { useMemo, useState } from 'react'
import {
  ArrowRight,
  CalendarCheck2,
  Check,
  ChevronRight,
  Clock3,
  GitCompareArrows,
  Ship,
  UsersRound,
} from 'lucide-react'
import { ownerId } from './exchange.ts'
import { duration, num, person, teams, type Month, type Sailing } from './model.ts'
import {
  appliedMatches,
  applyComparison,
  assignmentKey,
  comparePlans,
  minimumGap,
  readComparison,
  summarizePlan,
} from './planComparison.ts'
import { Dialog, Head, Persona, Rule, useBiz } from './ui.tsx'
import { PersonalLink } from './Handoff.tsx'
import { SendDuty } from './SendDuty.tsx'
import './business.css'

const dateLabel = (date: string) => Number(date.slice(5, 7)) + '월 ' + Number(date.slice(8)) + '일'
const hours = (minutes: number | null) =>
  minutes === null ? '해당 없음' : minutes < 0 ? duration(-minutes) + ' 중복' : duration(minutes)
const clock = (job: Sailing) => job.start + '–' + (job.end < job.start ? '익일 ' : '') + job.end
const jobLabel = (job: Sailing) => dateLabel(job.date) + ' ' + job.vessel + ' · ' + clock(job)
type Metrics = ReturnType<typeof summarizePlan>

function ComparisonMetrics({ before, after }: { before: Metrics; after: Metrics }) {
  const stats = [
    {
      label: '연속 고강도 배정',
      delta: after.repeats - before.repeats,
      unit: '회',
      higherIsBetter: false,
      before: before.repeats + '회',
      after: after.repeats + '회',
      note: '개인별로 연달아 맡은 고강도 검수 횟수의 합',
      icon: GitCompareArrows,
    },
    {
      label: '최단 근무 간격',
      delta: before.gap === null || after.gap === null ? null : after.gap - before.gap,
      unit: '분',
      higherIsBetter: true,
      before: hours(before.gap),
      after: hours(after.gap),
      note: duration(minimumGap) + ' 미만 간격 ' + before.short + ' → ' + after.short + '건',
      icon: Clock3,
    },
    {
      label: '필수 인력 공백',
      delta: after.missingMinutes - before.missingMinutes,
      unit: '명·분',
      higherIsBetter: false,
      before: num(before.missingMinutes) + '명·분',
      after: num(after.missingMinutes) + '명·분',
      note: '공백 구간 ' + before.openMinutes + ' → ' + after.openMinutes + '분',
      icon: UsersRound,
    },
  ]
  return (
    <div className="planStatGrid" aria-label="원안과 개선안 비교">
      {stats.map(({ label, before, after, note, delta, unit, higherIsBetter, icon: Icon }) => (
        <section
          className="card planStat"
          key={label}
          data-change={
            delta === null || delta === 0 ? 'same' : delta > 0 === higherIsBetter ? 'better' : 'worse'
          }
        >
          <div className="flex">
            <div>
              <h2>{label}</h2>
              <span className="metricChange">
                {delta === null
                  ? '비교 불가'
                  : delta === 0
                    ? '변화 없음'
                    : num(Math.abs(delta)) + unit + ' ' + (delta > 0 ? '증가' : '감소')}
              </span>
            </div>
            <span className="actualIcon">
              <Icon size={18} />
            </span>
          </div>
          <div className="planStatPair">
            <div>
              <small>원안</small>
              <strong>{before}</strong>
            </div>
            <ArrowRight size={17} aria-hidden="true" />
            <div>
              <small>개선안</small>
              <strong>{after}</strong>
            </div>
          </div>
          <small>{note}</small>
        </section>
      ))}
    </div>
  )
}

function ShiftStrip({ jobs, id }: { jobs: Sailing[]; id: string }) {
  const own = jobs.filter((job) => job.crew.includes(id))
  return (
    <div className="planShiftStrip">
      {own.map((job) => (
        <span data-high={job.grade >= 4} key={assignmentKey(job)} title={jobLabel(job)}>
          {dateLabel(job.date)} · {job.grade}점
        </span>
      ))}
      {!own.length && <small>배정 없음</small>}
    </div>
  )
}

function PersonComparison({
  before,
  after,
  original,
  improved,
}: {
  before: Metrics
  after: Metrics
  original: Sailing[]
  improved: Sailing[]
}) {
  const [team, chooseTeam] = useState('A')
  const [id, choosePerson] = useState(ownerId)
  const rows = before.workers
    .map((worker, i) => ({
      worker,
      improved: after.workers[i],
    }))
    .filter(({ worker }) => team === worker.team)
  const groupRepeats = rows.reduce((sum, row) => sum + row.worker.repeats, 0)
  const newGroupRepeats = rows.reduce((sum, row) => sum + row.improved.repeats, 0)
  const selected = rows.find((row) => row.worker.id === id) ?? rows[0]
  return (
    <section className="card panel personComparison">
      <div className="flex wrap">
        <h2>검수원별 작업 배정</h2>
        <div className="compareTeams" aria-label="검수 조 선택">
          {teams.map((t) => (
            <button key={t} onClick={() => chooseTeam(t)} aria-pressed={t === team}>
              {t}조
            </button>
          ))}
        </div>
      </div>
      <p className="muted">
        {team}조 연속 고강도 {groupRepeats} → {newGroupRepeats}회 · 검수원을 선택하면 배정일과 강도를 볼
        수 있습니다.
      </p>
      <div className="comparisonTimeline">
        <div className="flex wrap">
          <b>
            {selected.worker.name} · {selected.worker.shifts} → {selected.improved.shifts}건
          </b>
          <span>
            고강도 {selected.worker.high} → {selected.improved.high}건
          </span>
        </div>
        <div>
          <b>원안</b>
          <ShiftStrip jobs={original} id={selected.worker.id} />
        </div>
        <div>
          <b>개선안</b>
          <ShiftStrip jobs={improved} id={selected.worker.id} />
        </div>
      </div>
      <div className="scroll wideReport" tabIndex={0} role="region" aria-label="검수원별 배정 비교">
        <table className="comparisonTable">
          <thead>
            <tr>
              <th scope="col">검수원</th>
              <th scope="col">고강도 배정</th>
              <th scope="col">연속 고강도</th>
              <th scope="col">최단 근무 간격</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ worker, improved: next }) => (
              <tr key={worker.id} data-focused={selected.worker.id === worker.id}>
                <td>
                  <button
                    onClick={() => choosePerson(worker.id)}
                    aria-pressed={selected.worker.id === worker.id}
                  >
                    <Persona {...worker} />
                  </button>
                </td>
                <td>
                  {worker.high} → <b>{next.high}건</b>
                </td>
                <td>
                  {worker.repeats} → <b>{next.repeats}회</b>
                </td>
                <td>
                  {hours(worker.gap)} → <b>{hours(next.gap)}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function ChangedJobs({ original, improved }: { original: Sailing[]; improved: Sailing[] }) {
  const [expand, showMore] = useState(false)
  const changes = improved.flatMap((job, i) => {
    const before = original[i]
    const removed = before.crew.filter((id) => !job.crew.includes(id))
    const added = job.crew.filter((id) => !before.crew.includes(id))
    return removed.length || added.length ? [{ job, removed, added }] : []
  })
  const names = (ids: string[]) => ids.map((id) => person(id)?.name ?? id).join(', ') || '—'
  return (
    <section className="card panel changedJobs">
      <div className="flex wrap">
        <h2>배정이 달라진 항차</h2>
        <span className="tag blue">{changes.length}건</span>
      </div>
      {changes.length === 0 && <p className="muted">현재 조건에서 더 나은 교환을 찾지 못했습니다.</p>}
      {(expand ? changes : changes.slice(0, 5)).map(({ job, removed, added }) => (
        <article key={assignmentKey(job)}>
          <div className="flex wrap">
            <b>
              {dateLabel(job.date)} · {job.team}조
            </b>
            <small>
              {job.grade}점 · 필요 {job.need}명
            </small>
          </div>
          <small>
            {job.vessel} · {job.berth} · {clock(job)}
          </small>
          <dl>
            <dt>원안에서 제외</dt>
            <dd>{names(removed)}</dd>
            <dt>개선안에 포함</dt>
            <dd>{names(added)}</dd>
          </dl>
        </article>
      ))}
      {changes.length > 5 && (
        <button className="link" onClick={() => showMore(!expand)} aria-expanded={expand}>
          {expand ? '간단히 보기' : '변경 항차 모두 보기'} <ChevronRight size={15} />
        </button>
      )}
    </section>
  )
}

export function Compare() {
  const { data, month, next, changeMonth, go, save, notify } = useBiz()
  const [confirm, setConfirm] = useState<ReturnType<typeof comparePlans> | null>(null)
  const saved = data.appliedComparisons?.[next]
  const applied = saved && appliedMatches(data, next, saved) ? saved : null
  const preview = useMemo(() => comparePlans(data, next), [data, next])
  const original = applied?.original ?? preview.original
  const improved = applied?.improved ?? preview.improved
  const before = applied ? summarizePlan(data, next, original) : preview.before
  const after = applied ? summarizePlan(data, next, improved) : preview.after
  const confirmPlan = () => {
    if (!confirm) return
    const updated = applyComparison(data, next, confirm)
    setConfirm(null)
    if (updated === data) {
      notify('편성이 바뀌었습니다. 다시 비교한 뒤 확정하세요.')
      return
    }
    save(updated, next + '월 근무 편성을 확정했습니다.')
  }
  return (
    <>
      <Head
        title="야간 근무 편성안 비교"
        caption="선박과 필요 인원을 고정하고 같은 조에서 작업을 교환합니다."
      >
        <select
          aria-label="비교할 편성 월"
          value={month}
          onChange={(e) => changeMonth(Number(e.target.value) as Month)}
        >
          <option value={4}>2026년 5월</option>
          <option value={5}>2026년 6월</option>
        </select>
        <button className="outline" onClick={() => go('plan')}>
          <Ship /> 근무 편성
        </button>
        {applied ? (
          <button className="primary" onClick={() => go('me')}>
            <Check /> 근로자 배정 보기
          </button>
        ) : (
          <button className="primary" disabled={!preview.canApply} onClick={() => setConfirm(preview)}>
            <CalendarCheck2 /> 개선안 확정
          </button>
        )}
      </Head>
      <section className="planBasis card">
        <div className="row">
          <span className="actualIcon">
            <Ship size={18} />
          </span>
          <b>{next}월 야간 검수</b>
          {applied && <span className="tag green">확정</span>}
        </div>
        <div className="planBasisFigures">
          <span>
            항차 <b>{original.length}건</b>
          </span>
          <span>
            검수원 <b>{after.headcount}명</b>
          </span>
          <span>
            필요 배정 <b>{after.slots}자리</b>
          </span>
        </div>
      </section>
      <ComparisonMetrics before={before} after={after} />
      {!applied && (
        <Rule>
          {preview.seeded > 0 && <>미배정 항차 {preview.seeded}건에 조별 순환 초안을 채웠습니다. </>}
          {preview.locked > 0 && <>조정 검토 중인 배정 {preview.locked}건은 고정했습니다. </>}
          {preview.canApply
            ? '개선안을 확정하면 이달 근무 편성에 반영합니다.'
            : preview.changes.length
              ? '인력 요건, 중복 배정 또는 근무 간격을 확인해 주세요.'
              : '교환할 수 있는 배정을 먼저 확인하세요.'}
        </Rule>
      )}
      <div className="businessSplit comparisonDetails">
        <PersonComparison before={before} after={after} original={original} improved={improved} />
        <ChangedJobs original={original} improved={improved} />
      </div>
      <Rule>
        인접 월의 확정 검수를 포함해, 같은 검수원이 맡은 연속 두 검수가 모두 예상 4점 이상이면 1회로
        셉니다. 최단 간격은 앞 근무 종료부터 다음 근무 시작까지이며 인접 월의 확정 근무와 휴게 지원을
        포함합니다. {duration(minimumGap)}은 시연용 검토 기준입니다. 공백의 명·분은 구간별 부족 인원과
        지속 시간의 곱을 합산한 값입니다. 검수 자격은 소속 조로 가정하고 개인의 작업 자격과 선석 이동
        시간은 실제 편성 전에 확인합니다.
      </Rule>
      {confirm && (
        <Dialog title={next + '월 개선안 확정'} onDismiss={() => setConfirm(null)}>
          <div className="body">
            <p>
              {original.length}개 항차의 배정을 확정합니다. 근로자는 본인의 확정 배정을 확인할 수
              있습니다.
            </p>
          </div>
          <footer className="actions">
            <button className="outline" onClick={() => setConfirm(null)}>
              취소
            </button>
            <button className="primary" onClick={confirmPlan}>
              이 편성안 확정
            </button>
          </footer>
        </Dialog>
      )}
    </>
  )
}

export function AssignedPlan() {
  const { data, save } = useBiz()
  const plans = ([5, 6] as const).flatMap((month) => {
    const update = readComparison(data, month, ownerId)
    return update && (update.added.length || update.removed.length) ? [{ ...update, month }] : []
  })
  if (!plans.length) return null
  return (
    <section className="card panel assignedPlan">
      <div className="row">
        <CalendarCheck2 size={19} />
        <h2>김민수의 확정 배정</h2>
      </div>
      {plans.map(({ month, added, removed, acknowledged }) => (
        <div className="assignmentUpdate" key={month}>
          <div className="flex wrap">
            <h3>{month}월 근무 편성</h3>
            <span className={'tag ' + (acknowledged ? 'green' : 'blue')}>
              {acknowledged ? '확인 완료' : '새 배정'}
            </span>
          </div>
          {added.map((job) => (
            <div className="assignedJob" key={assignmentKey(job)}>
              <b>
                {dateLabel(job.date)} · {clock(job)}
              </b>
              <small>
                {job.vessel} · {job.berth} · 예상 {job.grade}점
              </small>
            </div>
          ))}
          {removed.map((job) => (
            <p key={assignmentKey(job)}>{jobLabel(job)} · 배정 제외</p>
          ))}
          <div className="row wrap assignedActions">
            {!acknowledged && (
              <button
                className="primary"
                onClick={() => {
                  const applied = data.appliedComparisons?.[month]
                  if (applied)
                    save(
                      {
                        ...data,
                        appliedComparisons: {
                          ...data.appliedComparisons,
                          [month]: { ...applied, acknowledged: true },
                        },
                      },
                      '내 배정을 확인했습니다.',
                    )
                }}
              >
                <Check /> 내 배정 확인
              </button>
            )}
            {location.protocol === 'file:' ? (
              <PersonalLink month={month} />
            ) : (
              <SendDuty month={'2026-' + String(month).padStart(2, '0')} person={ownerId} />
            )}
          </div>
        </div>
      ))}
    </section>
  )
}
