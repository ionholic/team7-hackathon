import { ArrowRight, CalendarDays, ChartNoAxesColumnIncreasing, Moon, UsersRound } from 'lucide-react'
import {
  conditionPatterns,
  intensiveMinutes,
  leadTime,
  operationalPatterns,
  periods,
} from './patterns.ts'
import { assigned, next, candidateName, owner, type Ops } from './field.ts'
import './patterns.css'

const decimal = (value: number) => value.toFixed(1)
const signed = (value: number) => (value > 0 ? '+' : value < 0 ? '−' : '') + decimal(Math.abs(value))
const minutes = (value: number) => `${Math.floor(value / 60)}시간 ${value % 60}분`

export function Patterns({ s }: { s: Ops }) {
  const offer = s.tomorrow.offer
  const lead = operationalPatterns[0]
  return (
    <div className="ptn">
      <header className="ptn-heading">
        <h1>월간 분석</h1>
        <p className="ptn-periods">
          <CalendarDays size={16} aria-hidden="true" />
          <span>
            2026년 {periods[0].label} · {periods[1].label}
          </span>
          <span className="ptn-period-note">가상 운영 실적</span>
        </p>
      </header>

      <div className="ptn-operational">
        <section className="ptn-card" aria-labelledby="ptn-work-title">
          <div className="ptn-card-title">
            <ChartNoAxesColumnIncreasing aria-hidden="true" size={20} />
            <h2 id="ptn-work-title">A조의 집중 검수 비율이 높아졌습니다</h2>
          </div>
          <p className="ptn-muted ptn-definition">
            야간 근무를 마친 사람 한 명을 1회로 셉니다. 번호·봉인 건별 대조나 표식 재확인에 실작업{' '}
            {intensiveMinutes}분 이상 투입된 근무의 비율입니다. 두 달 모두 1~20일 실적으로, 이번 배정
            결과는 포함하지 않습니다.
          </p>
          <div className="ptn-legend" aria-hidden="true">
            <span>
              <i />
              11월
            </span>
            <span>
              <i />
              12월
            </span>
            <span className="ptn-legend-count">집중 검수 {intensiveMinutes}분 이상 ÷ 완료 근무</span>
          </div>
          <ul className="ptn-chart" aria-label="조별 집중 검수 비율과 인회">
            {operationalPatterns.map(({ group, previous, current, change }) => (
              <li key={group} className={group === lead.group ? 'ptn-highlight' : ''}>
                <div className="ptn-row-heading">
                  <strong>{group}조</strong>
                  <span className="ptn-change" aria-label={`지난달 대비 ${signed(change)} 퍼센트포인트`}>
                    {signed(change)}%p
                  </span>
                </div>
                {[previous, current].map(({ percent, intensive, shifts }, index) => (
                  <div key={periods[index].label} className="ptn-bar-row">
                    <span className="ptn-visually-hidden">{periods[index].label} </span>
                    <div className="ptn-bar-track" aria-hidden="true">
                      <div className="ptn-fill" style={{ width: percent + '%' }} />
                    </div>
                    <span className="ptn-ratio">{decimal(percent)}%</span>
                    <span className="ptn-count">
                      {intensive} / {shifts}회
                    </span>
                  </div>
                ))}
              </li>
            ))}
          </ul>
          <details className="ptn-method">
            <summary>집계 기준</summary>
            <p>
              근무 시작일 기준 1–20일의 야간 완료 건을 집계했습니다. 같은 밤 두 선석을 지원한 경우에도 한
              번만 셉니다.
            </p>
            <p>
              가상 1선석 컨테이너와 2선석 벌크에 조별 6명씩, 순회·지원에 4–5명을 배치하고 담당을 교대로
              맡은 3조 2교대 예시입니다.
            </p>
          </details>
        </section>

        <section className="ptn-card ptn-next" aria-labelledby="ptn-next-title">
          <div className="ptn-card-title">
            <CalendarDays aria-hidden="true" size={20} />
            <h2 id="ptn-next-title">다음 야간 작업 배정</h2>
          </div>
          <p className="ptn-next-date">12월 22일 A조 · 익일 04:00–06:00</p>
          <h3>
            {assigned(s, next)
              ? owner(s, next).name + ' 님이 인수를 수락했습니다'
              : offer
                ? candidateName(offer) + ' 님의 인수 응답 대기'
                : '1선석 재확인을 나눌 수 있을까요?'}
          </h3>
          <p className="ptn-next-copy">
            {assigned(s, next)
              ? '김민수 님의 집중 검수 예정은 5시간에서 3시간으로 바뀌었습니다. ' +
                (s.nextAck ? '본인 확인 완료' : '본인 확인 대기')
              : offer
                ? '수락 전까지 기존 담당은 김민수 님입니다.'
                : '김민수 님이 번호 대조와 재확인을 함께 맡습니다. 두 시간의 재확인을 나눌 수 있는 숙련자를 확인하세요.'}
          </p>
          <div className="ptn-timing">
            <h3>A조 1인·야간 1회 평균</h3>
            <dl>
              <div>
                <dt>실작업</dt>
                <dd>
                  {minutes(leadTime[0].work)} <span aria-label="에서">→</span>{' '}
                  <strong>{minutes(leadTime[1].work)}</strong>
                </dd>
              </div>
              <div>
                <dt>작업 대기</dt>
                <dd>
                  {minutes(leadTime[0].waiting)} <span aria-label="에서">→</span>{' '}
                  <strong>{minutes(leadTime[1].waiting)}</strong>
                </dd>
              </div>
            </dl>
            <p>
              실작업은 인수인계를 제외한 검수·기록, 대기는 화물 준비나 작업 가능 시각을 기다린
              시간입니다.
            </p>
          </div>
          <a className="ptn-roster-link" href="#manager/roster/next">
            근무표에서 배정 보기 <ArrowRight aria-hidden="true" size={17} />
          </a>
        </section>
      </div>

      <section className="ptn-card ptn-condition" aria-labelledby="ptn-condition-title">
        <div className="ptn-card-title">
          <UsersRound aria-hidden="true" size={20} />
          <h2 id="ptn-condition-title">동의 참여자 평균</h2>
        </div>
        <p className="ptn-muted ptn-condition-caption">
          동의한 10명 이상의 평균입니다. 개인 점검 화면에 입력한 값은 이 예시 통계에 들어가지 않습니다.
        </p>
        <div className="ptn-conditions">
          {conditionPatterns.map((condition, index) => (
            <div key={periods[index].label} className="ptn-condition-month">
              <h3>
                {periods[index].label}
                {condition ? <span>{condition.participants}명 참여</span> : null}
              </h3>
              {condition ? (
                <dl>
                  <div>
                    <dt>
                      <Moon aria-hidden="true" size={15} />
                      평균 수면
                    </dt>
                    <dd>{decimal(condition.sleepHours)}시간</dd>
                  </div>
                  <div>
                    <dt>
                      평균 체감 피로 <small>1–5점</small>
                    </dt>
                    <dd>{decimal(condition.fatigue)}점</dd>
                  </div>
                </dl>
              ) : (
                <p>참여자 보호를 위해 숨김</p>
              )}
            </div>
          ))}
        </div>
        <p className="ptn-privacy-note">
          10명 미만이거나 다른 집계로 소수의 응답을 알아낼 수 있는 수치는 숨깁니다.
        </p>
      </section>
    </div>
  )
}
