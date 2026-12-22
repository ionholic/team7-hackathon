import { useState } from 'react'
import Papa from 'papaparse'
import { useBiz, saveCSV } from './ui.tsx'
import { useBoard } from './PortBoard.tsx'
import { scheduleDates } from './kitSchedule.ts'
import { stampLabel, kst, workDate } from './portBoard.ts'
import { person } from './model.ts'
import { monthDates } from './roster.ts'
import {
  applyBatch,
  readSheet,
  resultSheet,
  taskFor,
  checkResult,
  checked,
  conditions,
  duration,
  kitBatch,
  planBatch,
  score,
  settle,
  summary,
  valid,
  type Task,
  type Result,
  type Book,
} from './monthOps.ts'
import './monthOps.css'

const range = (t: { start: number; end: number }) =>
  stampLabel(kst(t.start)) +
  ' – ' +
  (kst(t.start).slice(0, 10) === kst(t.end).slice(0, 10) ? kst(t.end).slice(11) : stampLabel(kst(t.end)))
const fields = [
  ['work', '실작업(분)', 1440],
  ['grade', '실제 강도(1–5)', 5],
  ['delay', '입항 지연 대기(분)', 1440],
  ['weatherMinutes', '기상 추가 부담(분)', 1440],
  ['lost', '휴게 손실(분)', 60],
] as const

