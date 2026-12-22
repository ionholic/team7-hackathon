import { useState } from 'react'
import { clockAt, pauseLabel } from '../roster.ts'
import {
  shiftEstimate,
  fatigueSeries,
  initialPlan,
  shiftTotals,
  type ShiftKind,
  type ShiftPlan,
} from './shiftPlan.ts'
import { points, difference } from './compare.ts'

export function ShiftCurve({
  kind,
  plan,
  estimate,
  task,
  set,
}: {
  kind: ShiftKind
  plan: ShiftPlan
  estimate: ReturnType<typeof shiftEstimate>
  task: number
  set: (patch: Partial<ShiftPlan>) => void
}) {
  const [selected, select] = useState(12)
  const { scores, factors } = estimate
  const baseline = fatigueSeries(kind, { ...initialPlan(), startFatigue: plan.startFatigue })
  const peak = Math.max(...scores)
  const time = (i: number) => (kind === 'N' && i >= 4 ? '익일 ' : '') + clockAt(kind, i)
  const index = selected - 1
  const row = shiftTotals(plan, task).rows[index]
  const w = factors[index]?.weather
  const adjustments = [
    ['job', '업무'],
    ['climate', '날씨'],
    ['second', '연속 야간'],
    ['fatigue', '수면'],
  ] as const
  const delta = difference(scores[selected], baseline[selected])
  const y = (score: number) => 100 - score
  const line = (values: number[]) => values.map((v, i) => [i * 10, y(v)].join(',')).join(' ')
  return (
    <div className="sp-card sp-curve">
      <div className="sp-heading">
        <strong>12시간 예상 피로 변화</strong>
        <label>
          시작 피로{' '}
          <select
            value={plan.startFatigue}
            onChange={(e) => set({ startFatigue: Number(e.target.value) })}
          >
            {[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((n) => (
              <option key={n} value={n}>
                {n}점
              </option>
            ))}
          </select>
        </label>
      </div>
      <p>근무표로 계산한 가상 지수입니다. 실제 건강 상태나 근무 적합성을 판단할 수 없습니다.</p>
      <div className="sp-stats" aria-live="polite">
        <span>
          시작 <b>{scores[0]}점</b>
        </span>
        <span>
          최고 <b>{points(peak)}점</b> · {time(scores.indexOf(peak))}
        </span>
        <span>
          종료 <b>{points(scores[12])}점</b>
        </span>
      </div>
      <div className="sp-effects">
        {adjustments.map(([key, label]) => {
          const n = factors.reduce((acc, r) => acc + r[key], 0)
          return (
            <span key={key}>
              {label}{' '}
              <b>
                {(key === 'fatigue' && estimate.quality == null) ||
                (key === 'second' && kind === 'D') ||
                (key === 'climate' && !factors[0].weather)
                  ? '미적용'
                  : (n > 0 ? '+' : '') + points(n) + '점'}
              </b>
            </span>
          )
        })}
      </div>
      <div className="sp-key">
        <span>현재 근무표</span>
        <span>기본 근무표</span>
        <span>휴게</span>
      </div>
      <div className="sp-plot">
        <div className="sp-band" style={{ left: (plan.pause * 100) / 12 + '%' }} />
        {[0, 25, 50, 75, 100].map((n) => (
          <div className="sp-guide" key={n} style={{ top: y(n) + '%' }}>
            <span>{n}</span>
          </div>
        ))}
        <svg
          width="100%"
          height="100%"
          viewBox="0 0 120 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <polyline
            fill="none"
            stroke="#75899b"
            strokeDasharray="5 4"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
            points={line(baseline)}
          />
          <polyline
            fill="none"
            stroke="#00796c"
            strokeWidth="3"
            vectorEffect="non-scaling-stroke"
            points={line(scores)}
          />
        </svg>
        {scores.map((v, i) => (
          <button
            key={i}
            className="sp-point"
            aria-pressed={selected === i}
            aria-label={time(i) + ' 피로 ' + points(v) + '점'}
            onClick={() => select(i)}
            style={{ left: (i * 100) / 12 + '%', top: y(v) + '%' }}
          />
        ))}
        {scores.map(
          (_, i) =>
            i % 2 === 0 && (
              <span key={i} className="sp-tick" style={{ left: (i * 100) / 12 + '%' }}>
                {clockAt(kind, i).slice(0, 2)}시
              </span>
            ),
        )}
      </div>
      <div className="sp-readout">
        <label>
          구간{' '}
          <select value={selected} onChange={(e) => select(Number(e.target.value))}>
            {scores.map((_, i) => (
              <option key={i} value={i}>
                {i ? pauseLabel(kind, i - 1) : '근무 시작'}
              </option>
            ))}
          </select>
        </label>
        <span aria-live="polite">
          {time(selected)} <strong>{points(scores[selected])}점</strong> · 기본 대비{' '}
          {delta > 0 ? '+' : ''}
          {points(delta)}점
        </span>
        {row && (
          <span>
            {row.rest ? '휴게 60분' : `실작업 ${row.work}분 · 대기 ${row.wait}분`}
            {row.handover > 0 && ' · 인계 ' + row.handover + '분'}
          </span>
        )}
        {w && (
          <span>
            기온 {points(w.temp)}°C · 풍속 {points(w.wind)} m/s · 강수 {points(w.rain)} mm/h
          </span>
        )}
      </div>
      <details>
        <summary>계산 가정과 그래프 읽는 법</summary>
        <p>
          점을 누르면 해당 시각까지의 누적 지수를 볼 수 있습니다. 점선은 같은 시작 피로에서 추가 보정
          없이 기본 근무표를 적용한 값으로, 현재와 같으면 실선에 가려집니다. 야간은 00시부터 다음
          날입니다.
        </p>
        <p>
          1시간당 실작업 +5점, 호출 대기 +1점, 인수인계 +3점, 휴게 −8점을 분 단위로 나눠 더합니다. 야간
          00~06시에는 휴게를 제외한 시간당 2점을 추가합니다. 동료가 맡는 작업은 제외합니다.
        </p>
        <p>
          각 시간의 결과는 0~100점으로 제한합니다. 시작값과 계수는 비교용 가정이며 새벽 설문 모형과
          척도가 다릅니다. 표시한 보정값은 점수 제한 전 12시간 합계입니다.
        </p>
        <p>
          표식 재확인을 기준으로 실작업 시간당 번호 대조 −1점, 벌크 검수 +1점입니다. 이틀째 야간은 휴게
          외 시간당 0.5점을 더합니다. 개인 수면은 새벽 모형의 수면의 질이 80점보다 낮을 때 차이의 20%를
          휴게 외 11시간에 나눠 더합니다.
        </p>
        <p>
          날씨는 8°C 미만·23°C 초과 온도 차이 × 0.12, 풍속(m/s) × 0.1, ln(1 + 시간당 강수량 mm)을 합해
          시간당 최대 4점으로 제한합니다. 실작업 중 번호 대조는 60%, 다른 검수는 100%, 대기 중에는 16%를
          적용하고 휴게와 인수인계는 제외합니다.
        </p>
      </details>
    </div>
  )
}
