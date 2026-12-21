import { useRef, useState, type ReactNode, type FormEvent } from 'react'
import { Activity, ArrowRight, ChevronDown, Clock3, LockKeyhole, MoonStar, Pencil } from 'lucide-react'
import {
  clock,
  diaryDates,
  diaryEditError,
  diaryStats,
  durationLabel,
  planTimes,
  sampleDiary,
  type SleepEntry,
} from './diary.ts'
import './personal.css'

// Private records live only in this page's memory and have no shared persistence.
let diary = [...sampleDiary]
let condition: string | null = null
let signals: string[] = []
let plan = { travel: 90, sleep: 420 }

function SleepEditor({
  index,
  entries,
  onSave,
  onCancel,
}: {
  index: number
  entries: SleepEntry[]
  onSave: (entry: SleepEntry) => void
  onCancel: () => void
}) {
  const original = entries[index]
  const [mode, setMode] = useState(original.mode)
  const [from, setFrom] = useState(original.mode === 'period' ? original.from : '')
  const [until, setUntil] = useState(original.mode === 'period' ? original.until : '')
  const [previousDay, setPreviousDay] = useState(original.mode === 'period' && original.previousDay)
  const [error, setError] = useState('')
  const date = diaryDates[index]

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const entry: SleepEntry = mode === 'period' ? { mode, from, until, previousDay } : { mode }
    const problem = diaryEditError(entries, index, entry)
    setError(problem)
    if (!problem) onSave(entry)
  }

  return (
    <form className="fp-editor" onSubmit={save} onChange={() => setError('')} noValidate>
      <h3>12월 {date}일 수면 수정</h3>
      <label className="fp-field">
        기록 방법
        <select
          value={mode}
          onChange={(event) => setMode(event.currentTarget.value as SleepEntry['mode'])}
        >
          <option value="period">수면 시간 입력</option>
          <option value="none">잠을 못 잤어요 (0시간)</option>
          <option value="blank">미기록</option>
        </select>
      </label>
      {mode === 'period' && (
        <>
          <label className="fp-field">
            잠든 날짜
            <select
              value={previousDay ? 'previous' : 'same'}
              onChange={(event) => setPreviousDay(event.currentTarget.value === 'previous')}
            >
              <option value="same">12월 {date}일 (같은 날)</option>
              <option value="previous">12월 {date - 1}일 (전날)</option>
            </select>
          </label>
          <div className="fp-fields">
            <label className="fp-field">
              잠든 시각
              <input
                type="time"
                value={from}
                onChange={(event) => setFrom(event.currentTarget.value)}
                required
              />
            </label>
            <label className="fp-field">
              깬 시각
              <input
                type="time"
                value={until}
                onChange={(event) => setUntil(event.currentTarget.value)}
                required
              />
            </label>
          </div>
        </>
      )}
      {error && (
        <p className="fp-error" role="alert">
          {error}
        </p>
      )}
      <div className="fp-buttons">
        <button className="fp-primary" type="submit">
          기록 저장
        </button>
        <button className="fp-outline" type="button" onClick={onCancel}>
          취소
        </button>
      </div>
    </form>
  )
}

