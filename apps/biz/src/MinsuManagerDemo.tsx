import { useState } from 'react'
import { ArrowRight } from 'lucide-react'

const people = [
  { name: '손현우', before: '1시간', after: '3시간' },
  { name: '강민지', before: '1시간 30분', after: '3시간 30분' },
]

export function MinsuManagerDemo({ close }: { close: () => void }) {
  const [step, setStep] = useState(0)
  const [pick, setPick] = useState(0)
  const person = people[pick]
  const names = ['요청 검토', '인수자 선택', '인수 응답', '배정 확인', '변경 결과']
  return <div className="changePage">
    <div className="row wrap"><button className="outline" onClick={close}>← 근무 조정 요청으로</button><button className="outline" onClick={() => { setStep(0); setPick(0) }}>처음부터 다시 시연</button></div>
    <section className="changeHero"><div><small>관리자 가상 시연 · 12월 21일 야간</small><h2>김민수의 근무 조정</h2><p>1선석 · 20:00 ~ 다음 날 08:00</p></div><strong>{step + 1} / 5 · {names[step]}</strong></section>
    <ol className="changeSteps">{names.map((name, i) => <li key={name} className={i <= step ? 'passed' : ''} aria-current={i === step ? 'step' : undefined}>{i + 1}. {name}</li>)}</ol>
    <section className="card panel changeDecision" aria-live="polite">
      {step === 0 && <><h2>김민수 님의 근무 조정 요청</h2><p>04:00~06:00 표식 재확인 업무를 다른 검수원에게 인계해 달라는 요청이 접수됐습니다.</p><p>집중 검수는 총 5시간입니다. 요청 내용을 확인하고 인수자를 선택하세요.</p><details className="rp-photo" open>
        <summary>첨부 증빙 · 야간 검수 인계서 (가상)</summary>
        <div className="changeRoster">
          <div><b>12월 21일 야간 · 1선석</b><span>김민수 · 집중 검수 5시간 배정</span></div>
          <div><b>익일 04:00–06:00</b><span>표식 재확인 2시간 · 인수자 미정</span></div>
        </div>
        <small>관리자 단독 시연용 예시입니다. 실제 발급 문서가 아닙니다.</small>
      </details><p>개인의 수면 및 피로 응답은 관리자에게 공개되지 않습니다.</p><button className="primary" onClick={() => setStep(1)}>인수자 검토 <ArrowRight /></button></>}
      {step === 1 && <><h2>표식 재확인을 맡을 동료 선택</h2><p>두 후보 모두 가상 시연에서 해당 업무가 가능한 검수원입니다. 업무량과 퇴근 시각을 확인하세요.</p><div className="changeList" role="group" aria-label="인수 후보">{people.map((p, i) => <button key={p.name} aria-pressed={pick === i} onClick={() => setPick(i)}><span><b>{p.name}</b><small>표식 확인 가능</small></span><span>집중 검수<b>{p.before} → {p.after}</b></span><span>퇴근<b>08:00 유지</b></span><strong>{pick === i ? '선택됨' : '선택'}</strong></button>)}</div><button className="primary" onClick={() => setStep(2)}>{person.name} 님에게 인수 제안 <ArrowRight /></button></>}
      {step === 2 && <><h2>{person.name} 님의 인수 응답</h2><p>제안한 업무는 04:00~06:00 표식 재확인입니다. 수락 전까지 기존 배정이 유지됩니다.</p><p>아래 버튼으로 동료의 응답을 가상으로 시연합니다.</p><div className="row wrap"><button className="primary" onClick={() => setStep(3)}>동료가 수락한 상황 시연</button><button className="outline" onClick={() => setStep(1)}>거절 · 다른 인수자 선택</button></div></>}
      {step === 3 && <><h2>{person.name} 님이 인수를 수락했습니다</h2><p>김민수 님은 04:00~06:00 지원 대기를 맡고, {person.name} 님이 표식 재확인을 맡습니다.</p><div className="changeRoster"><div><b>김민수</b><span>집중 검수 5시간 → 3시간 · 08:00 퇴근</span></div><div><b>{person.name}</b><span>집중 검수 {person.before} → {person.after} · 08:00 퇴근</span></div></div><button className="primary" onClick={() => setStep(4)}>변경 내용 확인 <ArrowRight /></button></>}
      {step === 4 && <><h2>근무 조정 결과</h2><p>인수 수락 후 김민수 님의 표식 재확인이 {person.name} 님에게 배정된 상황입니다.</p><div className="changeRoster"><div><b>김민수 · 04:00~06:00</b><span>표식 재확인 → 지원 대기</span></div><div><b>{person.name} · 04:00~06:00</b><span>표식 재확인 인수</span></div></div><p>지원 대기도 근무입니다. 퇴근 시각은 두 사람 모두 08:00로 유지됩니다.</p><button className="primary" onClick={() => { setStep(0); setPick(0) }}>다시 시연하기</button></>}
    </section><small>가상 시연입니다. 실제 근무표를 변경하거나 동료에게 요청을 전송하지 않습니다.</small>
  </div>
}
