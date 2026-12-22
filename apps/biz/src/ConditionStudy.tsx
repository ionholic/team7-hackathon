import { useState } from 'react'
import { study } from './conditionStudy.ts'
import { num, type Month } from './model.ts'
import './conditionStudy.css'

const delta = (n: number) => (n > 0 ? '+' : '') + num(n)

export function ConditionStudy({ month }: { month: Month }) {
  const [selected, select] = useState(0)
  const all = study(month)
  const item = all[selected]
  const x = (i: number) => 48 + i * 110
  const y = (score: number) => 142 - (score - 20) * 1.65
  return (
    <section className="card panel cs" aria-label="서비스 사용 전후 컨디션">
      <div className="flex wrap">
        <h2>앱 사용 전후, 컨디션은 어떻게 달라졌나요?</h2>
        <span className="cs-tag">가상 표본 · 전체 {item.size}명</span>
      </div>
      <p>
        사용 전 2025년 {month}월과 사용 후 2026년 {month}월 비교 · 100점에 가까울수록 양호
      </p>
      <div className="cs-metrics" role="group" aria-label="비교할 점수">
        {all.map((m, i) => (
          <button key={m.name} aria-pressed={i === selected} onClick={() => select(i)}>
            <span>{m.name}</span>
            <b>
              {num(m.before)} → <strong>{num(m.after)}</strong>점
            </b>
            <em>{delta(m.after - m.before)}점</em>
            <span className="cs-gauge" aria-hidden="true">
              <i style={{ width: m.after + '%' }} />
              <i style={{ left: m.before + '%' }} />
            </span>
          </button>
        ))}
      </div>
      <div className="cs-graphs" aria-live="polite">
        <div>
          <div className="flex wrap">
            <h3>{item.name} 평균</h3>
            <div className="cs-legend">
              <span>사용 전</span>
              <span>사용 후</span>
            </div>
          </div>
          <svg
            viewBox="0 0 426 174"
            role="img"
            aria-label={item.series
              .map((s) => s.label + ' ' + s.before + '점에서 ' + s.after + '점')
              .join(', ')}
          >
            {[40, 60, 80, 100].map((t) => (
              <g key={t}>
                <text x="12" y={y(t) + 4}>
                  {t}
                </text>
                <path d={'M32 ' + y(t) + 'h380'} stroke="var(--line)" />
              </g>
            ))}
            {(['before', 'after'] as const).map((key) => (
              <g key={key} className={'cs-' + key}>
                <polyline
                  points={item.series.map((s, i) => x(i) + ',' + y(s[key])).join(' ')}
                  fill="none"
                  strokeWidth="3"
                />
                {item.series.map((s, i) => (
                  <g key={s.label}>
                    <circle cx={x(i)} cy={y(s[key])} r="4" />
                    <text x={x(i)} y={y(s[key]) + (key === 'before' ? 19 : -10)}>
                      {num(s[key])}
                    </text>
                  </g>
                ))}
              </g>
            ))}
            {item.series.map((s, i) => (
              <text key={s.label} x={x(i)} y="165">
                {s.label}
              </text>
            ))}
          </svg>
        </div>
        <div>
          <h3>
            점수대별 인원 <small>사용 전 → 후</small>
          </h3>
          {item.bins.map((b) => (
            <div key={b.label} className="cs-bin">
              <span>{b.label}점</span>
              <div>
                <i style={{ width: (b.before / item.size) * 100 + '%' }} />
                <i style={{ width: (b.after / item.size) * 100 + '%' }} />
              </div>
              <b>
                {b.before} → {b.after}명
              </b>
            </div>
          ))}
          <div className="cs-movement">
            <b>상승 {item.improved}명</b> · 유지 {item.same}명 · 하락 {item.lower}명
          </div>
        </div>
      </div>
      <details>
        <summary>가상 근무자 {item.size}명 전체 점수 보기</summary>
        <p>
          표본 번호는 실제 사번과 무관합니다. 월 점수는 월 4회 평가의 평균이며 개인 건강 기록은 수집하지
          않습니다.
        </p>
        <div className="scroll wideReport" tabIndex={0} role="region" aria-label="가상 근무자별 점수">
          <table>
            <thead>
              <tr>
                <th>표본</th>
                {all.map((m) => (
                  <th key={m.name}>{m.name} (전 → 후)</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {item.rows.map((_, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  {all.map((m) => (
                    <td key={m.name}>
                      {num(m.rows[i].before)} → <b>{num(m.rows[i].after)}</b>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <p>
        2026년 1월 도입을 가정한 독립 시뮬레이션입니다. 실제 근무자의 응답이나 검증된 서비스 효과를
        나타내지 않습니다.
      </p>
    </section>
  )
}