function DiaryCard({
  entries,
  setEntries,
}: {
  entries: SleepEntry[]
  setEntries: (d: SleepEntry[]) => void
}) {
  const [selected, setSelected] = useState(diaryDates.length - 1)
  const [editing, setEditing] = useState(false)
  const [status, setStatus] = useState('')
  const editorButton = useRef<HTMLButtonElement>(null)
  const stats = diaryStats(entries)
  const chartMax = Math.max(480, ...stats.minutes.map((minutes) => minutes ?? 0))
  const latest = entries.length - 1
  const selectedDate = diaryDates[selected]
  const current = entries[selected]

  function choose(index: number) {
    setStatus('')
    setSelected(index)
  }

  function close() {
    setEditing(false)
    editorButton.current?.focus()
  }

  function save(entry: SleepEntry) {
    diary = entries.map((saved, i) => (i === selected ? entry : saved))
    setEntries(diary)
    setStatus(`12월 ${selectedDate}일 기록을 저장했어요.`)
    close()
  }

  return (
    <section className="fp-card" aria-labelledby="fp-diary-title">
      <div className="fp-card-heading">
        <span className="fp-icon" aria-hidden="true">
          <MoonStar size={20} />
        </span>
        <div>
          <h2 id="fp-diary-title">최근 7일 수면</h2>
          <p>12월 15~21일 · 깬 날짜 기준</p>
        </div>
      </div>
      <dl className="fp-stats">
        <div>
          <dt>최근 수면 · 12/21</dt>
          <dd>{durationLabel(stats.minutes[latest])}</dd>
        </div>
        <div>
          <dt>{stats.count ? `기록한 ${stats.count}일 평균` : '주간 평균'}</dt>
          <dd>{durationLabel(stats.average)}</dd>
        </div>
      </dl>
      <div className="fp-chart" role="group" aria-label="날짜별 수면 기록">
        {stats.minutes.map((minutes, i) => (
          <button
            className="fp-day"
            key={diaryDates[i]}
            type="button"
            title={`${diaryDates[i]}일 · ${durationLabel(minutes)}`}
            aria-label={`12월 ${diaryDates[i]}일, ${durationLabel(minutes)}`}
            aria-pressed={selected === i}
            onClick={() => choose(i)}
          >
            <span className="fp-day-time">
              {minutes === null ? '–' : minutes === 0 ? '0' : clock(minutes).replace(/^0/, '')}
            </span>
            <span className="fp-day-track" aria-hidden="true">
              {minutes !== null && (
                <span
                  className="fp-day-fill"
                  style={{ height: minutes === 0 ? 3 : `${(minutes / chartMax) * 100}%` }}
                />
              )}
            </span>
            <span className="fp-day-date">{diaryDates[i]}일</span>
          </button>
        ))}
      </div>
      <p className="fp-chart-note">시간:분 · 0은 잠을 못 잔 날 · – 표시는 미기록</p>
      {stats.minutes[selected] === 0 && <p>7시간 목표보다 7시간 짧아요.</p>}
      <div className="fp-diary-summary">
        <div>
          <strong>12월 {selectedDate}일</strong>
          <p>
            {current.mode === 'period'
              ? `${current.previousDay ? '전날 ' : ''}${current.from}–${current.until}`
              : durationLabel(stats.minutes[selected])}
          </p>
        </div>
        <button
          className="fp-outline"
          ref={editorButton}
          type="button"
          aria-expanded={editing}
          onClick={() => {
            setStatus('')
            setEditing(!editing)
          }}
        >
          <Pencil size={15} aria-hidden="true" /> 기록 수정
        </button>
      </div>
      {editing && (
        <SleepEditor key={selected} index={selected} entries={entries} onSave={save} onCancel={close} />
      )}
      <p className="fp-status" role="status">
        {status}
      </p>
    </section>
  )
}

const quickOptions = ['가뿐해요', '조금 피곤해요', '많이 피곤해요']
const signalOptions = [
  '눈꺼풀이 무거워요',
  '하품이 자주 나와요',
  '잠깐 고개가 떨어져요',
  '검수에 집중하기 어려워요',
  '방금 확인한 내용이 잘 기억나지 않아요',
  '생각이 자주 끊겨요',
  '평소보다 신경이 예민해요',
]

function ConditionCard({ children }: { children: ReactNode }) {
  const [rating, setRating] = useState(condition)
  const [checked, setChecked] = useState(signals)

  function choose(option: string) {
    condition = rating === option ? null : option
    setRating(condition)
  }

  function toggle(signal: string) {
    signals = checked.includes(signal)
      ? checked.filter((value) => value !== signal)
      : [...checked, signal]
    setChecked(signals)
  }

  return (
    <section className="fp-card" aria-labelledby="fp-condition-title">
      <div className="fp-card-heading">
        <span className="fp-icon fp-icon-lavender" aria-hidden="true">
          <Activity size={20} />
        </span>
        <div>
          <h2 id="fp-condition-title">지금 컨디션</h2>
          <p>12월 22일 01:40 · 자가 점검</p>
        </div>
      </div>
      <div className="fp-rating" role="group" aria-label="지금 느끼는 피로">
        {quickOptions.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={rating === option}
            onClick={() => choose(option)}
          >
            {option}
          </button>
        ))}
      </div>
      {children}
      <details className="fp-details">
        <summary>
          내 몸의 신호 살펴보기 <span>7문항</span>
          <ChevronDown size={17} aria-hidden="true" />
        </summary>
        <div className="fp-checks" role="group" aria-label="지금 느끼는 신호">
          {signalOptions.map((signal) => (
            <label key={signal}>
              <input
                type="checkbox"
                checked={checked.includes(signal)}
                onChange={() => toggle(signal)}
              />
              {signal}
            </label>
          ))}
        </div>
      </details>
      <div className="fp-signals" role="status">
        {rating === '많이 피곤해요' || checked.length > 0 ? (
          <p>
            <b>새벽 4시 업무를 다시 확인해 보세요.</b> 집중이 어렵다면 현장 담당자와 상의하세요.
            응답만으로 배정이 바뀌지는 않아요.
          </p>
        ) : null}
        <strong>{checked.length ? '내가 고른 신호' : '살펴볼 신호'}</strong>
        <p>
          {checked.length ? checked.join(' · ') : '눈이 감기거나 검수에 집중하기 어려운지 살펴보세요.'}
        </p>
      </div>
    </section>
  )
}

