import { useState } from 'react'
import { ArrowRight, Check, CalendarCheck2 } from 'lucide-react'
import { myId, member } from '../roster.ts'
import {
  team,
  hm,
  choices,
  transfer,
  assigned,
  acknowledged,
  candidateName,
  owner,
  workMins,
  civilDay,
  date,
  next,
  changeStats,
  load,
  reliefChoices,
  coverageAt,
  shiftedRest,
  recount,
  relief,
  role,
  type Ops,
} from './field.ts'
import type { Actions } from './mount.tsx'

export function Comparison({ day, id }: { day: string; id: string }) {
  return (
    <div className="fx-pair ops-pair">
      {[team[0], member(id)].map((p) => (
        <div key={p.id}>
          <small>{p.name} · 집중 검수 예정</small>
          <b>
            {hm(workMins(p, day, myId))} → {hm(workMins(p, day, id))}
          </b>
        </div>
      ))}
    </div>
  )
}

export function Assignment({ s, act, open, day }: Actions & { day: string }) {
  const list = choices(s, day),
    free = list.filter((x) => !x.reason),
    t = transfer(s, day)
  const [id, select] = useState(free[0]?.p.id)
  const target = free.find((x) => x.p.id === id) ?? free[0]
  const pending = day === date && s.request === 'pending'
  if (t.offer)
    return (
      <>
        <div className="fx-info">
          <b>{candidateName(t.offer)} 님의 인수 응답 대기</b>
          <p>{civilDay(day)} 04:00–06:00 · 1선석 표식 재확인</p>
        </div>
        <p>수락하기 전까지 김민수 님이 담당합니다. 제안을 취소하면 다른 후보를 검토할 수 있습니다.</p>
        <div className="fx-buttons dock">
          <button className="fx-plain" onClick={() => open('')}>
            닫기
          </button>
          <button className="fx-cta" onClick={() => act({ kind: 'cancel', day, id: t.offer })}>
            인수 제안 취소
          </button>
        </div>
      </>
    )
  if (assigned(s, day)) return <p>배정이 이미 변경됐습니다.</p>
  return (
    <>
      <div className="ops-summary">
        <b>{civilDay(day)} 04:00–06:00 · 1선석</b>
        <p>김민수 님이 맡은 화물 표식 재확인 2시간</p>
      </div>
      <div className="fx-row">
        <h3>인수 후보 {free.length}명</h3>
        <small>해당 시간 가능 · 표식 확인 자격 보유</small>
      </div>
      <div className="fx-options">
        {free.map(({ p, minutes }) => (
          <button key={p.id} aria-pressed={p.id === target?.p.id} onClick={() => select(p.id)}>
            <span>
              <b>{p.name}</b>
            </span>
            <span>
              집중 검수 {hm(minutes)} → <b>{hm(minutes + 120)}</b>
            </span>
          </button>
        ))}
      </div>
      <details className="fx-fold">
        <summary>제외된 지원 인력 {list.length - free.length}명</summary>
        {list
          .filter((x) => x.reason)
          .map((x) => (
            <p key={x.p.id}>
              {x.p.name} · {x.reason}
            </p>
          ))}
      </details>
      {target ? (
        <>
          <Comparison day={day} id={target.p.id} />
          <p className="fx-help">
            수락 후 대체 가능한 숙련자 <b>{free.length - 1}명</b> · 퇴근 08:00 유지
            <br />
            상대가 수락해야 근무표가 변경됩니다.
          </p>
        </>
      ) : (
        <div className="fx-info">
          <b>지금 인수할 사람이 없습니다.</b>
          <p>기존 배정을 유지합니다. 다른 지원 인력을 현장에서 확인하세요.</p>
        </div>
      )}
      <div className="fx-buttons dock">
        {pending && (
          <button className="fx-plain" onClick={() => open('decline')}>
            반려
          </button>
        )}
        {target ? (
          <button className="fx-cta" onClick={() => act({ kind: 'propose', day, id: target.p.id })}>
            {pending ? '조정 승인 · ' : ''}
            {target.p.name}에게 인수 요청 <ArrowRight />
          </button>
        ) : (
          <button className="fx-cta" onClick={() => open('')}>
            닫기
          </button>
        )}
      </div>
    </>
  )
}