function ResultForm({ task, book, commit }: { task: Task; book: Book; commit: (b: Book) => void }) {
  const prior = checked(task, book)
  const [form, set] = useState<Record<string, string>>(
    prior ? Object.fromEntries(Object.entries(prior).map(([k, v]) => [k, String(v)])) : {},
  )
  const result = {
    weather: form.weather,
    ...Object.fromEntries(fields.map(([k]) => [k, form[k] ? Number(form[k]) : NaN])),
  } as Result
  const ok = valid(task, result)
  if (task.end > Date.now()) return <p>예정 종료 시각 이후에 실적을 입력할 수 있습니다.</p>
  return (
    <form
      className="opsForm"
      onSubmit={(e) => {
        e.preventDefault()
        if (ok) commit(checkResult(task, result, book))
      }}
    >
      <div className="opsInputs">
        <label>
          관측 날씨
          <select
            value={form.weather ?? ''}
            required
            onChange={(e) =>
              set({
                ...form,
                weather: e.target.value,
                weatherMinutes: e.target.value === conditions[0] ? '0' : '',
              })
            }
          >
            <option value="">선택</option>
            {conditions.map((w) => (
              <option key={w}>{w}</option>
            ))}
          </select>
        </label>
        {fields.map(([k, label, max]) => (
          <label key={k}>
            {label}
            <input
              type="number"
              step="1"
              required
              min={['grade', 'work'].includes(k) ? 1 : 0}
              max={max}
              value={form[k] ?? ''}
              disabled={k === 'weatherMinutes' && form.weather === conditions[0]}
              onChange={(e) => set({ ...form, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <small>
        현장 기록을 확인해 입력하세요. 지연은 실제 대기한 시간만, 기상은 실작업·대기와 겹치지 않는 추가
        대응 시간만 입력합니다. 영향이 없으면 0을 입력하세요.
      </small>
      <div className="flex wrap">
        <strong aria-live="polite">
          예상 {score(task)}점 → 실적 기준 {ok ? score(task, result) + '점' : '입력 대기'}
        </strong>
        <button type="submit" className="primary" disabled={!ok}>
          {prior ? '실적 수정 저장' : '실적 확인 저장'}
        </button>
      </div>
    </form>
  )
}

function Sheet({ tasks, book, commit }: { tasks: Task[]; book: Book; commit: (b: Book) => void }) {
  const [rows, set] = useState<string[][]>()
  const [error, warn] = useState('')
  let preview,
    problem = error
  try {
    if (rows) preview = readSheet(tasks, rows, book)
  } catch (e) {
    problem = (e as Error).message
  }
  const next = preview?.next
  return (
    <details className="opsUpload">
      <summary>실적 CSV 일괄 입력</summary>
      <p>
        앞 5개 열은 유지하고 실적 6개 열을 입력하세요. 빈 실적 행은 건너뜁니다. 날씨는{' '}
        {conditions.join(' / ')} 중 선택하세요.
      </p>
      <div className="row wrap">
        <button
          className="outline"
          onClick={() => saveCSV(tasks[0].date.slice(0, 7) + '-근무결산', resultSheet(tasks, book))}
        >
          결산 양식 내려받기
        </button>
        <input
          aria-label="실적 CSV"
          type="file"
          accept=".csv"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            set(undefined)
            warn('')
            if (!file) return
            if (file.size > 2000000) return warn('2MB 이하 CSV를 사용하세요.')
            try {
              const parsed = Papa.parse<string[]>(await file.text(), {
                skipEmptyLines: 'greedy',
                delimiter: ',',
              })
              if (parsed.errors.length) throw Error()
              set(parsed.data)
            } catch {
              warn('UTF-8 CSV 파일을 확인하세요.')
            }
          }}
        />
      </div>
      {problem && <p role="alert">{problem}</p>}
      {next && (
        <div className="flex wrap">
          <p>
            저장 후 실적 {summary(tasks, next).count}건 · 기존 값 갱신 {preview?.changed}건 · 결산 예상{' '}
            {summary(tasks, next).after}점
          </p>
          <button
            className="primary"
            onClick={() => {
              commit(next)
              set(undefined)
            }}
          >
            CSV 실적 저장
          </button>
        </div>
      )}
    </details>
  )
}

export function MonthOps({ kit, onMode }: { kit: boolean; onMode: (kit: boolean) => void }) {
  const { next, data, save, go } = useBiz()
  const { snapshot, pending, error, now } = useBoard(false)
  const calls = snapshot?.feed.vessels ?? []
  const dates = scheduleDates(calls)
  const months = [
    ...new Set([
      ...dates.map((d) => d.slice(0, 7)),
      ...Object.keys(data.monthlyOps ?? {})
        .filter((k) => k.startsWith('kit/'))
        .map((k) => k.slice(4)),
    ]),
  ].sort()
  const [choice, choose] = useState(() => {
    const requested = new URLSearchParams(location.hash.split('?')[1]).get('kit')
    return requested && /^\d{4}-(0[1-9]|1[0-2])$/.test(requested) ? requested : ''
  })
  const current = workDate(now).slice(0, 7)
  const month = kit
    ? (months.includes(choice) ? choice : undefined) ||
      (months.includes(current) ? current : months[0] || current)
    : '2026-0' + next
  const key = (kit ? 'kit/' : 'plan/') + month
  const book = data.monthlyOps?.[key] ?? {}
  const batch = kit ? kitBatch(data, month, calls) : planBatch(data, next)
  const tasks = kit ? (book.fixed ?? []) : batch.tasks.filter((t) => !batch.added.includes(t))
  const report = summary(tasks, book)
  const [view, show] = useState<'batch' | 'actual' | ''>('')
  const [selected, select] = useState('')
  const task =
    tasks.find((t) => t.key === selected) ??
    tasks.find((t) => !checked(t, book) && t.end <= now) ??
    tasks[0]
  const commit = (value: Book, msg: string) =>
    save({ ...data, monthlyOps: { ...data.monthlyOps, [key]: value } }, msg)
  const reset = () => {
    select('')
    show('')
  }
  const days = monthDates(month)
  const available = new Set(batch.tasks.map((t) => t.date))
  const before = report.before,
    after = report.after
  const ready = report.count > 0 && report.count === report.total && !batch.added.length

  const covered = kit ? dates.filter((d) => d.startsWith(month)).length : available.size
  return (
    <section className="card panel monthOps">
      <div className="flex wrap">
        <h2>월간 일괄 배정과 결산</h2>
        <div className="row wrap">
          <select
            aria-label="월간 편성 자료"
            value={kit ? 'kit' : 'plan'}
            onChange={(e) => {
              onMode(e.target.value === 'kit')
              reset()
            }}
          >
            <option value="plan">{next}월 등록 일정 · 연습 포함</option>
            <option value="kit">광양항 KIT 수집 일정</option>
          </select>
          {kit && (
            <select
              aria-label="KIT 편성 월"
              value={month}
              onChange={(e) => {
                choose(e.target.value)
                history.replaceState(null, '', '#plan?kit=' + e.target.value)
                reset()
              }}
            >
              {(months.length ? months : [month]).map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          )}
        </div>
      </div>
      {kit && (
        <div className="flex wrap">
          <small>
            {snapshot
              ? 'KIT ' +
                stampLabel(snapshot.feed.fetchedAt) +
                ' 수집 · ' +
                covered +
                '/' +
                days.length +
                '일 일정 확인'
              : '공개 선석표 조회 중'}{' '}
            · 수집하지 못한 날짜는 자동 생성하지 않습니다.
          </small>
          <button className="link" onClick={() => go('schedule')}>
            입항·근무 시간표 보기
          </button>
        </div>
      )}
      {kit && error && <p role="alert">{error}</p>}
      <div className="opsStats">
        <span>
          월간 예상 컨디션<b>{summary(batch.tasks, {}).expected ?? '—'}점</b>
        </span>
        <span>
          신규 배정 가능<b>{batch.added.length}건</b>
        </span>
        <span>
          배정 확정 / 보류
          <b>
            {tasks.length} / {batch.held.length}건
          </b>
        </span>
        <span>
          실적 확인
          <b>
            {report.count} / {report.total}건
          </b>
        </span>
      </div>
      <div className="opsDays" aria-label="일별 배정 현황">
        {days.map((d) => {
          const rows = batch.tasks.filter((t) => t.date === d)
          const count = rows.filter((t) => checked(t, book)).length
          const state =
            count && count === rows.length
              ? 'done'
              : rows.some((t) => tasks.includes(t) || tasks.some((x) => x.key === t.key))
                ? 'fixed'
                : rows.length
                  ? 'open'
                  : ''
          return (
            <span
              key={d}
              className={state}
              title={d + ' · 배정 대상 ' + rows.length + '건 · 실적 ' + count + '건'}
            >
              {Number(d.slice(-2))}
            </span>
          )
        })}
      </div>
      <small>
        회색 일정 없음·보류　파랑 배정 가능　청록 확정　남색 실적 확인 · 교대별 항차 1건 기준
      </small>
      <div className="row wrap">
        <button
          className="primary"
          aria-expanded={view === 'batch'}
          onClick={() => show(view === 'batch' ? '' : 'batch')}
        >
          한 달 배정안 미리보기
        </button>
        <button
          className="outline"
          aria-expanded={view === 'actual'}
          onClick={() => show(view === 'actual' ? '' : 'actual')}
        >
          월말 결산 · 실적 입력
        </button>
      </div>
      {view === 'batch' && (
        <>
          <p>
            {kit
              ? '선석표의 접안 시간·물량과 휴게를 기준으로 교대별 검수 담당을 배정합니다.'
              : '예상 강도와 작업 시간을 곱한 월간 부담이 낮은 순서로 같은 조에서 배정합니다. 다른 배정·휴게 지원과 겹치는 인원은 제외합니다.'}{' '}
            기존 확정 건은 유지됩니다.
          </p>
          <div className="opsList">
            {batch.tasks.map((t) => (
              <div key={t.key}>
                <span>
                  <b>
                    {t.vessel} · {t.label}
                  </b>
                  <small>
                    {range(t)} · 강도 {t.grade} · 예상 {score(t)}점
                  </small>
                </span>
                <span>
                  {t.spans.map((p) => (
                    <small key={p.id + p.start}>
                      {person(p.id).name}
                      {kit ? ' ' + range(p) : ' '}
                    </small>
                  ))}
                </span>
                <b>{batch.added.includes(t) ? '신규' : '확정'}</b>
              </div>
            ))}
          </div>
          {batch.held.length > 0 && (
            <details>
              <summary>배정 보류 {batch.held.length}건 확인</summary>
              {batch.held.map((x, i) => (
                <p key={i}>{x}</p>
              ))}
            </details>
          )}
          <button
            className="primary"
            disabled={!batch.added.length || (kit && (pending || !!error))}
            onClick={() => {
              save(applyBatch(data, key, batch), month + ' 신규 ' + batch.added.length + '건 배정 확정')
              show('actual')
              select('')
            }}
          >
            {month} · {batch.added.length}건 일괄 배정 확정
          </button>
        </>
      )}
      {view === 'actual' &&
        (!task ? (
          <p>배정 확정 후 실적을 입력할 수 있습니다.</p>
        ) : (
          <>
            <Sheet
              key={key}
              tasks={tasks}
              book={book}
              commit={(b) => commit(b, '실적을 일괄 저장했습니다.')}
            />
            <label>
              결산할 근무
              <select key={key} value={task.key} onChange={(e) => select(e.target.value)}>
                {tasks.map((t) => (
                  <option key={t.key} value={t.key}>
                    {checked(t, book) ? '✓ ' : ''}
                    {range(t)} · {t.vessel} · {t.label}
                  </option>
                ))}
              </select>
            </label>
            <small>
              {duration(task)}분 예정 · 예상 강도 {task.grade} ·{' '}
              {task.spans.map((p) => person(p.id).name).join(', ')}
            </small>
            <ResultForm
              key={key + task.key + JSON.stringify(checked(task, book))}
              task={task}
              book={book}
              commit={(value) => {
                commit(value, '실적을 저장했습니다.')
                select(tasks.find((t) => !checked(t, value) && t.end <= Date.now())?.key ?? task.key)
              }}
            />
            {report.count > 0 && (
              <details>
                <summary>확인 실적 {report.count}건 · 점수 변동 보기</summary>
                <div className="opsList">
                  {tasks.map((t) => {
                    const r = checked(t, book)
                    return r ? (
                      <div key={t.key}>
                        <span>
                          {t.vessel}
                          <small>{range(t)}</small>
                        </span>
                        <span>
                          {r.weather} · 기상 +{r.weatherMinutes}분 · 지연 {r.delay}분 · 휴게 손실{' '}
                          {r.lost}분
                          <small>
                            실작업 {r.work}분 · 강도 {r.grade}
                          </small>
                        </span>
                        <b>
                          {score(t)} → {score(t, r)}점
                        </b>
                      </div>
                    ) : null
                  })}
                </div>
              </details>
            )}
            <div className="opsCompare">
              <b>
                {report.count}건 동일 표본 · {report.applied ? '결산 반영 완료' : '결산 미리보기'}
              </b>
              {(
                [
                  ['예상', before],
                  ['실적 기준', after],
                ] as const
              ).map(([name, value]) => (
                <div key={name}>
                  <span>{name}</span>
                  <progress max="100" value={value ?? 0} />
                  <strong>{value ?? '—'}점</strong>
                </div>
              ))}
              <small>
                {before !== null && after !== null
                  ? '예상 대비 ' + (after - before > 0 ? '+' : '') + (after - before) + '점 · '
                  : ''}
                미입력 {report.total - report.count}건은 계산에서 제외합니다.{' '}
                {batch.added.length > 0 && '신규 편성을 확정한 다음 결산하세요.'}
              </small>
            </div>
            <button
              className="primary"
              disabled={!ready || report.applied}
              onClick={() => commit(settle(tasks, book), '결산 점수를 대시보드에 반영했습니다.')}
            >
              확정 근무 {report.total}건 월말 결산 반영
            </button>
          </>
        ))}
      {report.applied && (
        <strong>
          {month} 결산 반영 완료 · 예상 {before}점 → 실적 기준 {after}점
        </strong>
      )}
      <details>
        <summary>컨디션 점수 계산 기준</summary>
        <p>
          편성 검토용 100점 지표입니다. 개인 건강 상태를 측정하지 않습니다. 높을수록 계산상 부담이
          낮습니다. 예상은 예정 분 × 강도 ÷ 5, 결산은 실작업 분 × 실제 강도 ÷ 5 + 입항 지연 대기 분 × 0.5
          + 기상 추가 분 + 휴게 손실 분을 사용합니다. 각 건의 점수는 100에서 부담 분을 12로 나눈 값을
          빼고 0점 이상으로 반올림합니다. 월 점수는 건별 단순 평균입니다.
        </p>
        <p>
          확정된 근무만 결산하며 변경 시 재확인이 필요합니다. 이 브라우저에 저장되며 실제 건강·수면
          기록과 분리됩니다.
        </p>
      </details>
    </section>
  )
}

export function ClosedMonths() {
  const { data, go, changeMonth } = useBiz()
  const books = Object.entries(data.monthlyOps ?? {}).filter(([, b]) => b.closed)
  if (!books.length) return null
  return (
    <section className="card panel monthOps">
      <div className="flex wrap">
        <h2>월말 결산 · 업무 기준 컨디션</h2>
      </div>
      {books.map(([key, book]) => {
        const kit = key.startsWith('kit/')
        const tasks = kit
          ? (book.fixed ?? [])
          : data.plans[Number(key.slice(-2))].filter((t) => t.confirmed).map(taskFor)
        const report = summary(tasks, book)
        const results = Object.values(report.rows).map((x) => x.result)
        return (
          <div key={key} className="opsCompare">
            <strong>
              {key.slice(-7)} · {kit ? 'KIT' : '등록 일정'} · {report.total}건
            </strong>
            <button
              className="link"
              onClick={() => {
                if (kit) location.hash = 'plan?kit=' + key.slice(-7)
                else {
                  changeMonth(key.endsWith('05') ? 4 : 5)
                  go('plan')
                }
              }}
            >
              근무 편성에서 확인
            </button>
            {report.applied ? (
              <>
                <div>
                  예상
                  <progress max="100" value={report.before ?? 0} />
                  <b>{report.before}점</b>
                </div>
                <div>
                  실적 기준
                  <progress max="100" value={report.after ?? 0} />
                  <b>{report.after}점</b>
                </div>
                <small>
                  기상 추가 {results.reduce((n, r) => n + r.weatherMinutes, 0)}분 · 지연 대기{' '}
                  {results.reduce((n, r) => n + r.delay, 0)}분 · 휴게 손실{' '}
                  {results.reduce((n, r) => n + r.lost, 0)}분
                </small>
              </>
            ) : (
              <p>편성 또는 실적 변경 · 재결산 필요</p>
            )}
          </div>
        )
      })}
    </section>
  )
}
