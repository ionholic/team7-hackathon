import { useState } from 'react'
import {
  ArrowRight,
  ArrowLeft,
  Check,
  CircleCheck,
  ClipboardCheck,
  Coffee,
  HardHat,
  RotateCcw,
  Ship,
  UserRoundCog,
} from 'lucide-react'
import {
  aprilAssignment,
  burden,
  decide,
  differsFromLog,
  demoEvidence,
  duration,
  keyOf,
  num,
  person,
  report,
  restartDemo,
  sendCorrection,
  time,
  trainingLog,
  trainingPlan,
  type Entry,
  type Sailing,
} from './model.ts'
import { Persona, Rule, Status, useBiz } from './ui.tsx'
import { ChangeText } from './Personnel.tsx'
import { Port } from './Port.tsx'

const stages = ['일정 등록', '배정 확인', '정정 승인', '휴게 배정']
const staffNote = '강풍으로 화물 표식을 재확인해 자정에 검수를 마쳤습니다.'
function stopLabel(minutes: number) {
  return time(19 * 60 + minutes)
}

function RequestForm({ log, sent }: { log: Entry; sent: () => void }) {
  const { data, save } = useBiz()
  const [first, setFirst] = useState(demoEvidence.first)
  const [actual, setActual] = useState(demoEvidence.actual)
  const [memo, setMemo] = useState(staffNote)
  const same = first === log.first && actual === log.actual
  return (
    <>
      <h2>내 기록 정정 요청</h2>
      <p className="muted">첫 검수의 종료 시각과 작업 강도를 현장 일지에 맞춰 주세요.</p>
      <div className="formGrid">
        <label>
          실작업 시간
          <select value={first} onChange={(e) => setFirst(+e.target.value)}>
            {Array.from({ length: 8 }, (_, i) => 300 - i * 15).map((m) => (
              <option key={m} value={m}>
                {duration(m)} · {stopLabel(m)}
              </option>
            ))}
          </select>
        </label>
        <label>
          실제 강도
          <select value={actual} onChange={(e) => setActual(+e.target.value)}>
            {[1, 2, 3, 4, 5].map((v) => (
              <option key={v} value={v}>
                {v} / 5점
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        정정 사유
        <input value={memo} maxLength={90} onChange={(e) => setMemo(e.target.value)} />
      </label>
      {same && <small role="alert">기록과 다른 시간이나 강도를 선택하세요.</small>}
      <button
        className="primary"
        disabled={same || !memo.trim()}
        onClick={() => {
          save(sendCorrection(data, first, actual, memo), '정정 요청을 관리자에게 보냈습니다.')
          sent()
        }}
      >
        정정 요청 보내기 <ArrowRight />
      </button>
    </>
  )
}

function Shift({ job, log, worker }: { job: Sailing; log: Entry; worker: boolean }) {
  return (
    <>
      <div className="flex wrap">
        <h2>
          <Ship size={21} /> {job.vessel}
        </h2>
        <span className="tag blue">
          {job.voyage}항차 · {job.berth}
        </span>
      </div>
      <p className="muted">4월 4일 (토) · 제품부두 · {job.team}조 야간</p>
      <dl className="shiftData">
        <div>
          <dt>첫 검수</dt>
          <dd>
            {job.cargo} · {job.start} – {job.end}
          </dd>
        </div>
        <div>
          <dt>예상 강도</dt>
          <dd>{job.grade} / 5점</dd>
        </div>
        <div>
          <dt>다음 검수</dt>
          <dd>벌크 · 익일 03:00 – 06:00</dd>
        </div>
        {worker ? (
          <div>
            <dt>내 근무</dt>
            <dd>19:00 – 익일 06:00</dd>
          </div>
        ) : (
          <div>
            <dt>검수원 {job.crew.length}명</dt>
            <dd>{job.crew.map((id) => person(id).name).join(' · ')}</dd>
          </div>
        )}
      </dl>
      {worker && (
        <div className="demoFocus">
          <small>현재 첫 검수 기록 · {stopLabel(log.first)} 종료</small>
          <strong>
            {duration(log.first)} · 강도 {log.actual}점
          </strong>
        </div>
      )}
    </>
  )
}

export function Demo() {
  const { data, logs, go, show, save, changeMonth } = useBiz()
  const { demo } = data
  const ticket = demo?.ticket
  const decision = ticket && data.decisions[ticket.requestId]
  const log = logs.find((e) => e.id === trainingLog)!
  const worker = person(log.staff)
  const job = demo?.job ?? aprilAssignment()
  const mayJob = data.plans[5].find((s) => keyOf(s) === trainingPlan)
  const action = data.actions[5].find((a) => a.key === trainingPlan)
  const finished = Boolean(action && demo?.priorPlan && decision?.status === '승인')
  const [stage, setStage] = useState(() => (finished ? 3 : !demo ? 0 : ticket && !decision ? 2 : 1))
  const [reason, setReason] = useState('')
  const isWorker = stage === 1
  const approved = decision?.status === '승인'
  const { groups } = report(4, logs)
  const allowed = [true, Boolean(demo), Boolean(ticket), approved]
  const completed = [Boolean(demo), Boolean(ticket), approved, finished]
  function jump(n: number) {
    setStage(n)
    window.scrollTo(0, 0)
  }
  function showAdmin(page: 'record' | 'home' | 'inbox' | 'plan') {
    changeMonth(4)
    go(page)
  }
  function restart() {
    save(restartDemo(data), '연결 시연을 처음으로 되돌렸습니다.')
    setReason('')
    jump(0)
  }
  return (
    <main className="demo">
      <header className="demoTop">
        <div className="flex">
          <button onClick={() => showAdmin('home')}>
            <ArrowLeft />{' '}
            <span>
              쉼표 <b>비즈</b>
            </span>
          </button>
          <span className="sample">
            <i /> 예시 데이터
          </span>
          <button onClick={restart}>
            <RotateCcw /> 처음부터
          </button>
        </div>
      </header>
      <div className="demoWrap">
        <div className="flex wrap demoTitle">
          <div>
            <small>광양항 제품부두　/　연결 시연</small>
            <h1 aria-live="polite">
              {['야간 검수 일정 등록', '내 배정 확인', '근태 정정 검토', '5월 휴게 지원 배정'][stage]}
            </h1>
          </div>
          <div className="demoRoles" role="group" aria-label="시연 역할 전환">
            <button
              aria-pressed={!isWorker}
              onClick={() => isWorker && jump(approved ? 3 : ticket ? 2 : 0)}
            >
              <UserRoundCog /> 현장 관리자
            </button>
            <button aria-pressed={isWorker} disabled={!demo} onClick={() => jump(1)}>
              <HardHat /> 근로자
            </button>
          </div>
        </div>
        <div className="demoSteps" role="group" aria-label="시연 순서">
          {stages.map((name, i) => (
            <button
              key={name}
              onClick={() => jump(i)}
              disabled={!allowed[i]}
              aria-current={stage === i ? 'step' : undefined}
            >
              <span className={completed[i] ? 'done' : ''}>
                {completed[i] ? <Check size={15} /> : i + 1}
              </span>
              {name}
            </button>
          ))}
        </div>
        <div className="demoPanels">
          {stage === 0 && (
            <>
              <section className="panel card">
                <Shift job={job} log={log} worker={false} />
              </section>
              <section className="insight card">
                <div className="row">
                  <ClipboardCheck size={17} /> 4월 배정표 · {demo ? '등록 완료' : '등록 전'}
                </div>
                <h2>
                  검수 일정을 등록하고
                  <br />
                  근로자에게 배정을 알립니다.
                </h2>
                <p>4월 4일 김지혁 검수원의 배정을 확인해 보세요. 실제 알림은 보내지 않습니다.</p>
                <button
                  className="cta"
                  onClick={() => {
                    if (!demo) save({ ...data, demo: { job } }, '4월 4일 배정을 등록했습니다.')
                    jump(1)
                  }}
                >
                  {demo ? '내 배정 확인' : '일정 등록 후 배정 확인'} <ArrowRight />
                </button>
                <Port />
              </section>
            </>
          )}
          {stage === 1 && demo && (
            <>
              <section className="panel card">
                <div className="flex">
                  <Persona {...worker} />
                  <Status kind="배정 확정" />
                </div>
                <Shift job={job} log={log} worker />
              </section>
              <section className="panel card">
                {!ticket ? (
                  <RequestForm log={log} sent={() => jump(2)} />
                ) : (
                  <>
                    <div className="flex">
                      <h2>내 정정 요청</h2>
                      <Status kind={decision?.status ?? '검토 중'} />
                    </div>
                    <p>{ticket.memo}</p>
                    <div className="demoFocus">
                      <small>
                        {ticket.field} · {approved ? '승인 내역' : '요청 내용'}
                      </small>
                      <strong>
                        <ChangeText ticket={ticket} />
                      </strong>
                    </div>
                    {decision && <p>관리자 회신　{decision.reason}</p>}
                    {approved ? (
                      <>
                        <p className="ok">
                          <CircleCheck size={17} /> 내 근무 기록에 반영됐습니다.
                        </p>
                        <button className="primary" onClick={() => jump(3)}>
                          관리자로 전환해 5월 휴게 배정 <ArrowRight />
                        </button>
                      </>
                    ) : decision ? (
                      <button className="outline" onClick={restart}>
                        처음부터 다시 시연
                      </button>
                    ) : (
                      <button className="primary" onClick={() => jump(2)}>
                        관리자로 전환해 검토 <ArrowRight />
                      </button>
                    )}
                  </>
                )}
              </section>
            </>
          )}
          {stage === 2 && ticket && (
            <>
              <section className="panel card">
                <div className="flex">
                  <Persona {...worker} />
                  <Status kind={decision?.status ?? '검토 중'} />
                </div>
                <h2>4월 4일 · {job.vessel}</h2>
                <p>{ticket.memo}</p>
                <dl className="shiftData">
                  <div>
                    <dt>실작업 시간</dt>
                    <dd>
                      {duration(ticket.log.first)} → {duration(ticket.proposal.first)}
                    </dd>
                  </div>
                  <div>
                    <dt>첫 작업 강도</dt>
                    <dd>
                      {ticket.log.actual}점 → {ticket.proposal.actual}점
                    </dd>
                  </div>
                  <div>
                    <dt>하루 업무 부담</dt>
                    <dd>
                      {num(burden(ticket.log))} → {num(burden({ ...ticket.log, ...ticket.proposal }))}
                      점·시간
                    </dd>
                  </div>
                </dl>
                <button className="link" onClick={() => showAdmin('inbox')}>
                  전체 정정 요청 보기 <ArrowRight />
                </button>
              </section>
              <section className="panel card">
                <h2>현장 일지 대조</h2>
                <div className="demoFocus">
                  <small>야간 작업 일지 · 1선석</small>
                  <strong>
                    19:00 – {stopLabel(demoEvidence.first)} · 강도 {demoEvidence.actual}점
                  </strong>
                  <p>강풍으로 컨테이너 표식 재확인</p>
                </div>
                {decision ? (
                  <>
                    <p>
                      {decision.status} · {decision.reason}
                    </p>
                    <button className="primary" onClick={() => jump(1)}>
                      근로자 화면에서 결과 확인 <ArrowRight />
                    </button>
                  </>
                ) : (
                  <>
                    <label>
                      처리 사유
                      <input
                        maxLength={90}
                        placeholder={
                          differsFromLog(ticket)
                            ? '일지와 다른 이유를 적어 주세요'
                            : '승인 시 요청 내용을 기록합니다'
                        }
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                      />
                    </label>
                    {differsFromLog(ticket) ? (
                      <p className="warn" role="alert">
                        요청과 현장 일지가 다릅니다. 확인한 근거를 적어야 승인할 수 있습니다.
                      </p>
                    ) : (
                      <small>반려할 때는 사유를 입력하세요.</small>
                    )}
                    <div className="row">
                      <button
                        className="outline warn"
                        disabled={!reason.trim()}
                        onClick={() => {
                          save(decide(data, ticket, '반려', reason), '정정 요청을 반려했습니다.')
                          jump(1)
                        }}
                      >
                        반려
                      </button>
                      <button
                        className="primary"
                        disabled={differsFromLog(ticket) && !reason.trim()}
                        onClick={() => {
                          save(decide(data, ticket, '승인', reason), '기존 근무 한 건에 반영했습니다.')
                          jump(1)
                        }}
                      >
                        <Check /> 승인 후 반영
                      </button>
                    </div>
                  </>
                )}
              </section>
            </>
          )}
          {stage === 3 && approved && (
            <>
              <section className="panel card">
                <h2>4월 야간 휴게 누락률</h2>
                <p className="muted">검수원 50명 · 야간 근무 {logs.length}건</p>
                {groups.map((g) => (
                  <div key={g.level} className="demoRate">
                    <div className="flex">
                      <b>예상 강도 {g.level}</b>
                      <strong>{num(g.rate)}%</strong>
                    </div>
                    <div className="track">
                      <div style={{ width: g.rate + '%' }} />
                    </div>
                    <small>
                      {g.size}건 중 {g.lost}건 누락
                    </small>
                  </div>
                ))}
                <Rule>작업 강도별 휴게 누락률을 참고해 다음 달 교대 인원을 정합니다.</Rule>
              </section>
              <section className="panel card">
                {mayJob ? (
                  <>
                    <div className="flex wrap">
                      <h2>5월 7일 · {mayJob.vessel}</h2>
                      <Status kind={action ? '지원 배정' : '미확정'} />
                    </div>
                    <p>
                      {mayJob.team}조 · {mayJob.berth} · {mayJob.cargo} 검수
                    </p>
                    <div className="demoFocus">
                      <small>
                        5월 8일 새벽 ·{' '}
                        {action ? person(action.cover).name + ' 지원' : '교대 인원 1명 필요'}
                      </small>
                      <strong>
                        <Coffee size={20} /> 02:00 – 03:00
                      </strong>
                    </div>
                    {action && (
                      <p>
                        {action.owner} · 확인 예정 {action.due}
                        <br />
                        {action.note}
                      </p>
                    )}
                    <button
                      className={finished ? 'outline' : 'primary'}
                      onClick={() => show({ kind: 'action', id: trainingPlan })}
                    >
                      {action ? '휴게 지원 수정' : '휴게 지원 편성'} <ArrowRight />
                    </button>
                    {action && (
                      <button className="primary" onClick={() => showAdmin('record')}>
                        개선 기록 확인 <ArrowRight />
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <h2>5월 7일 선박 일정을 확인하세요.</h2>
                    <button className="outline" onClick={() => showAdmin('plan')}>
                      근무 편성 열기
                    </button>
                  </>
                )}
              </section>
            </>
          )}
        </div>
        <div className="flex wrap demoBottom">
          <button className="link" onClick={() => showAdmin('home')}>
            <ArrowLeft /> 월간 대시보드
          </button>
          <button className="link" onClick={() => go('port')}>
            입항·수면 연동 시연 <ArrowRight />
          </button>
          <small>
            이 브라우저에서만 연결됩니다. ‘처음부터’는 시연한 4월 4일 정정과 5월 7일 휴게 배정을
            되돌립니다.
          </small>
        </div>
      </div>
    </main>
  )
}