export function Recipient({ s, act, id }: Actions & { id: string }) {
  const p = member(id)
  const offers = [date, next].filter((d) => transfer(s, d).offer === id)
  const accepted = [date, next].filter((d) => owner(s, d).id === id)
  const refused = [date, next].filter((d) => transfer(s, d).unavailable.includes(id))
  return (
    <>
      <div className="fx-row">
        <div>
          <small className="fx-kicker">A조 · 교대 지원</small>
          <h1>{p.name} 님의 인수 요청</h1>
        </div>
        <span className="fx-tag">응답 대기 {offers.length}건</span>
      </div>
      {offers.map((day) => (
        <section key={day} className="fx-card ops-inbox">
          <div className="fx-row">
            <span className="fx-tag gold">이서윤 관리자 승인</span>
            <small>{civilDay(day)} · 1선석</small>
          </div>
          <h2>04:00–06:00　화물 표식 재확인</h2>
          <p>김민수 님의 업무를 이어받아 화물 번호를 서류와 다시 대조할 수 있나요?</p>
          <div className="fx-pair">
            <div>
              <small>내 집중 검수 예정</small>
              <b>
                {hm(workMins(p, day, myId))} → {hm(workMins(p, day, id))}
              </b>
            </div>
            <div>
              <small>퇴근 시각</small>
              <b>08:00 유지</b>
            </div>
          </div>
          <p className="fx-help">
            일정과 컨디션을 살펴 직접 결정하세요. 거절 사유나 개인 기록은 보내지 않습니다.
          </p>
          <div className="fx-buttons">
            <button className="fx-plain" onClick={() => act({ kind: 'refuse', id, day })}>
              인수 불가
            </button>
            <button className="fx-cta" onClick={() => act({ kind: 'accept', id, day })}>
              인수 수락 <Check />
            </button>
          </div>
        </section>
      ))}
      {accepted.map((day) => (
        <section className="fx-card" key={day}>
          <h2>
            <CalendarCheck2 /> {civilDay(day)} 인수 수락 완료
          </h2>
          <p>1선석 · 04:00–06:00 표식 재확인이 내 근무표에 반영됐습니다.</p>
          <div className="fx-info">
            <b>내 집중 검수 {hm(workMins(p, day, id))} 예정 · 08:00 퇴근</b>
            <p>작업 시작 전 현장에서 인계 내용을 확인하세요.</p>
          </div>
        </section>
      ))}
      {refused.map((day) => (
        <section key={day} className="fx-card">
          <h2>{civilDay(day)} 인수 불가 회신</h2>
          <p>내 배정은 그대로입니다. 관리자에게 다른 후보를 검토하도록 알렸습니다.</p>
        </section>
      ))}
      {!offers.length && !accepted.length && !refused.length && (
        <section className="fx-card">
          <h2>새로운 인수 요청이 없습니다</h2>
          <p>관리자가 인수를 요청하면 이곳에서 시간과 내 업무량을 확인할 수 있습니다.</p>
        </section>
      )}
    </>
  )
}

