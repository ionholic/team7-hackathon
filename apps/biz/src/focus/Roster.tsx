import { useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Download } from 'lucide-react'
import {
  dayName,
  duty,
  dutyClock,
  groups,
  member,
  members,
  monthDates,
  myId,
  weekday,
  duties,
  codes,
  rosterMonths,
  totals,
} from '../roster.ts'
import { ChangeResult } from './Handover.tsx'
import {
  date,
  next,
  transfer,
  coverSummary,
  candidateName,
  acknowledged,
  assigned,
  owner,
  pauseTime,
  rosterRows,
  role,
  actual,
  load,
  hm,
} from './field.ts'
import type { Actions } from './mount.tsx'
import Papa from 'papaparse'
function exportSheet(rows: (string | number)[][], name: string) {
  const a = document.createElement('a')
  const url = URL.createObjectURL(
    new Blob(['\uFEFF' + Papa.unparse(rows, { escapeFormulae: true })], {
      type: 'text/csv;charset=utf-8;',
    }),
  )
  a.download = name + '.csv'
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function Roster({
  personal,
  s,
  open,
  act,
  start = date,
}: Actions & { personal: boolean; start?: string }) {
  const [day, pick] = useState(start),
    month = day.slice(0, 7),
    days = monthDates(month)
  const [night, choose] = useState(true)
  const working = personal ? duty(day, 'A') : night ? 'N' : 'D'
  const group = personal ? 'A' : groups.find((g) => duty(day, g) === working)!
  const active = working === 'N' && [date, next].includes(day)
  const p = member(myId),
    shift = members(group),
    moved = assigned(s, day),
    counts = totals(month, 'A')
  const current = rosterMonths.indexOf(month)
  function csv() {
    const rows = personal
      ? [
          ['근무일', '근무', '출퇴근', '휴게 계획', '익일 04~06', '재확인 담당', '상태'],
          ...days.map((d) => [
            d,
            duties[duty(d, 'A')],
            dutyClock(duty(d, 'A')),
            pauseTime(p, d, s),
            [date, next].includes(d) ? (assigned(s, d) ? '지원 대기' : '표식 재확인') : '',
            [date, next].includes(d) ? owner(s, d).name : '',
            [date, next].includes(d)
              ? transfer(s, d).offer
                ? '인수 대기'
                : assigned(s, d)
                  ? acknowledged(s, d)
                    ? '변경 확인 완료'
                    : '변경 확인 대기'
                  : '기본 배정'
              : '',
          ]),
        ]
      : rosterRows(s, month)
    exportSheet(rows, (personal ? '내근무표_' : '조별근무표_') + month)
  }
  return (
    <>
      <div className="fx-row">
        <h1>{personal ? '내 근무표' : '교대 근무표'}</h1>
        <button onClick={csv} className="fx-plain">
          <Download size={16} /> CSV 저장
        </button>
      </div>
      <div className={'fx-columns fx-calview' + (start === next ? ' ops-follow' : '')}>
        <section className="fx-card">
          <div className="fx-row">
            <button
              className="fx-x"
              aria-label="지난달"
              disabled={current === 0}
              onClick={() => pick(rosterMonths[current - 1] + '-01')}
            >
              <ChevronLeft />
            </button>
            <h2>
              {month.slice(0, 4)}년 {Number(month.slice(5))}월
            </h2>
            <button
              className="fx-x"
              aria-label="다음 달"
              disabled={current === 2}
              onClick={() => pick(rosterMonths[current + 1] + '-01')}
            >
              <ChevronRight />
            </button>
          </div>
          <p className="fx-legend">
            <b>주간 08–20시</b>
            <b>야간 20–익일 08시</b>
            {personal ? '휴무' : '빈 조는 휴무'}
          </p>
          <div className="fx-calendar">
            {Array.from('일월화수목금토').map((d) => (
              <small key={d}>{d}</small>
            ))}
            {Array.from({ length: weekday(days[0]) }, (_, i) => (
              <i key={i} />
            ))}
            {days.map((d) => (
              <button
                key={d}
                aria-label={
                  dayName(d) +
                  ' ' +
                  (personal
                    ? duties[duty(d, 'A')]
                    : groups.map((g) => g + '조 ' + duties[duty(d, g)]).join(' '))
                }
                aria-pressed={d === day}
                onClick={() => {
                  pick(d)
                  choose(true)
                }}
              >
                <b>{+d.slice(8)}</b>
                {personal ? (
                  <em className={'cal-' + duty(d, 'A')}>{codes[duty(d, 'A')]}</em>
                ) : (
                  <span>
                    {(['D', 'N'] as const).map((t) => (
                      <em key={t} className={'cal-' + t}>
                        {groups.find((g) => duty(d, g) === t)}
                      </em>
                    ))}
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="fx-row">
            <small>
              {personal
                ? '주간 ' + counts.D + '일 · 야간 ' + counts.N + '일 · 휴무 ' + counts.OFF + '일'
                : 'A조 17명 · B조 17명 · C조 16명'}
            </small>
            <button
              className="fx-link"
              onClick={() => {
                pick(date)
                choose(true)
              }}
            >
              12/21로 이동
            </button>
          </div>
        </section>
        <div className="fx-stack">
          <section className="fx-card">
            <div className="fx-row">
              <h2>{dayName(day)}</h2>
              {!personal && (
                <span className="fx-switch">
                  {['주간', '야간'].map((t, i) => (
                    <button key={i} aria-pressed={night === !!i} onClick={() => choose(!!i)}>
                      {t}
                    </button>
                  ))}
                </span>
              )}
            </div>
            <div className="fx-info">
              <b>
                {group}조 {duties[working]}　{dutyClock(working)}
              </b>
              <p>
                {working === 'OFF'
                  ? '전날 야간 근무가 있으면 오늘 08시에 끝납니다.'
                  : personal
                    ? '1선석 · 휴게 ' + pauseTime(p, day, s)
                    : '검수 12명 · 교대 지원 ' + (shift.length - 12) + '명'}
              </p>
            </div>
            {active && (
              <>
                {personal && (moved || transfer(s, day).offer) ? (
                  <ChangeResult s={s} act={act} open={open} day={day} />
                ) : (
                  <>
                    <h3>익일 04:00–06:00 표식 재확인</h3>
                    <p>
                      {personal
                        ? '내가 맡은 업무입니다.'
                        : '담당 ' +
                          owner(s, day).name +
                          ' · ' +
                          (moved
                            ? '인수 수락 · ' +
                              (acknowledged(s, day) ? '변경 확인 완료' : '변경 확인 대기')
                            : transfer(s, day).offer
                              ? candidateName(transfer(s, day).offer) + ' 인수 대기'
                              : day === date && s.request === 'pending'
                                ? '조정 요청 접수'
                                : '기본 배정')}
                    </p>
                  </>
                )}
                {!personal && !moved && (
                  <button className="fx-cta" onClick={() => open(day === date ? 'assign' : 'plan')}>
                    {transfer(s, day).offer
                      ? '인수 요청 보기'
                      : day === date && s.request === 'pending'
                        ? '요청 검토'
                        : '담당자 변경'}{' '}
                    <ArrowRight />
                  </button>
                )}
                {day === date && (
                  <a className="fx-link" href={personal ? '#worker' : '#manager'}>
                    오늘의 근무 보기 <ArrowRight />
                  </a>
                )}
              </>
            )}
            {day === date && (
              <button
                className="fx-link"
                onClick={() => {
                  pick(next)
                  choose(true)
                }}
              >
                다음 야간 배정 보기 <ChevronRight />
              </button>
            )}
          </section>
          {personal ? (
            <section className="fx-card">
              <h3>교대 안내</h3>
              <p>주간 이틀, 야간 이틀, 휴무 이틀 순서입니다. 야간은 출근 날짜로 표시해요.</p>
            </section>
          ) : (
            <>
              <section className="fx-card">
                {day === date && night && (
                  <>
                    <h3>02시 인계 계획</h3>
                    <p>{coverSummary(s)}</p>
                    {!s.laterId && (
                      <button className="fx-link" onClick={() => open('relief')}>
                        교대 공백 검토 <ArrowRight />
                      </button>
                    )}
                  </>
                )}
                <div className="fx-row">
                  <h3>{group}조 근무자</h3>
                  <small>휴게 계획</small>
                </div>
                <div className="fx-rosterlist">
                  {shift.map((person) => (
                    <div key={person.id}>
                      <b>{person.name}</b>
                      <span>{role(person)}</span>
                      <span>{pauseTime(person, day, s)}</span>
                      {day === date && night && (
                        <small>
                          실작업 {hm(actual[person.position][0])} · 집중 검수 예정{' '}
                          {hm(load(person, s.lead))}
                        </small>
                      )}
                    </div>
                  ))}
                </div>
                <small>
                  표에는 주요 휴게 한 건을 표시합니다. 구체적인 작업이 정해지지 않은 날은 기본
                  편성입니다.
                </small>
              </section>
            </>
          )}
        </div>
      </div>
      {!personal && (
        <section className="fx-card">
          <div className="fx-row">
            <h3>지난 휴게 이행 확인</h3>
            <span className="fx-tag">12/16 야간 · 김민수</span>
          </div>
          {s.history === 'unconfirmed' ? (
            <>
              <p>휴게 종료 기록이 비어 있습니다. 당사자 확인 전까지 미확인으로 남깁니다.</p>
              <button className="fx-link" onClick={() => open('history')}>
                확인 결과 입력 <ArrowRight />
              </button>
            </>
          ) : (
            <p>
              {s.history === 'done'
                ? '당사자에게 휴게 이행을 확인했습니다.'
                : '당사자에게 휴게 미실시를 확인했습니다. 교대 공백과 사유를 검토하세요.'}
            </p>
          )}
        </section>
      )}
    </>
  )
}
