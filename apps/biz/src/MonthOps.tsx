import type { Estimate } from './autoResult.ts'
import { useState } from 'react'
import Papa from 'papaparse'
import { useBiz, saveCSV } from './ui.tsx'
import { useBoard } from './PortBoard.tsx'
import { scheduleDates } from './kitSchedule.ts'
import { stampLabel, kst, workDate } from './portBoard.ts'
import { person } from './model.ts'
import { monthDates } from './roster.ts'
import {
  priorMonth,
  workerScores,
  type WorkerScore,
  withObservations,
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

function ScoreList({ rows, title }: { rows: WorkerScore[]; title: string }) {
  if (!rows.length) return null
  return (
    <details className="workerScores">
      <summary>
        {title} · {rows.length}명
      </summary>
      <small>
        담당 구간별 업무 부담을 계산해 근무자별로 평균했습니다. 시간대가 없는 실적은 담당 시간 비율로
        나눕니다.
      </small>
      <div className="opsList">
        {rows.map((r) => (
          <div key={r.id}>
            <span>
              {person(r.id).name} · {r.count}건<small>담당 {Math.round(r.minutes)}분</small>
            </span>
            <span>
              <progress
                max="100"
                value={r.points}
                aria-label={person(r.id).name + ' 업무 기준 컨디션'}
              />
            </span>
            <b>{r.points}점</b>
          </div>
        ))}
      </div>
    </details>
  )
}
function Evidence({ task, r }: { task: Task; r: Estimate }) {
  const time = (n: number) => stampLabel(kst(n))
  return (
    <section className="opsCompare">
      <strong>
        관측 기반 추정 · {score(task)}점 → {score(task, r)}점
      </strong>
      <span>
        KIT 접안 {r.berth ? time(r.berth) : '미확인'} ·{' '}
        {r.delay === undefined
          ? '사전 일정 또는 접안 기록 부족'
          : `사전 예정 ${time(r.eta!)} · 항차 지연 ${Math.max(0, Math.round((r.berth! - r.eta!) / 60000))}분 · 배정 내 반영 ${r.delay}분`}
      </span>
      <span>
        {r.started && r.finished
          ? '본선 작업 ' +
            range({ start: r.started, end: r.finished }) +
            ' · 배정과 겹친 ' +
            r.work +
            '분'
          : '작업 실적 미수집 · 예정 시간 기준'}{' '}
        · 배정 강도 {task.grade}
      </span>
      <span>
        광양시 관측 {r.observed}/{duration(task)}분 ·{' '}
        {r.observed
          ? (r.flags.join('·') || '관측 항목 중 특이사항 없음') +
            ' · 기상 부담 ' +
            r.weatherMinutes +
            '분'
          : '해당 시간 자료 없음'}{' '}
        · 시간 강수 확인 {r.rainSamples}구간
      </span>
    </section>
  )
}

function ResultForm({ task, book, commit }: { task: Task; book: Book; commit: (b: Book) => void }) {
  const prior = checked(task, book)
  const [form, set] = useState<Record<string, string>>(
    prior && !prior.auto
      ? Object.fromEntries(Object.entries(prior).map(([k, v]) => [k, String(v)]))
      : {},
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
          {prior && !prior.auto ? '실적 수정 저장' : '실적 확인 저장'}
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
  const carry = priorMonth(data, key)
  const stored = data.monthlyOps?.[key] ?? {}
  const book = kit ? withObservations(stored, snapshot?.history, now) : stored
  const batch = kit ? kitBatch(data, month, calls, snapshot?.feed.fetchedAt) : planBatch(data, next)
  const tasks = kit ? (book.fixed ?? []) : batch.tasks.filter((t) => !batch.added.includes(t))
  const report = summary(tasks, book)
  const [view, show] = useState<'batch' | 'actual' | ''>('')
  const [selected, select] = useState('')
  const task =
    tasks.find((t) => t.key === selected) ??
    tasks.find((t) => checked(t, book)?.auto) ??
    tasks.find((t) => !checked(t, book) && t.end <= now) ??
    tasks[0]
  const currentResult = task && checked(task, book)
  const estimates = Object.values(report.rows)
    .map((x) => x.result)
    .filter((r): r is Estimate => !!r.auto)
  const automatic = estimates.length
  const latest = snapshot?.history?.hours.at(-1)?.time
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

  const manualForm = task && (
    <ResultForm
      key={key + task.key + JSON.stringify(checked(task, book))}
      task={task}
      book={book}
      commit={(value) => {
        commit(value, '실적을 저장했습니다.')
        select(tasks.find((t) => !checked(t, value) && t.end <= Date.now())?.key ?? task.key)
      }}
    />
  )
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
      {carry.rows.length ? (
        <section className="opsCompare">
          <ScoreList rows={carry.rows} title={carry.previous + ' 결산 자동 반영'} />
          <small>
            동일한 근무 조건에서는 전월 점수가 낮을수록 신규 배정 부담을 줄입니다. 100점에서 1점 낮아질
            때마다 월초 편성 부담에 6분·강도를 한 번 더합니다. 기록이 없는 인원과 확정 배정은 조정하지
            않습니다.
          </small>
        </section>
      ) : (
        <small>{carry.previous} 확정 결산 없음 · 기본 편성 기준 적용</small>
      )}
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
          {kit ? '월말 결산 · 자동 집계' : '월말 결산 · 실적 입력'}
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
                      {carry.scores.has(p.id) && ' · 전월 ' + carry.scores.get(p.id) + '점 '}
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
            {kit && (
              <section className="opsCompare">
                <strong>
                  자동 집계 {automatic}건 · 직접 등록 {report.count - automatic}건 · 대기{' '}
                  {report.total - report.count}건
                </strong>
                <small>
                  종료된 배정에 KIT 본선 기록과 기상청 광양시 실황을 연결합니다. 확인되지 않은 항목은
                  제외하며 직접 등록한 실적이 우선합니다. 자동 추정치는 CSV 입력란을 비워 둡니다.
                </small>
                {automatic > 0 && (
                  <>
                    <div>
                      <span>기상 관측</span>
                      <progress max={automatic} value={estimates.filter((r) => r.observed).length} />
                      <strong>{estimates.filter((r) => r.observed).length}건</strong>
                    </div>
                    <div>
                      <span>지연 비교</span>
                      <progress
                        max={automatic}
                        value={estimates.filter((r) => r.delay !== undefined).length}
                      />
                      <strong>{estimates.filter((r) => r.delay !== undefined).length}건</strong>
                    </div>
                    <div>
                      <span>본선 작업</span>
                      <progress
                        max={automatic}
                        value={estimates.filter((r) => r.work !== undefined).length}
                      />
                      <strong>{estimates.filter((r) => r.work !== undefined).length}건</strong>
                    </div>
                  </>
                )}
                <small>
                  최근 관측 {latest ? stampLabel(latest) : '없음'} · 누적 출항{' '}
                  {snapshot?.history?.calls.length ?? 0}건 · 일부 시간만 관측된 근무도 포함합니다.
                </small>
              </section>
            )}
            <ScoreList
              rows={workerScores(tasks, book)}
              title={
                report.applied
                  ? '근무자별 컨디션 · 다음 달 신규 편성에 반영'
                  : '근무자별 컨디션 미리보기 · 결산 확정 후 다음 달 반영'
              }
            />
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
                    {checked(t, book)?.auto ? '자동 · ' : checked(t, book) ? '✓ ' : ''}
                    {range(t)} · {t.vessel} · {t.label}
                  </option>
                ))}
              </select>
            </label>
            <small>
              {duration(task)}분 예정 · 예상 강도 {task.grade} ·{' '}
              {task.spans.map((p) => person(p.id).name).join(', ')}
            </small>
            {currentResult?.auto && <Evidence task={task} r={currentResult} />}
            {kit && !currentResult && (
              <p>
                {task.end > now
                  ? '근무 종료 후 자동 집계됩니다.'
                  : '해당 배정과 일치하는 관측 실적을 기다리고 있습니다.'}
              </p>
            )}
            {kit
              ? task.end <= now && (
                  <details key={task.key}>
                    <summary>직접 실적 등록·수정 (선택)</summary>
                    {manualForm}
                  </details>
                )
              : manualForm}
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
                        {r.auto ? (
                          <span>
                            자동 · {r.observed ? '기상 부담 ' + r.weatherMinutes + '분' : '기상 미확인'}{' '}
                            · {r.delay === undefined ? '지연 미확인' : '접안 지연 ' + r.delay + '분'}
                            <small>
                              {r.work === undefined ? '예정 시간 기준' : '본선 작업 ' + r.work + '분'}
                            </small>
                          </span>
                        ) : (
                          <span>
                            {r.weather} · 기상 +{r.weatherMinutes}분 · 지연 {r.delay}분 · 휴게 손실{' '}
                            {r.lost}분
                            <small>
                              실작업 {r.work}분 · 강도 {r.grade}
                            </small>
                          </span>
                        )}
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
                  [automatic ? '추정 포함' : '실적 기준', after],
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
                {report.total > report.count &&
                  '대기 ' +
                    (report.total - report.count) +
                    '건은 계산에서 제외합니다. 모든 확정 근무가 집계되면 결산할 수 있습니다.'}
                {!!automatic && ' 결산 반영 후에는 새 관측으로 확정 점수를 변경하지 않습니다.'}{' '}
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
        {kit && (
          <p>
            자동 집계는 본선 작업 진척률 100%와 출항이 확인되면 배정과 겹친 작업 분을 사용합니다. 그
            외에는 예정 분을 사용합니다. 배정 강도를 적용하고 휴게 손실은 제외합니다. 사전 예정 시각부터
            실제 접안까지 배정과 겹친 분의 절반을 더합니다. 광양시 정시 관측을 한 시간 단위로 적용해 풍속
            10m/s 이상, 시정 1km 미만, 기온 33℃ 이상 또는 −10℃ 이하, 연속 일강수량 차이 1mm 이상 중
            하나라도 해당하면 겹친 분을 한 번 더합니다. 항만 입항이나 개인별 대기·작업 시간을 직접 측정한
            값은 아닙니다.
          </p>
        )}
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
        const rows = Object.values(report.rows).map((x) => x.result)
        const results = rows.filter((r): r is Result => !r.auto)
        const estimates = rows.filter((r): r is Estimate => !!r.auto)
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
                <ScoreList
                  rows={workerScores(tasks, book)}
                  title="근무자별 컨디션 · 다음 달 신규 편성에 반영"
                />
                {!!estimates.length && (
                  <small>
                    자동 추정 {estimates.length}건 · 기상 부담{' '}
                    {estimates.some((r) => r.observed)
                      ? estimates.reduce((n, r) => n + (r.weatherMinutes ?? 0), 0) + '분'
                      : '미확인'}{' '}
                    (관측 {estimates.filter((r) => r.observed).length}건) · 접안 지연{' '}
                    {estimates.some((r) => r.delay !== undefined)
                      ? estimates.reduce((n, r) => n + (r.delay ?? 0), 0) + '분'
                      : '미확인'}{' '}
                    (비교 {estimates.filter((r) => r.delay !== undefined).length}건)
                  </small>
                )}
                {!!results.length && (
                  <small>
                    직접 등록 · 기상 추가 {results.reduce((n, r) => n + r.weatherMinutes, 0)}분 · 지연
                    대기 {results.reduce((n, r) => n + r.delay, 0)}분 · 휴게 손실{' '}
                    {results.reduce((n, r) => n + r.lost, 0)}분
                  </small>
                )}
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
