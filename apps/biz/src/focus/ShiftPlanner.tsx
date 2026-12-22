import { useState, type ReactNode } from 'react'
import { ShiftCurve } from './ShiftCurve.tsx'
import { pauseLabel } from '../roster.ts'
import { minutes, points, names, type Case } from './compare.ts'
import { tasks, type AssignmentInput } from './estimate.ts'
import type { useForecastDays } from './WeatherCalendar.tsx'
import { shiftEstimate, initialPlan, shiftTotals, type ShiftPlan } from './shiftPlan.ts'
import './shiftPlan.css'

const categories = [
  ['work', '실작업', '#00796c'],
  ['wait', '호출 대기', '#e6a24a'],
  ['rest', '휴게', '#78b7e5'],
  ['handover', '인수인계', '#8272b9'],
] as const

export function ShiftPlanner({
  night,
  setNight,
  now,
  update,
  calendar,
  sleepInputs,
}: {
  now: Case
  update: (patch: Partial<AssignmentInput>) => void
  calendar: ReturnType<typeof useForecastDays>
  sleepInputs: ReactNode
  night: ShiftPlan
  setNight: (plan: ShiftPlan) => void
}) {
  const [kind, choose] = useState<'N' | 'D'>('N')
  const [day, setDay] = useState(initialPlan)
  const plan = kind === 'N' ? night : day
  const set = (patch: Partial<ShiftPlan>) => (kind === 'N' ? setNight : setDay)({ ...plan, ...patch })
  const estimate = shiftEstimate(kind, plan, now)
  const { scores, quality } = estimate
  const { task, weather, forecast, second } = now.duty
  const total = shiftTotals(plan, task)
  const days = calendar.days
  const previous = forecast && !days?.includes(forecast)
  const source = previous ? 'previous' : (forecast?.date ?? String(weather))
  const period = (i: number) => pauseLabel(kind, i)
  return (
    <section className="sp-panel">
      <div className="sc-options" aria-label="근무조" role="group">
        <button aria-pressed={kind === 'D'} onClick={() => choose('D')}>
          주간 08:00–20:00
        </button>
        <button aria-pressed={kind === 'N'} onClick={() => choose('N')}>
          야간 20:00–익일 08:00
        </button>
      </div>
      <div className="sp-card">
        <div className="sp-heading">
          <strong>한 사람의 근무 12시간</strong>
          <button onClick={() => set(initialPlan())}>이 조만 초기화</button>
        </div>
        <div className="sp-totals" aria-live="polite">
          {categories.map(([key, label, color]) => (
            <div key={key}>
              <span>
                <i style={{ background: color }} />
                {label}
              </span>
              <strong>{minutes(total[key])}</strong>
            </div>
          ))}
        </div>
        <div className="sp-controls">
          <label>
            휴게 1시간
            <select value={plan.pause} onChange={(e) => set({ pause: Number(e.target.value) })}>
              {[5, 6, 7, 8].map((i) => (
                <option key={i} value={i}>
                  {period(i)}
                </option>
              ))}
            </select>
          </label>
          <label>
            교대 직전 인수인계
            <select value={plan.handover} onChange={(e) => set({ handover: Number(e.target.value) })}>
              {[0, 15, 30].map((n) => (
                <option key={n} value={n}>
                  {n}분
                </option>
              ))}
            </select>
          </label>
        </div>
        <div role="status" className={total.cover ? 'sp-alert' : 'sp-clear'}>
          {total.cover ? (
            <>
              대체 인력이 맡을 실작업 <b>{minutes(total.cover)}</b> ·{' '}
              {total.rows
                .map((r, i) => (r.cover ? period(i) + ' ' + r.cover + '분' : ''))
                .filter(Boolean)
                .join(' / ')}
            </>
          ) : (
            '휴게·인수인계 중 다른 사람이 맡아야 할 작업이 없습니다.'
          )}
        </div>
      </div>
      <div className="sp-card sp-inputs">
        <strong>피로 예측 조건</strong>
        <p>새벽 피로 예측과 공유합니다. 주간과 야간을 같은 조건으로 비교할 수 있습니다.</p>
        <div className="sp-filters">
          <label>
            맡을 업무
            <select value={task} onChange={(e) => update({ task: Number(e.target.value) })}>
              {tasks.map((t, i) => (
                <option key={i} value={i}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label>
            광양항 날씨
            <select
              value={source}
              onChange={(e) => {
                const value = e.target.value
                const chosen = days?.find((d) => d.date === value)
                update(chosen ? { forecast: chosen } : { weather: Number(value), forecast: undefined })
              }}
            >
              <optgroup label="시간별 기상 자료">
                {previous && (
                  <option value="previous" disabled>
                    {forecast.date} · 이전 {forecast.saved ? '저장본' : '예보'}
                  </option>
                )}
                {days?.map((d) => (
                  <option key={d.date} value={d.date} disabled={!d.shifts?.[kind]}>
                    {d.date} · {d.saved ? '저장본' : '예보'}
                    {!d.shifts?.[kind] ? ' (자료 부족)' : ''}
                  </option>
                ))}
              </optgroup>
              <optgroup label="12시간 고정 예시">
                {names.map((name, i) => (
                  <option key={i} value={i}>
                    {i === 0 ? '12월 저장본' : name} · 고정
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          {kind === 'N' && (
            <label>
              연속 야간
              <select value={second} onChange={(e) => update({ second: Number(e.target.value) })}>
                <option value={0}>첫 야간</option>
                <option value={1}>이틀 연속 야간</option>
              </select>
            </label>
          )}
        </div>
        {task === 3 && (
          <p>지원 대기는 검수 실작업이 0분이며 필요한 검수는 모두 대체 인력에게 배분합니다.</p>
        )}
        <p>
          {forecast
            ? forecast.shifts?.[kind]
              ? (kind === 'N' ? '선택일 전날 20시부터 선택일 08시' : '선택일 08시부터 20시') +
                '까지 시간별 ' +
                (forecast.saved ? '저장본' : '예보') +
                ' 적용 · 한국 시각'
              : '12시간 자료가 부족해 날씨를 제외했습니다. 다른 날짜를 선택하세요.'
            : '고정 예시는 새벽 04~08시 평균을 12시간에 적용합니다. 시간별 날씨는 날짜를 선택하세요.'}{' '}
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
            Open-Meteo
          </a>
        </p>
        {!days ? (
          <p>시간별 예보 조회 중…</p>
        ) : (
          days[0]?.saved && (
            <p>
              실시간 예보 연결 실패 · 2026년 12월 저장 자료입니다.{' '}
              <button onClick={calendar.reload}>다시 조회</button>
            </p>
          )
        )}
        {sleepInputs ? (
          <details className="sp-sleep">
            <summary>
              개인 수면 · {minutes(now.health!.sleep)} · 수면의 질{' '}
              {quality == null ? '계산 불가' : points(quality) + '점'}
            </summary>
            <p>관리자로 전환하면 개인 입력이 지워집니다.</p>
            {sleepInputs}
          </details>
        ) : (
          <p>
            관리자 추정에는 개인 수면을 사용하지 않습니다. 근로자 · 개인 화면에서 수면을 조정할 수
            있습니다.
          </p>
        )}
      </div>
      <ShiftCurve key={kind} kind={kind} plan={plan} estimate={estimate} task={task} set={set} />
      <div className="sp-card">
        <strong>시간대별 작업량과 피로</strong>
        <p>
          각 시간에 필요한 작업을 15분 단위로 선택하세요. 휴게와 인수인계를 먼저 확보하고 작업 후 남은
          시간은 호출 대기로 계산합니다.
        </p>
        <div className="sp-row sp-header">
          <span>시간대</span>
          <span>필요 작업</span>
          <span>실작업 / 대기</span>
          <span>종료 피로</span>
        </div>
        {total.rows.map((row, i) => (
          <div className="sp-row" key={i}>
            <span>{period(i)}</span>
            <select
              aria-label={period(i) + ' 필요 작업'}
              value={plan.demand[i]}
              onChange={(e) =>
                set({ demand: plan.demand.map((v, j) => (j === i ? Number(e.target.value) : v)) })
              }
            >
              {[0, 15, 30, 45, 60].map((n) => (
                <option key={n} value={n}>
                  {n}분
                </option>
              ))}
            </select>
            <div className="sp-split">
              <div className="sp-bar" aria-hidden="true">
                {categories.map(([key, , color]) => (
                  <i key={key} style={{ flex: row[key], background: color }} />
                ))}
              </div>
              <span>
                {row.rest ? '휴게 60분' : row.work + '분 / ' + row.wait + '분'}
                {row.handover > 0 ? ' · 인계 ' + row.handover + '분' : ''}
                {row.cover > 0 && <b> · 대체 {row.cover}분</b>}
              </span>
            </div>
            <strong className="sp-score">{points(scores[i + 1])}점</strong>
          </div>
        ))}
      </div>
      <p>
        주간과 야간은 각각 수정할 수 있는 가상 근무 예시입니다. 야간 04시 이후 실작업량은 새벽 피로 예측
        탭에서도 확인할 수 있습니다. 실제 배정에는 반영되지 않습니다.
      </p>
    </section>
  )
}
