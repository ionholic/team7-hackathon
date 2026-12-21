import { fieldNote } from './relay.ts'
import { AssignedPlan } from './Compare.tsx'
import { PersonalLink } from './Handoff.tsx'
import { recovery } from './weatherLab.ts'
import { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  Check,
  Coffee,
  LockKeyhole,
  MoonStar,
  Pencil,
  Plus,
  RotateCcw,
  Ship,
  Trash2,
} from 'lucide-react'
import { useBiz, Rule, Dialog } from './ui.tsx'
import { useLink } from './link.tsx'
import { compact, simulate, offsetDate } from './operations.ts'
import {
  isPersonal,
  sleepWeek,
  mergedSleep,
  samplePersonal,
  sleepPlan,
  sleepStore,
  sleepGoal,
  type Personal,
} from './sleep.ts'
import { time, minute, person, num } from './model.ts'
import { workerShiftFacts } from './workerFacts.ts'
import { Ribbon } from './PortLab.tsx'
import { MyChanges } from './Exchange.tsx'
import { Port } from './Port.tsx'
import { openRoster } from './RosterView.tsx'

function getDiary(): Personal {
  try {
    const saved = JSON.parse(localStorage.getItem(sleepStore) || 'null')
    if (isPersonal(saved)) return saved
  } catch {
    /* 시크릿 모드에서는 메모리만 사용 */
  }
  return samplePersonal()
}
const displayTime = (n: number) => time(n + 1440)
function SleepEdit({
  diary,
  commit,
  hide,
}: {
  diary: Personal
  commit: (v: Personal) => void
  hide: () => void
}) {
  const [noSleep, setNoSleep] = useState(diary.noSleep ?? false)
  const [fields, setFields] = useState(() =>
    diary.sleep.map((s) => ({ start: displayTime(s.start), end: displayTime(s.end) })),
  )
  function patch(i: number, key: 'start' | 'end', value: string) {
    setFields(fields.map((s, k) => (k === i ? { ...s, [key]: value } : s)))
  }
  const intervals = noSleep
    ? []
    : fields.map((s) => {
        const start = minute(s.start),
          end = minute(s.end)
        return { start: start >= 1140 ? start - 1440 : start, end: end > 1140 ? end - 1440 : end }
      })
  const bad =
    (!noSleep && fields.some((s) => !s.start || !s.end)) ||
    intervals.some((s) => s.end <= s.start || s.end - s.start >= 1440)
  const merged = mergedSleep(intervals)
  const overlap = merged.minutes < intervals.reduce((n, s) => n + s.end - s.start, 0)
  return (
    <Dialog title="내 수면 기록" onDismiss={hide}>
      <div className="body">
        <p>4월 1일 19시부터 4월 2일 19시까지입니다. 밤 11시는 전날 23시로 입력하세요.</p>
        <label className="checkLine sleepChoice">
          <input type="checkbox" checked={noSleep} onChange={(e) => setNoSleep(e.target.checked)} />
          <span>못 잤어요(0시간)</span>
        </label>
        {!noSleep &&
          fields.map((s, i) => (
            <div className="sleepFields" key={i}>
              <label>
                {i + 1}차 잠든 시각
                <input type="time" value={s.start} onChange={(e) => patch(i, 'start', e.target.value)} />
              </label>
              <label>
                깬 시각
                <input type="time" value={s.end} onChange={(e) => patch(i, 'end', e.target.value)} />
              </label>
              <button
                className="icon"
                aria-label={i + 1 + '차 삭제'}
                onClick={() => setFields(fields.filter((_, j) => i !== j))}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        {!noSleep && fields.length < 6 && (
          <button
            className="outline"
            onClick={() => setFields([...fields, { start: '16:30', end: '17:00' }])}
          >
            <Plus /> 수면 구간 추가
          </button>
        )}
        {bad ? (
          <p role="alert">같은 24시간 안에서 깬 시각을 잠든 시각보다 늦게 입력하세요.</p>
        ) : (
          <div className="notice">
            <b>{noSleep ? '0시간' : merged.minutes ? '합계 ' + compact(merged.minutes) : '기록 없음'}</b>
            <p>
              {noSleep
                ? '저장하면 기존 수면 구간을 지우고 주간 평균에 0시간으로 포함합니다.'
                : !fields.length
                  ? '기록이 없는 날은 주간 평균에서 제외합니다.'
                  : overlap
                    ? '겹치는 시간은 한 번만 계산했습니다.'
                    : '수면을 나눠 잔 횟수로 감점하지 않습니다.'}
            </p>
          </div>
        )}
        <Rule lock>개인 시연 기기에만 저장합니다. 실제 개인 정보는 입력하지 마세요.</Rule>
      </div>
      <footer className="actions">
        <button className="outline" onClick={hide}>
          취소
        </button>
        <button
          className="primary"
          disabled={bad}
          onClick={() => {
            commit({ ...diary, sleep: intervals, noSleep })
            hide()
          }}
        >
          내 기록 저장
        </button>
      </footer>
    </Dialog>
  )
}
const sleepText = (v: number | null) => (v === null ? '기록 없음' : v === 0 ? '0시간' : compact(v))
function Week({ week }: { week: ReturnType<typeof sleepWeek> }) {
  const { days, count, mean } = week
  const upper = Math.max(540, ...days.map((v) => v ?? 0))
  return (
    <div className="sleepWeek">
      <div className="flex wrap">
        <h3>주간 수면</h3>
        <small>
          3.30 – 4.05 · {count}일 평균 {compact(mean)}
        </small>
      </div>
      <div
        className="weekBars"
        role="img"
        aria-label={days.map((v, i) => '월화수목금토일'[i] + '요일 ' + sleepText(v)).join(', ')}
      >
        {days.map((v, i) => (
          <div key={i} className={i === 3 ? 'currentDay' : ''}>
            <b>{v === null ? '–' : num(v / 60)}</b>
            <i style={{ height: ((v ?? 0) / upper) * 74 + '%' }} />
            <small>{'월화수목금토일'[i]}</small>
          </div>
        ))}
      </div>
      <small>매일 19시 직전 24시간 · 단위 시간 · 가상 회고 주간</small>
    </div>
  )
}

function Rating({
  label,
  value,
  choose,
}: {
  label: string
  value: number
  choose: (n: number) => void
}) {
  return (
    <div className="selfRate" role="group" aria-label={label}>
      <b>{label}</b>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          aria-label={label + ' ' + n + '점'}
          aria-pressed={value === n}
          onClick={() => choose(n)}
        >
          {n}
        </button>
      ))}
    </div>
  )
}
export function MyShift() {
  const { go, notify, data } = useBiz()
  const { live, send } = useLink()
  const [diary, setDiary] = useState(getDiary)
  const [editing, edit] = useState(false)
  function save(v: Personal) {
    setDiary(v)
    try {
      localStorage.setItem(sleepStore, JSON.stringify(v))
    } catch {
      notify('저장이 차단되어 이 화면에서만 반영됩니다.')
    }
  }
  const r = simulate(live.conditions, live.cover)
  const facts = workerShiftFacts(r, live)
  const m = sleepWeek(diary)
  const plan = sleepPlan(r.end)
  const delta = diary.after - diary.before
  const next = data.plans[5].filter((s) => s.confirmed && s.crew.includes('GM001'))
  const covers = data.actions[5].filter((a) => a.cover === 'GM001')
  return (
    <main className="personal">
      <header className="mineNav">
        <div className="flex">
          <div className="row">
            <MoonStar size={22} />
            <b>쉼표</b> <span>근로자 · 예시</span>
          </div>
          <button onClick={() => openRoster(go)}>내 근무표</button>
          <button onClick={() => go('port')}>
            <ArrowLeft /> 관리자 화면
          </button>
        </div>
      </header>
      <div className="mineWrap">
        <div className="head flex wrap">
          <div>
            <h1>민수 님의 야간 근무</h1>
            <p>4월 2일 (목) · 광양항 A조 · GM001</p>
            <button
              className="link exchangeJump"
              onClick={() => document.querySelector('.nextChange')?.scrollIntoView({ block: 'center' })}
            >
              다음 근무 조정 <ArrowRight size={14} />
            </button>
          </div>
          <button
            className="link"
            onClick={() => {
              save(samplePersonal())
              notify('개인 예시를 복원했습니다.')
            }}
          >
            <RotateCcw /> 내 예시 복원
          </button>
        </div>
        <AssignedPlan />
        <section className="mineInsight" aria-label="컨디션과 근무 비교">
          <div>
            <span>근무 전 수면</span>
            <b>{m.minutes === null ? '미기록' : compact(m.minutes)}</b>
            <button className="link" onClick={() => edit(true)}>
              수면 수정 <Pencil size={14} />
            </button>
          </div>
          <div>
            <span>첫 작업 강도</span>
            <b>{r.grade} / 5</b>
            <div className="meter5">
              {[1, 2, 3, 4, 5].map((n) => (
                <i key={n} className={r.grade >= n ? 'on' : ''} />
              ))}
            </div>
          </div>
          <div>
            <span>피로 · 본인 응답</span>
            <b>
              {diary.before} → {diary.after}
              <em> / 5</em>
            </b>
            <div className="meter5 tired">
              {[1, 2, 3, 4, 5].map((n) => (
                <i key={n} className={diary.after >= n ? 'on' : ''} />
              ))}
            </div>
          </div>
          <div>
            <span>퇴근 후 수면 가능 구간</span>
            <b>{recovery(live.conditions).label}</b>
            <small>다음 19시 출근 기준</small>
          </div>
        </section>
        <div className="flex wrap">
          <button className="link" onClick={() => go('stage')}>
            다른 기상 조건 비교 <ArrowRight />
          </button>
          <PersonalLink />
        </div>
        <div className="mineGrid">
          <div className="gridFlow">
            <section className="card mineHero">
              <div className="flex wrap">
                <b>
                  <Ship size={19} /> {live.version}차 배정 · 2척 검수
                </b>
                <span>{live.seen ? '확인 완료' : '확인 필요'}</span>
              </div>
              <strong>
                19:00 <em>→</em> 익일 {time(r.end)}
              </strong>
              <p>
                {r.late
                  ? '벌크 검수가 ' + r.late + '분 늦게 시작해요.'
                  : '예정된 시간에 검수를 시작해요.'}
              </p>
              <p>
                {r.sky.name} · {r.sky.temp}°C · 첫 검수 {facts.first}
              </p>
              <button
                className="primary"
                disabled={live.seen}
                onClick={() => send({ ...live, seen: true }, '배정 확인을 보냈습니다.')}
              >
                <Check />
                {live.seen ? '배정 확인 완료' : '배정 확인 보내기'}
              </button>
              <Port sky={live.conditions.sky} />
            </section>
            <section className="card panel mySchedule gridFlow">
              <h2>내 작업 순서</h2>
              {r.calls.map((c) => (
                <div className="myShip flex wrap" key={c.id}>
                  <div>
                    <b>{c.ship}</b>
                    <small>
                      {c.kind} · {c.berthName} · 입항 {time(c.arrival)}
                    </small>
                  </div>
                  <strong>
                    {time(c.start)} – {time(c.finish)}
                  </strong>
                </div>
              ))}
              <Ribbon r={r} />
              <div className={'callout ' + (r.scheduledRest ? '' : 'attention')} aria-live="polite">
                {live.cover
                  ? live.field
                    ? fieldNote(live.field)
                    : person(live.cover).name +
                      ' 님이 02:00에 호출을 맡을 예정입니다. 인계 후 휴게, 03:00 복귀 예정입니다.'
                  : live.requested
                    ? '휴게 지원을 요청했습니다. 관리자 확인을 기다리고 있어요.'
                    : r.scheduledRest
                      ? r.extra
                        ? '21시 30분부터 30분, 02시부터 1시간 쉬도록 편성했어요.'
                        : '02시부터 1시간 휴게가 예정돼 있어요.'
                      : '새벽 2시 교대자가 필요해요. 휴게 지원을 요청해 보세요.'}
              </div>
              {!live.cover && !live.requested && (
                <>
                  <button
                    className="outline"
                    onClick={() => send({ ...live, requested: true }, '휴게 지원 요청만 보냈습니다.')}
                  >
                    <Coffee /> 02시 휴게 지원 요청
                  </button>
                  <small>배정 정보와 지원 요청만 보냅니다. 수면 기록과 피로 점수는 나만 봅니다.</small>
                </>
              )}
              <button className="link" onClick={() => go('port')}>
                관리자에게 보이는 내용 확인 <ArrowRight />
              </button>
            </section>
            <MyChanges />
            <section className="panel card gridFlow">
              <h2>근무 뒤 수면 계획</h2>
              <div className="restPlan">
                <BedDouble />
                <div>
                  <b>
                    4월 3일 {time(plan.start)} – {time(plan.end)}
                  </b>
                  <small>퇴근 후 이동·준비 90분과 수면 7시간을 잡은 예시</small>
                </div>
              </div>
              <p>
                귀가 후 어둡고 조용한 곳에서 쉴 시간을 먼저 확보해 보세요. 퇴근 시각이 바뀌면 계획도 같이
                움직여요.
              </p>
              <small>
                18~60세 성인 기준의 일반 안내입니다. 의료 상담이나 근무 적합성 판정에 사용할 수 없습니다.
              </small>
              <div className="row wrap">
                <a href="https://www.cdc.gov/sleep/about/index.html" target="_blank" rel="noreferrer">
                  CDC 수면 안내 ↗
                </a>
                <a
                  href="https://www.cdc.gov/niosh/work-hour-training-for-nurses/longhours/mod9/05.html"
                  target="_blank"
                  rel="noreferrer"
                >
                  NIOSH 야간 근무 안내 ↗
                </a>
              </div>
            </section>
          </div>
          <div className="gridFlow">
            <section className="card panel mineSleep gridFlow">
              <div className="flex wrap">
                <h2>근무 전 수면</h2>
                <span className="privateLabel">
                  <LockKeyhole size={14} /> 나만 보기
                </span>
              </div>
              <div className="flex wrap">
                <strong>{sleepText(m.minutes)}</strong>
                <button className="outline" onClick={() => edit(true)}>
                  <Pencil /> 기록 수정
                </button>
              </div>
              <div className="sleepSegments">
                {m.blocks.map((b, i) => (
                  <div key={i}>
                    <MoonStar size={16} />
                    {displayTime(b.start)} – {displayTime(b.end)}
                    <b>{compact(b.end - b.start)}</b>
                  </div>
                ))}
              </div>
              <p>
                {m.minutes !== null ? (
                  <>
                    {m.longest > 0 && '가장 긴 수면은 ' + compact(m.longest) + '입니다. '}
                    {m.minutes < sleepGoal
                      ? '7시간 목표보다 ' + compact(sleepGoal - m.minutes) + ' 짧아요.'
                      : '오늘의 수면 시간 목표를 채웠어요.'}
                  </>
                ) : (
                  '기록을 추가하면 합계와 가장 긴 구간을 표시합니다.'
                )}
              </p>
              <Week week={m} />
            </section>
            <section className="card panel privateReport gridFlow">
              <div className="flex wrap">
                <h2>내가 느낀 피로</h2>
                <span className="privateLabel">
                  <LockKeyhole size={14} /> 나만 보기
                </span>
              </div>
              <div>
                <strong>
                  {diary.before}점 → {diary.after}점
                </strong>
                <span className={'tag ' + (delta >= 2 ? 'orange' : 'green')}>
                  {delta > 0 ? delta + '점 상승' : delta === 0 ? '변화 없음' : -delta + '점 하락'}
                </span>
              </div>
              <Rating
                label="근무 전"
                value={diary.before}
                choose={(before) => save({ ...diary, before })}
              />
              <Rating
                label="근무 후"
                value={diary.after}
                choose={(after) => save({ ...diary, after })}
              />
              <small>1 매우 낮음 · 5 매우 높음　/　작업을 멈춘 뒤 안전한 곳에서 기록하세요.</small>
              <div className="mineSignal">
                <b>
                  {diary.after >= 4 || delta >= 2
                    ? '다음 근무 전 휴식 계획을 확인하세요.'
                    : '오늘의 변화를 기록했어요.'}
                </b>
                <small>
                  피로 점수는 직접 입력한 값입니다. 수면이나 날씨만으로 이유를 단정할 수 없습니다.
                </small>
              </div>
              <dl className="shiftFacts" aria-label="배정 기준 근무 정보">
                <dt>퇴근</dt>
                <dd>{facts.finish}</dd>
                <dt>휴게</dt>
                <dd>{facts.rest}</dd>
                <dt>첫 검수 강도</dt>
                <dd>{facts.first}</dd>
              </dl>
              <Rule lock>이 기기의 수면과 피로 기록은 관리자 화면과 월간 표본에 전송되지 않습니다.</Rule>
            </section>
            <details className="card panel myFuture">
              <summary>5월 편성 연습 · 내 배정 {next.length + covers.length}건</summary>
              {next.map((s) => (
                <p key={s.date + s.code + s.voyage}>
                  {s.date} · {s.vessel} · {s.start}–{s.end}
                </p>
              ))}
              {covers.map((a) => (
                <p key={a.key}>{offsetDate(a.date, 1)} · 휴게 지원 02:00–03:00</p>
              ))}
              {!next.length && !covers.length && <p>확정된 배정이 없습니다.</p>}
            </details>
          </div>
        </div>
      </div>
      {editing && <SleepEdit diary={diary} hide={() => edit(false)} commit={save} />}
    </main>
  )
}
