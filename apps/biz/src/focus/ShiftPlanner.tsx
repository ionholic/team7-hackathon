import { useState } from 'react'
import { ShiftCurve } from './ShiftCurve.tsx'
import { pauseLabel } from '../roster.ts'
import { minutes, points } from './compare.ts'
import { fatigueSeries, initialPlan, shiftTotals, type ShiftPlan } from './shiftPlan.ts'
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
}: {
  night: ShiftPlan
  setNight: (plan: ShiftPlan) => void
}) {
  const [kind, choose] = useState<'N' | 'D'>('N')
  const [day, setDay] = useState(initialPlan)
  const plan = kind === 'N' ? night : day
  const set = (patch: Partial<ShiftPlan>) => (kind === 'N' ? setNight : setDay)({ ...plan, ...patch })
  const scores = fatigueSeries(kind, plan)
  const total = shiftTotals(plan)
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
      <ShiftCurve key={kind} kind={kind} plan={plan} scores={scores} set={set} />
      <div className="sp-card">
        <strong>시간대별 작업량과 피로</strong>
        <p>
          각 시간에 필요한 작업을 15분 단위로 선택하세요. 휴게와 인수인계를 먼저 확보하고 남은 시간은
          호출 대기로 계산합니다.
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
