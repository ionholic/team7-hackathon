import { FlowEntry } from './flow/Flow.tsx'
import { CallDuty, RelayPanel } from './Relay.tsx'
import { cause, fromSky, recovery, trials } from './weatherLab.ts'
import { useState } from 'react'
import {
  ArrowRight,
  Coffee,
  FileSpreadsheet,
  Presentation,
  HelpCircle,
  HardHat,
  Radio,
  RotateCcw,
  Send,
  Ship,
  Sun,
  Clock3,
  CloudSun,
  Hourglass,
  ChevronRight,
} from 'lucide-react'
import { num, person, time } from './model.ts'
import { Dialog, Rule, useBiz } from './ui.tsx'
import { useLink } from './link.tsx'
import {
  cases,
  clock,
  compact,
  deltaText,
  initialDispatch,
  plannedLoad,
  plannedWork,
  reviseDispatch,
  sameConditions,
  simulate,
  standByWeight,
  type Scenario,
  type Simulation,
  type Weather,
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
          <b>날씨에 따라 작업 강도와 회복 시간은 어떻게 달라질까요?</b>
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
        <button className="primary" onClick={() => go(live.requested ? 'lab' : 'guide')}>
          {live.requested ? '교대 실습' : '관리자 매뉴얼'} <ArrowRight />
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
          ['work', '컨테이너', r.active - 180],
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
function Controls({ s, patch }: { s: Scenario; patch: (v: Partial<Scenario>) => void }) {
  const r = simulate(s)
  return (
    <section className="panel card controlPanel">
      <div className="flex">
        <h2>현장 조건</h2>
        <span className="tag blue">연습용 사본</span>
      </div>
      <label className="delayRange">
        벌크선 입항 지연 <strong>{s.slip}분</strong>
        <input
          type="range"
          min="0"
          max="180"
          step="15"
          value={s.slip}
          onChange={(e) => patch({ slip: +e.target.value })}
        />
      </label>
      <div className="flex">
        <small>정시</small>
        <small>+90분</small>
        <small>+180분</small>
      </div>
      <div className="formGrid">
        <label>
          기상 사례
          <select value={s.sky} onChange={(e) => patch(fromSky(e.target.value as Weather))}>
            <option value="clear">맑음</option>
            <option value="wind">강풍</option>
            <option value="rain">비</option>
            <option value="fog">안개</option>
            <option value="heat">고온</option>
          </select>
        </label>
        <label>
          첫 검수 시간
          <select value={s.first} onChange={(e) => patch({ first: +e.target.value })}>
            {Array.from({ length: 9 }, (_, i) => 240 + i * 15).map((m) => (
              <option key={m} value={m}>
                {compact(m)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="meteo row">
        <CloudSun size={18} />
        <span>
          기온 {r.sky.temp}°C · 시정 {r.sky.visibility} km
          <br />
          풍속 {r.sky.speed} m/s · 강수 {r.sky.rain} mm/h
        </span>
      </div>
      <label className="checkLine">
        <input
          type="checkbox"
          checked={s.recheck}
          onChange={(e) => patch({ recheck: e.target.checked })}
        />
        <span>
          화물 표식 재확인 <b>강도 {r.grade}점</b>
        </span>
      </label>
      <label className="checkLine">
        <input
          type="checkbox"
          checked={!!s.split}
          onChange={(e) => patch({ split: e.target.checked })}
        />
        <span>검수 중 30분 추가 휴식</span>
      </label>
      <label className="checkLine">
        <input
          type="checkbox"
          checked={s.shortage}
          onChange={(e) => patch({ shortage: e.target.checked })}
        />
        <span>새벽 2시 교대 인원 부족</span>
      </label>
      <small>
        기상 사례를 바꾸면 예시 작업 조건을 함께 불러옵니다. 시간과 재확인, 휴식은 각각 조절할 수
        있습니다. 날씨 자체에는 점수를 매기지 않습니다.
      </small>
    </section>
  )
}
function Contact({ dirty, share }: { dirty: boolean; share: () => void }) {
  const { live } = useLink()
  const { go } = useBiz()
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
      {!dirty && <RelayPanel />}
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
  const s = draft ?? live.conditions
  const dirty = !sameConditions(s, live.conditions)
  const cover = dirty ? undefined : live.cover
  const r = simulate(s, cover)
  const prior = live.cover
    ? person(live.cover).name + (live.field ? '의 지원 배정과 현장 기록' : '의 지원 배정')
    : live.requested
      ? '휴게 지원 요청'
      : ''
  const status = dirty
    ? '변경안 미리보기'
    : cover
      ? live.seen
        ? live.field
          ? '수신 완료 · 현장 기록 있음'
          : '수신 완료 · 현장 인계 확인 필요'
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
  function clear() {
    if (live.field && !window.confirm('지원 배정과 이 연습의 현장 기록을 초기화할까요?')) return
    setDraft(null)
    send(initialDispatch(), '맑은 날의 정상 입항과 1차 배정으로 되돌렸습니다.')
  }
  return (
    <div className="portLab gridFlow">
      <div className="head flex wrap">
        <div>
          <h1>야간 교대 실습</h1>
          <p>4월 2일 야간 · A조 김민수의 가상 배정입니다. ‘휴게 공백’을 선택해 교대를 연습하세요.</p>
        </div>
        <div className="row">
          <button className="primary" onClick={() => go('stage')}>
            <Presentation /> 한눈에 비교
          </button>
          <button className="outline" onClick={clear}>
            <RotateCcw /> 처음부터
          </button>
          <button className="outline" onClick={() => go('guide')}>
            <FileSpreadsheet /> 관리자 매뉴얼
          </button>
        </div>
      </div>
      <FlowEntry note="아래는 두 선박을 고정한 배정 연습입니다." />
      <Presets value={s} onChange={setDraft} />
      <CallDuty r={r} dirty={dirty} />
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
                ? person(cover).name + ' · 02:00–03:00 편성'
                : live.requested
                  ? '김민수 · 02:00–03:00 지원자를 선택하세요.'
                  : '김민수 · A조'}
          </span>
        </div>
        {dirty && (
          <button className="link" onClick={() => setDraft(null)}>
            변경 취소
          </button>
        )}
        <button className="outline" aria-controls="dispatch-panel" onClick={jumpToDispatch}>
          {cover && live.seen
            ? '현장 기록 보기'
            : !dirty && live.requested && !cover
              ? '휴게 요청 확인'
              : '배정 영역 보기'}{' '}
          ↓
        </button>
      </div>
      <div className="dockGrid">
        <div className="gridFlow labMain">
          <section className="panel card timePanel">
            <div className="flex wrap">
              <h2>야간 근무 흐름</h2>
              <small>
                근무 {compact(r.duty)} · 익일 {time(r.end)} 퇴근
              </small>
            </div>
            <div className="dockMetrics">
              {[
                [Hourglass, '실작업', compact(r.active)],
                [Clock3, '현장 대기', compact(r.waiting)],
                [Coffee, '편성 휴게', compact(r.rest)],
              ].map(([Icon, title, value]) => {
                const I = Icon as typeof Coffee
                return (
                  <div key={String(title)}>
                    <small>
                      <I size={15} />
                      {String(title)}
                    </small>
                    <strong>{String(value)}</strong>
                  </div>
                )
              })}
            </div>
            <Ribbon r={r} />
            <div className={'callout ' + (!r.scheduledRest ? 'attention' : '')} aria-live="polite">
              {cover
                ? live.field
                  ? '편성표에는 한 시간이 유지됩니다. 현장 기록은 위의 호출 담당 영역에서 확인하세요.'
                  : person(cover).name +
                    ' · 02:00–03:00 호출 교대 예정입니다. 인계 후 현장 기록을 남겨 주세요.'
                : !r.scheduledRest
                  ? '교대 공백으로 휴게 1시간이 현장 대기로 바뀝니다. 투입 가능 여부를 확인한 뒤 지원자를 배정하세요.'
                  : cause(s)}
            </div>
          </section>
          <details className="labFold">
            <summary>가상 입출항과 부담 계산 보기</summary>
            <PortCalls r={r} />
            <section className="panel card loadsPanel">
              <div className="flex wrap">
                <h2>업무 부담과 퇴근 후 여유</h2>
                <button className="link" onClick={() => show({ kind: 'formula', r })}>
                  <HelpCircle /> 계산 기준
                </button>
              </div>
              <div className="calcGrid">
                <div>
                  <small>검수 시간 × 작업 강도</small>
                  <strong>
                    {num(r.work)}
                    <em> 점·시간</em>
                  </strong>
                  <small>
                    예상 {plannedWork} 대비 {deltaText(r.work - plannedWork)}
                  </small>
                </div>
                <div>
                  <small>준비 전 수면 가능 구간</small>
                  <strong>{recovery(s).usable}</strong>
                  <small>{recovery(s).label}</small>
                </div>
              </div>
              <Rule>
                다음 출근은 19시, 귀가와 출근 준비에 각각 90분을 가정했습니다. 가능한 시간과 실제 수면
                기록은 구분합니다.
              </Rule>
            </section>
          </details>
        </div>
        <div className="gridFlow labTools">
          <details className="labFold">
            <summary>기상과 작업 조건 직접 조정</summary>
            <Controls s={s} patch={patch} />
          </details>
          <Contact dirty={dirty} share={share} />
          <button className="link" onClick={() => go('home')}>
            월간 업무 강도와 피로 <ChevronRight />
          </button>
        </div>
      </div>
    </div>
  )
}

export function Presets({ value, onChange }: { value: Scenario; onChange: (s: Scenario) => void }) {
  const icons = [Sun, Coffee]
  return (
    <div className="presets trialPresets" role="group" aria-label="시연 조건">
      {[trials[0], { key: '휴게 공백', label: '휴게 공백', id: 'shortage', note: '교대자 부재 가정' }].map(
        ({ key, label, id, note }, i) => {
          const Icon = icons[i]
          return (
            <button
              key={key}
              data-case={id}
              aria-pressed={sameConditions(value, cases[key])}
              onClick={() => onChange({ ...cases[key] })}
            >
              <Icon />
              <span>
                {label}
                <small>{note}</small>
              </span>
            </button>
          )
        },
      )}
      <select
        aria-label="추가 기상 사례"
        value={trials.slice(1).find((t) => sameConditions(value, cases[t.key]))?.key || ''}
        onChange={(e) => {
          if (e.target.value) onChange({ ...cases[e.target.value] })
        }}
      >
        <option value="" disabled>
          다른 기상 사례
        </option>
        {trials.slice(1).map((t) => (
          <option key={t.key} value={t.key}>
            {t.key}
          </option>
        ))}
      </select>
    </div>
  )
}
