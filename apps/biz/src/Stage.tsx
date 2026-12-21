import {
  ArrowLeft,
  ArrowUpRight,
  ArrowRight,
  BedDouble,
  Check,
  Clock3,
  Coffee,
  HardHat,
  LockKeyhole,
  RotateCcw,
  UserRoundCog,
} from 'lucide-react'
import { useLink } from './link.tsx'
import { useBiz } from './ui.tsx'
import { person, time } from './model.ts'
import {
  cases,
  compact,
  coverCrew,
  deltaText,
  initialDispatch,
  simulate,
  type Scenario,
} from './operations.ts'
import { sleepPlan } from './sleep.ts'
import { NightBoard, StackRows, StorySteps } from './PortBoard.tsx'
import { factors } from './fatigueFactors.ts'

// 발표 중에만 두 역할을 병치한다. 개인 기기의 수면·자가응답 저장소는 읽지 않는다.
export function Stage() {
  const { live, send } = useLink()
  const { go, show } = useBiz()
  const s = live.conditions
  const r = simulate(s, live.cover)
  const plan = sleepPlan(r.end)
  function play(conditions: Scenario) {
    send({ ...initialDispatch(), version: live.version + 1, conditions: { ...conditions } }, '')
  }
  const headline = live.cover
    ? '교대자를 배정해 새벽 2시 휴게를 확보했습니다'
    : live.requested
      ? '새벽 2시, 교대를 맡을 검수원이 필요합니다'
      : !r.rest
        ? '교대 인원이 부족해 휴게 1시간이 대기로 바뀝니다'
        : r.late
          ? '입항이 ' + s.slip + '분 늦어져 퇴근은 ' + r.late + '분 늦어집니다'
          : s.recheck
            ? '화물 표식을 다시 확인해 작업 강도가 높아졌습니다'
            : '두 척을 검수하는 야간 근무, 실제 작업은 ' + compact(r.active) + '입니다'
  return (
    <main className="stage">
      <header className="mineNav">
        <div className="flex">
          <button onClick={() => go('home')}>
            <ArrowLeft />
            <b>쉼표 × 쉼표 비즈</b>
          </button>
          <span>7팀 · 발표용 예시</span>
          <button
            onClick={() => send({ ...initialDispatch(), conditions: { ...cases['정상 입항'] } }, '')}
          >
            <RotateCcw /> 처음부터
          </button>
        </div>
      </header>
      <div className="stageBody">
        <div className="stageTitle">
          <small>광양항 제품부두　/　4월 2일 야간　/　A조</small>
          <h1 aria-live="polite">{headline}</h1>
        </div>
        <StorySteps value={s} onChange={play} cover={live.cover && person(live.cover).name} />
        <NightBoard s={s} r={r} forecast={null} cover={live.cover && person(live.cover).name} lead />
        <div className="stagePair">
          <section className="panel card stageBusiness">
            <div className="flex">
              <h2>
                <UserRoundCog />
                현장 관리자
              </h2>
              <button className="link" onClick={() => go('port')}>
                조건 조정 <ArrowUpRight />
              </button>
            </div>
            <div className="stageLoad">
              <small>업무 부담 (점·시간 · 시연용 가설)</small>
              <StackRows s={s} r={r} />
              <div className="loadChips">
                {factors(s, r)
                  .filter((f) => f.value)
                  .map((f) => (
                    <span key={f.key} className={f.value > 0 ? 'up' : 'down'}>
                      {f.label} {deltaText(f.value)}
                    </span>
                  ))}
                <button className="link stageWhy" onClick={() => show({ kind: 'formula', r })}>
                  계산 기준 <ArrowRight />
                </button>
              </div>
            </div>
            {live.requested && !live.cover ? (
              <button
                className="primary stageAction"
                onClick={() =>
                  send({ ...live, cover: coverCrew[0].id, seen: false, version: live.version + 1 }, '')
                }
              >
                <Coffee /> {coverCrew[0].name} 님을 02시 지원자로 배정
              </button>
            ) : (
              <div className="callout stageAction">
                <Check size={16} />{' '}
                {live.cover
                  ? '지원자 ' + person(live.cover).name + ' · 02:00–03:00 교대'
                  : '김민수 · ' + live.version + '차 배정 전달'}
                {' · '}
                {live.seen ? '확인 완료' : '확인 대기'}
              </div>
            )}
          </section>
          <section className="panel card stageWorker">
            <div className="flex">
              <h2>
                <HardHat />
                근로자 · 김민수
              </h2>
              <button className="link" onClick={() => go('me')}>
                개인 화면 <ArrowUpRight />
              </button>
            </div>
            <div className="stageWorkerRow">
              <div className={'stageSea' + (r.end > 1800 ? ' late' : '')}>
                <small>
                  <Clock3 size={15} /> 4월 3일 퇴근 예정
                </small>
                <strong>{time(r.end)}</strong>
                <span>
                  {compact(r.duty)} 근무
                  {r.end > 1800 ? ' · 예정보다 +' + compact(r.end - 1800) : ' · 예정대로'}
                </span>
              </div>
              <div className="restPlan">
                <BedDouble />
                <div>
                  <small>퇴근 후 수면 계획 예시</small>
                  <b>
                    {time(plan.start)} – {time(plan.end)}
                  </b>
                  <small>이동·준비 90분 후 7시간</small>
                </div>
              </div>
            </div>
            <div className="stageNotice">
              <Coffee size={19} />
              <span>
                {live.cover
                  ? person(live.cover).name + ' 님이 02시에 인수합니다.'
                  : live.requested
                    ? '지원 요청을 보냈습니다. 관리자 화면에서 배정하세요.'
                    : r.rest
                      ? '02:00부터 1시간 휴게 예정입니다.'
                      : '예정된 02시 휴게를 지키려면 지원이 필요해요.'}
              </span>
            </div>
            <div className="row stageAction">
              <button
                className="outline"
                disabled={live.seen}
                onClick={() => send({ ...live, seen: true }, '')}
              >
                <Check />
                {live.seen ? '확인 완료' : '배정 확인'}
              </button>
              {!live.cover ? (
                <button
                  className="primary"
                  disabled={live.requested}
                  onClick={() => send({ ...live, requested: true, seen: true }, '')}
                >
                  <Coffee />
                  {live.requested ? '지원 요청 완료' : '휴게 지원 요청'}
                </button>
              ) : (
                <button className="primary" onClick={() => go('home')}>
                  월간 통계 <ArrowRight />
                </button>
              )}
            </div>
          </section>
        </div>
        <div className="stageFoot flex wrap">
          <small>
            <LockKeyhole size={14} /> 개인 수면·피로는 개인 화면에만 남습니다. 업무 부담은 피로 진단값이
            아닙니다.
          </small>
          <small>조건을 선택하면 예시 배정과 지원 상태가 함께 바뀝니다.</small>
        </div>
      </div>
    </main>
  )
}