function PlanCard() {
  const [travel, setTravel] = useState(String(plan.travel))
  const [sleep, setSleep] = useState(String(plan.sleep))
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [saved, setSaved] = useState(plan)
  const times = planTimes(saved.travel, saved.sleep)!

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const travelMinutes = travel.trim() ? Number(travel) : NaN
    const sleepMinutes = sleep.trim() ? Number(sleep) : NaN
    if (!planTimes(travelMinutes, sleepMinutes)) {
      setError('이동과 수면 시간을 분 단위로 입력해 20:00 출근 전까지 맞춰 주세요.')
      return
    }
    plan = { travel: travelMinutes, sleep: sleepMinutes }
    setSaved(plan)
    setStatus('수면 계획을 반영했어요.')
  }

  return (
    <section className="fp-card" aria-labelledby="fp-plan-title">
      <div className="fp-card-heading">
        <span className="fp-icon" aria-hidden="true">
          <Clock3 size={20} />
        </span>
        <div>
          <h2 id="fp-plan-title">다음 야간 전 수면</h2>
          <p>12월 22일 · 08:00 퇴근 · 20:00 출근</p>
        </div>
      </div>
      <div className="fp-plan">
        <div>
          <strong>
            {clock(times.start)}–{clock(times.end)}
          </strong>
          <span>{durationLabel(saved.sleep)}</span>
        </div>
        <p>
          퇴근 후 이동·준비 {saved.travel}분 · 기상 후 출근까지 {durationLabel(times.beforeShift)}
        </p>
      </div>
      <details className="fp-details">
        <summary>
          계획 조정 <ChevronDown size={17} aria-hidden="true" />
        </summary>
        <form
          className="fp-editor"
          onSubmit={save}
          noValidate
          onChange={() => {
            setError('')
            setStatus('')
          }}
        >
          <div className="fp-fields">
            <label className="fp-field">
              이동·준비 (분)
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={719}
                step={1}
                value={travel}
                onChange={(event) => setTravel(event.currentTarget.value)}
                required
              />
            </label>
            <label className="fp-field">
              목표 수면 (분)
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={720}
                step={1}
                value={sleep}
                onChange={(event) => setSleep(event.currentTarget.value)}
                required
              />
            </label>
          </div>
          {error && (
            <p className="fp-error" role="alert">
              {error}
            </p>
          )}
          <button className="fp-outline" type="submit">
            계획 반영
          </button>
          <p className="fp-status" role="status">
            {status}
          </p>
        </form>
      </details>
      <p className="fp-plan-tip">
        낮에 잘 때는 방을 어둡고 조용하게 해 보세요.{' '}
        <a
          href="https://health.kdca.go.kr/healthinfo/biz/health/ntcnInfo/healthSourc/thtimtCntnts/thtimtCntntsView.do?thtimt_cntnts_sn=72"
          target="_blank"
          rel="noreferrer"
        >
          질병관리청 수면 환경 안내
        </a>
      </p>
    </section>
  )
}

export function Personal({
  onRequest,
  moved,
  pending,
}: {
  onRequest: () => void
  moved: boolean
  pending: boolean
}) {
  const [entries, setEntries] = useState(diary)
  const last = diaryStats(entries).minutes.at(-1) ?? null
  return (
    <div className="fp-root">
      <div className="fp-intro">
        <h1>김민수 님의 수면과 컨디션</h1>
        <p>
          <LockKeyhole size={15} aria-hidden="true" /> 수면과 응답은 본인만 확인해요. 새로고침하면 예시로
          돌아가요.
        </p>
      </div>
      <div className="fp-grid">
        <DiaryCard entries={entries} setEntries={setEntries} />
        <ConditionCard>
          <div className="ops-ask">
            <small className="ops-mobile">최근 수면 · {durationLabel(last)}</small>
            <b>{moved ? '새벽 재확인 담당이 바뀌었어요' : '이번 야간 · 집중 검수 5시간 예정'}</b>
            <p>
              {moved
                ? '04–06시 지원 대기 · 퇴근 08시 유지'
                : '23–02시 번호 대조 3시간과 04–06시 표식 재확인 2시간을 맡았어요. 새벽 재확인을 나눌 수 있어요.'}
            </p>
            {moved || pending ? (
              <a href="#worker">{moved ? '변경된 배정 확인' : '요청 상태 확인'} →</a>
            ) : (
              <button className="fp-primary" type="button" onClick={onRequest}>
                업무 조정 요청하기 <ArrowRight size={17} aria-hidden="true" />
              </button>
            )}
            <small>요청에는 이름·위치·시간·업무만 담겨요.</small>
          </div>
        </ConditionCard>
        <PlanCard />
        <section className="fp-card fp-check-in">
          <h2>자가 점검 안내</h2>
          <p>
            응답은 스스로 상태를 살피기 위한 참고용입니다. 의료 진단이나 근무 적합 판정에 쓰이지 않아요.
            현장 지원이 급하면 담당자에게 바로 알려 주세요.
          </p>
          <a
            href="https://www.cdc.gov/niosh/work-hour-training-for-nurses/longhours/mod2/22.html"
            target="_blank"
            rel="noreferrer"
          >
            CDC·NIOSH 야간 피로 안내
          </a>
        </section>
      </div>
    </div>
  )
}
