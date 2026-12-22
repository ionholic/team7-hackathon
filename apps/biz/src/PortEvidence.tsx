import { useState } from 'react'
import { arrivals } from './flow/observed.ts'
import { shiftStudy } from './shiftStudy.ts'
import { offsetDate } from './operations.ts'
const day = (i: number) => offsetDate('2025-04-01', i)
const count = arrivals.flat().length
const actualTime = (n: number) => {
  const minutes = n + 19 * 60
  return (
    (minutes >= 1440 ? '익일 ' : '') +
    String(Math.floor(minutes / 60) % 24).padStart(2, '0') +
    ':' +
    String(minutes % 60).padStart(2, '0')
  )
}
export function PortEvidence() {
  const [index, select] = useState(6)
  const values = arrivals[index]
  return (
    <details className="pwEvidence">
      <summary>제품부두 실제 입항 기록 보기 · 2025년 4~5월</summary>
      <p>
        광양항 제품부두의 일반화물선·벌크선·철강재운반선 입항 신고 시각입니다. 19시부터 다음 날 06시까지{' '}
        {arrivals.length}일 중 {count}건을 추렸습니다. 이 자료에는 출항과 실제 검수 기록이 없습니다.
      </p>
      <div className="pwBetween">
        <select
          aria-label="과거 입항 근무일"
          value={index}
          onChange={(e) => select(Number(e.target.value))}
        >
          {arrivals.map((arr, i) => (
            <option key={i} value={i}>
              {day(i)} · 신규 {arr.length}척
            </option>
          ))}
        </select>
        <strong>
          {values.length
            ? values.map((t) => actualTime(t)).join(' / ')
            : '신규 입항 없음 · 기접안 작업은 별도'}
        </strong>
        <a href={'#flow?night=' + (index + 1)}>이 입항 시각으로 가상 근무 보기 →</a>
      </div>
      <small>
        가상 근무는 같은 월·일의 2026년으로 옮겨 봅니다.{' '}
        <a href="https://www.data.go.kr/data/15168164/fileData.do" target="_blank" rel="noreferrer">
          여수광양항만공사 입항 자료 ↗
        </a>{' '}
        ·{' '}
        <a
          href="https://www.ygpa.or.kr/hmpg/ygpa/info/puda/prst/pr01/contPageDetail.do?conts_no=9987FE04E3D54939ACDF7E8F171FD442"
          target="_blank"
          rel="noreferrer"
        >
          항만별 입출항 실적 통계 ↗
        </a>
      </small>
    </details>
  )
}

export function PairedPanel() {
  const { paired } = shiftStudy
  if (!paired) return null
  return (
    <details className="pwEvidence">
      <summary>같은 가상 참여자 {paired.people}명의 근무를 비교하면 어떻게 달라질까요?</summary>
      <p>
        4월의 두 강도에 모두 응답한 사람만 비교합니다. 강도별로 각 사람의 평균을 먼저 구하고 같은
        비중으로 합칩니다. 여러 번 응답한 사람에게 결과가 치우치는 것을 줄입니다.
      </p>
      <div className="mgTwo">
        {paired.groups.map((g) => (
          <div className="mgNote" key={g.label}>
            <b>
              예상 {g.label} · {g.count}건
            </b>
            <p>
              실제 부담 평균 {g.burden}점·시간　/　피로 변화 평균 +{g.delta}점
            </p>
          </div>
        ))}
      </div>
      <small>
        1~5점 척도의 퇴근 후 점수에서 출근 전 점수를 뺀 평균입니다. 위의 2점 이상 상승 비율과 단위가
        다릅니다. 기존 발표 비율을 맞춘 합성 응답으로, 실제 효과를 검증한 수치는 아닙니다.
      </small>
    </details>
  )
}
