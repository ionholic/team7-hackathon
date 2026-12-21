import { useState } from 'react'
import {
  ArrowRight,
  Check,
  CloudRain,
  Coffee,
  FileSpreadsheet,
  Presentation,
  HardHat,
  Radio,
  RotateCcw,
  Send,
  Ship,
  Sun,
  Wind,
  Clock3,
  ChevronRight,
} from 'lucide-react'
import { num, person, time } from './model.ts'
import { Dialog, Rule, useBiz } from './ui.tsx'
import { useLink } from './link.tsx'
import { FactorControls, LoadBreakdown, NightBoard, StorySteps } from './PortBoard.tsx'
import type { Forecast } from './liveWeather.ts'
import {
  cases,
  clock,
  compact,
  coverCrew,
  initialDispatch,
  plannedLoad,
  reviseDispatch,
  sameConditions,
  simulate,
  standByWeight,
  type Scenario,
  type Simulation,
} from './operations.ts'

export function LabEntrance() {
  const { go } = useBiz()
  const { live } = useLink()
  return (
    <section className="dockIntro card flex wrap">
      <div className="row">
        <span className="dockSignal">
          <Radio />
        </span>
        <div>
          <b>선박 입항이 늦어지면 언제 퇴근할까요?</b>
          <small>
            {live.requested && !live.cover
              ? 'A조 김민수 · 새벽 2시 휴게 지원 요청이 도착했습니다.'
              : '4월 2일 야간조의 입항·기상 조건을 바꾸고 근로자 화면에서 확인하세요.'}
          </small>
        </div>
      </div>
      <div className="row">
        <button className="outline" onClick={() => go('stage')}>
          <Presentation /> 발표 화면
        </button>
        <button className="outline" onClick={() => go('me')}>
          <HardHat /> 근로자 화면
        </button>
        <button className="primary" onClick={() => go('port')}>
          선박 시뮬레이션 <ArrowRight />
        </button>
      </div>
    </section>
  )
}
function PortCalls({ r }: { r: Simulation }) {
  return (
    <section className="card panel callPanel">
      <div className="flex wrap">
        <h2>선박별 입출항과 검수</h2>
        <small>광양항 · 한국시간</small>
      </div>
      {r.calls.map((c, i) => (
        <article className="callLine" key={c.id}>
          <div className="flex wrap">
            <h3>
              <Ship /> {c.ship}{' '}
              <small>
                {c.kind} · {c.berthName}
              </small>
            </h3>
            {c.arrival > c.eta ? (
              <span className="tag orange">입항 +{c.arrival - c.eta}분</span>
            ) : (
              <span className="tag green">정시 입항</span>
            )}
          </div>
          <div className="callTicks">
            {[
              ['입항', c.eta, c.arrival],
              ['접안', c.plannedBerth, c.berth],
              ['검수 시작', c.planned, c.start],
              ['검수 종료', c.plannedEnd, c.finish],
              ['출항', c.etd, c.departure],
            ].map(([label, plan, at]) => (
              <div key={label} className={at !== plan ? 'changed' : ''}>
                <small>{label}</small>
                <b>{time(+at)}</b>
                <span>
                  {at !== plan ? '예정 ' + time(+plan) : +at >= 1440 && i === 0 ? '익일' : '예정대로'}
                </span>
              </div>
            ))}
          </div>
          {i === 1 && (
            <p className="flowNote">
              4월 3일 새벽 ·{' '}
              {r.late
                ? '준비 여유 30분을 쓰고 검수 시작이 ' + r.late + '분 늦어집니다.'
                : c.arrival > c.eta
                  ? '준비 여유 안에 도착해 검수는 제시간에 시작합니다.'
                  : '접안 후 준비를 마치고 03시에 검수를 시작합니다.'}
            </p>
          )}
        </article>
      ))}
    </section>
  )
}
export function Ribbon({ r }: { r: Simulation }) {
  return (
    <div className="ribbon">
      <div className="flex">
        <small>19:00 출근</small>
        <small>익일 {time(r.end)} 퇴근</small>
      </div>
      <div className="bars">
        {r.parts.map((p) => (
          <div
            key={p.title}
            style={{ flexGrow: p.end - p.start }}
            className={p.type}
            title={p.title + ' ' + clock(p.start) + ' – ' + clock(p.end)}
          >
            <span>{p.end - p.start >= 110 ? p.title : ''}</span>
          </div>
        ))}
      </div>
      <div className="ribbonLabels">
        {[
          ['work', '컨테이너', r.calls[0].finish - r.calls[0].start],
          ['wait', '대기', r.waiting],
          ['pause', '휴게', r.rest],
          ['bulk', '벌크', 180],
        ].map(([key, label, n]) => (
          <div key={key}>
            <i className={String(key)} />
            <span>{label}</span>
            <b>{compact(+n)}</b>
          </div>
        ))}
      </div>
    </div>
  )
}
export function Formula({ r }: { r: Simulation }) {
  return (
    <Dialog title="시간과 업무 부담 계산 기준">
      <div className="body how">
        <h3>선박 지연은 대기부터 확인합니다</h3>
        <p>
          입항은 항구에 들어온 시각, 접안은 선석에 댄 시각입니다. 두 번째 배는 입항부터 접안까지 45분,
          접안 후 준비에 45분을 가정했습니다. 03시보다 일찍 준비돼도 검수를 앞당기지 않습니다. 검수
          종료부터 출항까지는 1시간을 잡았습니다.
        </p>
        <h3>실작업은 시간 × 확정 강도</h3>
        <p>
          컨테이너 {compact(r.active - 180)} × {r.grade}점 + 벌크 3시간 × 3점 = {num(r.work)}
          점·시간입니다. 첫 검수는 수량·외관 대조 3점에 번호·봉인 대조 1점을 더했습니다. 표식 재확인이
          있으면 1점을 더해 5점입니다. 풍속과 선종은 따로 더하지 않습니다.
        </p>
        <h3>대기 포함 비교는 시연용 가설입니다</h3>
        <p>
          즉시 호출에 응해야 하는 대기를 시간당 {standByWeight}점으로 가정했습니다. 휴게는 더하지
          않습니다. 작업 부담 {num(r.work)} + 대기 {num(r.standBy)} = {num(r.load)}점·시간입니다. 기준은
          정상 근무 {plannedLoad}점·시간입니다.
        </p>
        <Rule>
          각 항목과 합계는 원값에서 각각 소수 한 자리로 반올림합니다. 이 값은 업무 배치를 비교하기 위한
          예시입니다. 개인 피로, 사고 확률, 근무 가능 여부를 판정할 수 없습니다.
        </Rule>
        <a
          href="https://github.com/ionholic/team7-hackathon/blob/main/docs/data.md"
          target="_blank"
          rel="noreferrer"
        >
          설계 근거와 데이터 사전 ↗
        </a>
      </div>
    </Dialog>
  )
}
function Contact({ dirty, share }: { dirty: boolean; share: () => void }) {
  const { live, send } = useLink()
  const { go } = useBiz()
  const [selected, choose] = useState(coverCrew[0].id)
  return (
    <section
      id="dispatch-panel"
      aria-label="배정과 휴게 지원"
      tabIndex={-1}
      className="card panel dispatchPanel"
    >
      <div className="flex wrap">
        <h2>A조 · 김민수</h2>
        <span className={'tag ' + (dirty || !live.seen ? 'orange' : 'green')}>
          {dirty
            ? '전달 전'
            : live.cover && !live.seen
              ? '지원 확정 · 재확인 대기'
              : live.seen
                ? '근로자 확인 완료'
                : '전달 완료 · 확인 전'}
        </span>
      </div>
      <small>4월 2일 야간 · 배정 {live.version}차 · 같은 브라우저</small>
      {dirty ? (
        <button className="primary" onClick={share}>
          <Send /> 변경 배정 전달
        </button>
      ) : (
        <button className="primary" onClick={() => go('me')}>
          <HardHat /> 근로자 화면 보기 <ArrowRight />
        </button>
      )}
      {dirty && <small>전달하면 근로자 화면의 검수·퇴근 시각이 갱신됩니다.</small>}
      {dirty ? null : live.cover ? (
        <div className="callout">
          <Check size={18} /> {person(live.cover).name} · 02:00–03:00 지원 확정
        </div>
      ) : (
        (live.requested || live.conditions.shortage) && (
          <div className="reliefBox">
            <h3>
              <Coffee />
              {live.requested ? '근로자 휴게 지원 요청' : '새벽 2시 교대 공백'}
            </h3>
            <p>02:00–03:00 · 당일 미배정 A조 중 한 명을 선택하세요.</p>
            <div className="row">
              <select aria-label="휴게 지원자" value={selected} onChange={(e) => choose(e.target.value)}>
                {coverCrew.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                className="primary"
                onClick={() =>
                  send(
                    { ...live, cover: selected, seen: false, version: live.version + 1 },
                    '휴게 지원을 배정했습니다.',
                  )
                }
              >
                지원 확정
              </button>
            </div>
          </div>
        )
      )}
      <a href="#me" target="_blank" rel="noreferrer">
        근로자 화면을 새 탭으로 열기 ↗
      </a>
    </section>
  )
}

export function PortLab() {
  const { go, show } = useBiz()
  const { live, send } = useLink()
  const [draft, setDraft] = useState<Scenario | null>(null)
  const [forecast, setForecast] = useState<Forecast | null>(null)
  const s = draft ?? live.conditions
  const dirty = !sameConditions(s, live.conditions)
  const cover = dirty ? undefined : live.cover
  const r = simulate(s, cover)
  const prior = live.cover
    ? person(live.cover).name + '의 지원 배정'
    : live.requested
      ? '휴게 지원 요청'
      : ''
  const status = dirty
    ? '변경안 미리보기'
    : cover
      ? live.seen
        ? '수신 완료 · 현장 인계 확인 필요'
        : '지원 확정 · 재확인 대기'
      : live.requested
        ? '휴게 지원 요청 도착'
        : live.seen
          ? '근로자 확인 완료'
          : '근로자 확인 대기'
  function jumpToDispatch() {
    const panel = document.getElementById('dispatch-panel')
    panel?.focus({ preventScroll: true })
    panel?.scrollIntoView({ block: 'center' })
  }
  function patch(v: Partial<Scenario>) {
    setDraft({ ...s, ...v })
  }
  function share() {
    if (
      prior &&
      !window.confirm(
        '새 배정을 전달하면 기존 ' +
          prior +
          '이 해제됩니다. 전달할까요? 취소하면 이전 배정이 유지됩니다.',
      )
    )
      return
    send(reviseDispatch(live, s), '근로자에게 배정을 전달했습니다.')
    setDraft(null)
  }
  function choose(v: Scenario | null) {
    setForecast(null)
    setDraft(v)
  }
  function clear() {
    choose(null)
    send(initialDispatch(), '강풍·재확인 예시와 1차 배정으로 되돌렸습니다.')
  }
  return (
    <div className="portLab gridFlow">
      <div className="head flex wrap">
        <div>
          <h1>선박·근무 연동</h1>
          <p>
            배가 늦거나 날씨가 나빠지면 오늘 밤 근무가 어떻게 바뀌는지 한 시간축에서 봅니다.
            <br />
            4월 2일 (목) 야간 · A조 · 김민수　/　월간 확정 기록은 그대로입니다.
          </p>
        </div>
        <div className="row">
          <button className="primary" onClick={() => go('stage')}>
            <Presentation /> 발표 화면
          </button>
          <button
            className="outline"
            onClick={clear}
            title="강풍·재확인 예시와 1차 배정으로 되돌립니다."
          >
            <RotateCcw /> 처음부터
          </button>
          <button className="outline" onClick={() => go('data')}>
            <FileSpreadsheet /> 가상 데이터
          </button>
        </div>
      </div>
      <StorySteps value={s} onChange={choose} cover={cover && person(cover).name} />
      <div className="dispatchSummary">
        <div role="status">
          <strong>
            {live.version}차 배정 · {status}
          </strong>
          <span>
            {dirty
              ? prior
                ? '새 배정 전달 시 기존 ' + prior + ' 해제'
                : '아직 근로자에게 전달되지 않았습니다.'
              : cover
                ? person(cover).name + ' · 02:00–03:00 교대 예정'
                : live.requested
                  ? '김민수 · 02:00–03:00 지원자를 선택하세요.'
                  : '김민수 · A조'}
          </span>
        </div>
        {dirty && (
          <button className="link" onClick={() => choose(null)}>
            변경 취소
          </button>
        )}
        <button className="outline" aria-controls="dispatch-panel" onClick={jumpToDispatch}>
          {!dirty && live.requested && !cover ? '휴게 요청 확인' : '배정 영역 보기'} ↓
        </button>
      </div>
      <FactorControls
        s={s}
        r={r}
        patch={patch}
        forecast={forecast}
        setForecast={setForecast}
        cover={cover && person(cover).name}
        toDispatch={jumpToDispatch}
      />
      <NightBoard s={s} r={r} forecast={forecast} cover={cover && person(cover).name} />
      <div className="dockGrid">
        <div className="gridFlow labMain">
          <LoadBreakdown s={s} r={r} explain={() => show({ kind: 'formula', r })} />
          <PortCalls r={r} />
        </div>
        <div className="gridFlow labTools">
          <Contact dirty={dirty} share={share} />
          <button className="link" onClick={() => go('home')}>
            월간 피로·휴게 통계 <ChevronRight />
          </button>
        </div>
      </div>
    </div>
  )
}

export function Presets({ value, onChange }: { value: Scenario; onChange: (s: Scenario) => void }) {
  const icons = [Sun, Wind, Clock3, CloudRain]
  return (
    <div className="presets" role="group" aria-label="시연 조건">
      {Object.entries(cases).map(([name, v], i) => {
        const Icon = icons[i]
        return (
          <button key={name} aria-pressed={sameConditions(value, v)} onClick={() => onChange({ ...v })}>
            <Icon />
            {name}
          </button>
        )
      })}
    </div>
  )
}