export function ChangeResult({ s, act, day = date }: Actions & { day?: string }) {
  const t = transfer(s, day),
    moved = assigned(s, day),
    confirmed = acknowledged(s, day)
  if (!moved && !t.offer) return null
  return (
    <section className="fx-card ops-result" aria-label="배정 처리 결과">
      <div className="fx-row">
        <span className={'fx-tag ' + (moved ? '' : 'gold')}>
          {moved ? '인수 수락 · 근무표 반영' : '관리자 승인 · 인수 대기'}
        </span>
        <small>{civilDay(day)} 04:00–06:00</small>
      </div>
      {moved ? (
        <>
          <h2>재확인은 {owner(s, day).name} 님이 맡습니다</h2>
          <div className="ops-support">
            <b>표식 재확인 → 지원 대기</b>
            <p>호출에 응하는 근무입니다. 휴게는 별도입니다.</p>
          </div>
          <div className="fx-row">
            <p>
              집중 검수 <b>5시간 → 3시간</b> · <b>08:00 퇴근</b>
            </p>
            {confirmed ? (
              <strong className="fx-ok">
                <Check />
                변경 확인 완료
              </strong>
            ) : (
              <button className="fx-cta" onClick={() => act(day === next ? 'next-ack' : 'ack')}>
                변경 확인 <Check />
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <h2>동료의 인수 응답을 기다리고 있어요.</h2>
          <p>수락 전까지 표식 재확인은 내가 맡습니다. 결과가 도착하면 여기에서 확인할 수 있어요.</p>
        </>
      )}
    </section>
  )
}

export function LoadPanel({ s }: { s: Ops }) {
  const moved = assigned(s),
    lead = owner(s),
    { maxBefore: before, maxAfter: after, totalBefore, totalAfter } = changeStats(s)
  return (
    <div className="ops-load">
      <div className="fx-row">
        <h2>집중 검수 배정</h2>
        <span className="fx-tag">A조 {team.length}명 · 이번 야간</span>
      </div>
      <p className="fx-help">번호와 봉인을 건별로 대조하거나 표식을 다시 확인하는 업무입니다.</p>
      {moved ? (
        <Comparison id={lead.id} day={date} />
      ) : (
        <div className="ops-track">
          <div>
            <small>23–02시 번호 대조</small>
            <b>3시간</b>
          </div>
          <span>+</span>
          <div>
            <small>04–06시 재확인</small>
            <b>2시간</b>
          </div>
          <span>=</span>
          <div>
            <small>김민수 예정</small>
            <b>5시간</b>
          </div>
        </div>
      )}
      {moved && (
        <div className="fx-row">
          <small>두 사람의 집중 검수 합계</small>
          <b>
            {hm(totalBefore)} → {hm(totalAfter)}
          </b>
        </div>
      )}
      <div className="fx-row">
        <small>A조 1인 최대 배정</small>
        <b>
          {moved ? hm(before) + ' → ' : ''}
          {hm(after)}
        </b>
      </div>
    </div>
  )
}

export function CoverPanel({ s, act }: Actions) {
  const [id, pick] = useState(''),
    [agreed, agree] = useState(false)
  const gap = relief(s)
  return (
    <>
      <div className="ops-summary">
        <b>
          02시 휴게 {gap.scheduled}명 · 교대 가능 {gap.free}명
        </b>
        <p>
          2선석의 수량 차이로 지원 {gap.pool}명 중 {gap.busy}명이 재계수와 장부 대조에 투입됩니다.
        </p>
      </div>
      <p>
        재계수 {recount.minutes}분과 이동 {recount.walk}분 뒤 {recount.staff[0].name} 님이 교대할 수
        있습니다.
      </p>
      <h3>휴게를 {shiftedRest}로 옮길 수 있는 사람</h3>
      <div className="ops-cover">
        {reliefChoices.map((p) => (
          <button
            type="button"
            key={p.id}
            aria-pressed={p.id === id}
            onClick={() => {
              pick(p.id)
              agree(false)
            }}
          >
            <b>
              {p.name} · {role(p)}
            </b>
            <small>집중 검수 {hm(load(p, s.lead))} 예정</small>
          </button>
        ))}
      </div>
      <small>
        변경 후 03:00–03:30에는 여유 인력이 {coverageAt(420, id || reliefChoices[0].id).reserve}명입니다.
        인계가 어려우면 추가 지원을 요청하세요.
      </small>
      <label className="ops-consent">
        <input
          type="checkbox"
          disabled={!id}
          checked={agreed}
          onChange={(e) => agree(e.target.checked)}
        />
        {id ? member(id).name : '대상자'} 님과 교대자의 가능 여부를 확인했습니다.
      </label>
      <div className="fx-buttons dock">
        <button className="fx-plain" disabled={s.support} onClick={() => act('support')}>
          {s.support ? '추가 지원 요청 중' : '추가 지원 요청'}
        </button>
        <button className="fx-cta" disabled={!id || !agreed} onClick={() => act({ kind: 'cover', id })}>
          교대 계획 반영
        </button>
      </div>
    </>
  )
}
