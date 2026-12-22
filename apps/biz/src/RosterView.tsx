import { isSupport } from './rotation.ts'
import { useState } from 'react'
import { SendDuty } from './SendDuty.tsx'
import { downloadConfirmed } from './confirmed.ts'
import {
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Download,
  FileJson,
  LockKeyhole,
  MoonStar,
  Ship,
  Sun,
  Users,
} from 'lucide-react'
import { Head, Rule, saveCSV, useBiz, type Scope } from './ui.tsx'
import { offsetDate } from './operations.ts'
import { WatchAction } from './WatchAction.tsx'
import { durationOf } from './rosterSupport.ts'
import { Preflight } from './Preflight.tsx'
import {
  referenceDay,
  groups,
  codes,
  duties,
  monthDates,
  rosterMonths,
  dayName,
  duty,
  dutyClock,
  workers,
  members,
  myId,
  member,
  totals,
  record,
  change,
  weekday,
  station,
  role,
  available,
  slots,
  capacity,
  pauseLabel,
  nextWork,
  personalSheet,
  rosterSheet,
  packageForCoach,
  type Duty,
  type Group,
  type Roster,
  type Worker,
  type Action,
} from './roster.ts'

const focusKey = 'swimpyo.roster.focus'
function remember(date: string, id: string) {
  try {
    sessionStorage.setItem(focusKey, JSON.stringify({ date, id }))
  } catch {
    /* 현재 화면만 유지 */
  }
}
function focus() {
  try {
    const f = JSON.parse(sessionStorage.getItem(focusKey) || 'null')
    if (
      f &&
      member(f.id) &&
      rosterMonths.includes(f.date.slice(0, 7)) &&
      monthDates(f.date.slice(0, 7)).includes(f.date)
    )
      return { date: String(f.date), id: String(f.id) }
  } catch {
    /* 기본 예시 */
  }
  return { date: referenceDay, id: myId }
}
export function openWatchRoster(go: Scope['go'], date: string, id: string) {
  remember(date, id)
  go('roster')
}
export function openRoster(go: Scope['go']) {
  remember(referenceDay, myId)
  go('my-roster')
}
function download(person: Worker, month: string, data: Roster) {
  const a = document.createElement('a')
  a.download = 'swimpyo-' + person.id + '-' + month + '.json'
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(packageForCoach(data, month, person), null, 2)], {
      type: 'application/json',
    }),
  )
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
const types: Duty[] = ['D', 'N', 'OFF']
function Label({ type, short = false }: { type: Duty; short?: boolean }) {
  return <span className={'rType ' + type}>{short ? codes[type] : duties[type]}</span>
}
function Counts({ month, group }: { month: string; group: Group }) {
  const sum = totals(month, group)
  return (
    <div className="rCounts">
      {types.map((t) => (
        <span key={t}>
          <Label type={t} short />
          {sum[t]}
          <small>일</small>
        </span>
      ))}
    </div>
  )
}
type Props = {
  p: Worker
  date: string
  personal: boolean
  choose: (date: string, id?: string) => void
  roster: Roster
}
function RosterCalendar({ date, p, choose, personal, roster }: Props) {
  const month = date.slice(0, 7)
  const days = monthDates(month),
    index = rosterMonths.indexOf(month)
  function move(i: number) {
    const target = monthDates(rosterMonths[index + i])
    choose(target[Math.min(Number(date.slice(-2)), target.length) - 1])
  }
  return (
    <section className="card rCalendar">
      <div className="flex rBar">
        <div className="row">
          <button className="icon" aria-label="이전 달" disabled={!index} onClick={() => move(-1)}>
            <ChevronLeft />
          </button>
          <h2>
            {month.slice(0, 4)}년 {Number(month.slice(5))}월
          </h2>
          <button
            className="icon"
            aria-label="다음 달"
            disabled={index === rosterMonths.length - 1}
            onClick={() => move(1)}
          >
            <ChevronRight />
          </button>
        </div>
        <button className="link" onClick={() => choose(referenceDay)}>
          시연일 12.21
        </button>
      </div>
      {personal ? (
        <Counts month={month} group={p.group} />
      ) : (
        <div className="rLegend">
          <span>
            <Sun /> 주간 07–18시
          </span>
          <span>
            <MoonStar /> 야간 19–익일 06시
          </span>
          <span>지 · 주간 지원　휴 · 휴무</span>
        </div>
      )}
      <div className="rDates">
        {'일월화수목금토'.split('').map((w) => (
          <small key={w}>{w}</small>
        ))}
        {Array.from({ length: weekday(days[0]) }, (_, i) => (
          <div key={i} />
        ))}
        {days.map((d) => {
          const type = duty(d, p.group)
          const pending = personal
            ? record(roster, d, p).request?.state === '검토 중'
            : workers.some((w) => record(roster, d, w).request?.state === '검토 중')
          return (
            <button
              key={d}
              aria-pressed={d === date}
              aria-label={
                dayName(d) +
                ' ' +
                (personal
                  ? duties[type]
                  : groups
                      .map((g) => g + '조 ' + (isSupport(d, g) ? '주간 지원' : duties[duty(d, g)]))
                      .join(', ')) +
                (pending ? ' 휴게 요청' : '')
              }
              onClick={() => choose(d)}
            >
              <span className="rNumber">
                {Number(d.slice(8))}
                {pending && <i />}
              </span>
              {personal ? (
                <Label type={type} short />
              ) : (
                <span className="rTeams">
                  {groups.map((g) => (
                    <span className={duty(d, g)} key={g}>
                      {g}
                      <b>{isSupport(d, g) ? '지' : codes[duty(d, g)]}</b>
                    </span>
                  ))}
                </span>
              )}
            </button>
          )
        })}
      </div>
      <small>
        근무 시작일 기준 · 한국시간　
        <span className="rDot" /> 휴게 조정 대기
      </small>
    </section>
  )
}
function PersonCard({
  date,
  p,
  personal,
  roster,
}: {
  date: string
  p: Worker
  personal: boolean
  roster: Roster
}) {
  const type = duty(date, p.group),
    prev = duty(offsetDate(date, -1), p.group)
  const c = record(roster, date, p)
  const next = nextWork(date, p.group)
  return (
    <div className={'rPerson ' + type}>
      <div className="flex wrap">
        <span>
          {dayName(date)} · {p.group}조
        </span>
        <Label type={type} />
      </div>
      <strong>{dutyClock(type)}</strong>
      {type === 'OFF' ? (
        <p>
          {prev === 'N'
            ? '전날 시작한 야간 근무가 오늘 06:00에 끝납니다.'
            : '오늘 시작하는 근무는 없습니다.'}
        </p>
      ) : (
        <>
          <p>
            <Ship />
            {isSupport(date, p.group) ? '주간 지원 · ' : ''}
            {station(date, p)}
          </p>
          <p>
            <Coffee />
            휴게 {pauseLabel(type, c.slot)}
          </p>
          <div className="rStatus">
            {role(p)}
            {type === 'N' &&
              ' · 야간 ' +
                (prev !== 'N' ? 1 : duty(offsetDate(date, -2), p.group) === 'N' ? 3 : 2) +
                '일째'}
          </div>
        </>
      )}
      {personal && (
        <div className="rNext">
          다음 근무　{dayName(next)} {duty(next, p.group) === 'D' ? '07:00' : '19:00'} 시작
        </div>
      )}
    </div>
  )
}
function TeamBoard({ p, date, roster, choose }: Props) {
  const group = members(p.group),
    type = duty(date, p.group)
  const headcount = group.filter((w) => w.position < 12).length
  const acknowledged = group.filter((w) => record(roster, date, w).seen).length
  return (
    <section className="card rBoard">
      <div className="flex">
        <h2>{dayName(date)} 배정</h2>
        <small>전체 50명</small>
      </div>
      <div className="rGroupTabs">
        {groups.map((g) => {
          const t = duty(date, g)
          return (
            <button key={g} aria-pressed={p.group === g} onClick={() => choose(date, members(g)[0].id)}>
              <Label type={t} />
              <b>
                {g}조 {isSupport(date, g) ? '지원' : ''} · {members(g).length}명
              </b>
            </button>
          )
        })}
      </div>
      {type === 'OFF' ? (
        <small>새 근무가 없는 조입니다. 전날 야간 근무의 종료 시각을 함께 확인하세요.</small>
      ) : (
        <>
          <div className="rComposition">
            <span>
              선석 검수 <b>{headcount}명</b>
            </span>
            <span>
              교대 지원 <b>{group.length - headcount}명</b>
            </span>
            <span>
              확인 완료 <b>{acknowledged}명</b>
            </span>
          </div>
          <div className="rStaffing">
            {[5, 6, 7, 8].map((h) => {
              const n = group.filter((w) => w.position < 12 && record(roster, date, w).slot === h).length
              const available = group.length - headcount
              return (
                <div
                  key={h}
                  aria-label={pauseLabel(type, h) + ' 휴게 ' + n + '명, 지원 ' + available + '명'}
                >
                  <small>{((type === 'D' ? 7 : 19) + h) % 24}시</small>
                  <div>
                    {Array.from({ length: available }, (_, i) => (
                      <i className={i < n ? 'used' : ''} key={i} />
                    ))}
                  </div>
                  <b>
                    {n}/{available}
                  </b>
                </div>
              )
            })}
          </div>
          <small>시간대별 휴게 인원 / 지원 가능 인원 · 지원조는 앞서 교대로 휴게합니다.</small>
        </>
      )}
      <div className="rNames">
        {group.map((w) => (
          <button key={w.id} aria-pressed={p.id === w.id} onClick={() => choose(date, w.id)}>
            {w.name}
            {record(roster, date, w).request?.state === '검토 중' && <i className="rDot" />}
          </button>
        ))}
      </div>
    </section>
  )
}
function Controls({ p, date, personal, roster, apply }: Props & { apply: (action: Action) => void }) {
  const type = duty(date, p.group)
  const [checking, check] = useState(false)
  const c = record(roster, date, p)
  const request = c.request
  const options = slots(p).filter((s) => s !== c.slot)
  const [target, setTarget] = useState(
    () => options.find((s) => available(roster, date, p, s)) ?? options[0],
  )
  if (type === 'OFF') return null
  const waiting = request?.state === '검토 중'
  return (
    <div className="rControls">
      <div className="flex wrap">
        <b>
          {c.revision}차 배정 · {c.seen ? '확인 완료' : '확인 대기'}
        </b>
        {personal && !c.seen && (
          <button className="outline" onClick={() => apply({ kind: '확인' })}>
            <Check /> 배정 확인
          </button>
        )}
      </div>
      {request && (
        <div className="rRequest" role="status">
          휴게 조정 {request.state}　{pauseLabel(type, request.to)}
          {waiting && <small>승인 전까지 기존 휴게 시간이 유지됩니다.</small>}
        </div>
      )}
      {c.cover ? (
        <div className="waBrief">
          {c.cover.supportId && <b>호출 교대 · {member(c.cover.supportId).name}</b>}
          {c.cover.result ? '기록상 휴게 ' + durationOf(c.cover.result) + '분' : '인계·복귀 미확인'}
          {!personal && <small>다른 시간으로 바꾸려면 먼저 위에서 교대 기록을 초기화하세요.</small>}
        </div>
      ) : waiting ? (
        personal ? (
          <button className="outline" onClick={() => apply({ kind: '철회' })}>
            요청 철회
          </button>
        ) : (
          <div className="rChoice">
            <button className="outline" onClick={() => apply({ kind: '반려' })}>
              반려
            </button>
            <button
              className="primary"
              disabled={!available(roster, date, p, request.to)}
              onClick={() => apply({ kind: '승인' })}
            >
              휴게 조정 승인
            </button>
          </div>
        )
      ) : (
        <div className="rChoice">
          <select aria-label="새 휴게 시간" value={target} onChange={(e) => setTarget(+e.target.value)}>
            {options.map((s) => (
              <option key={s} value={s} disabled={!available(roster, date, p, s)}>
                {pauseLabel(type, s)}
                {!available(roster, date, p, s) ? ' · 지원 부족' : ''}
              </option>
            ))}
          </select>
          <button
            className="primary"
            disabled={!available(roster, date, p, target)}
            onClick={() => apply({ kind: personal ? '요청' : '변경', to: target })}
          >
            {personal ? '휴게 조정 요청' : '휴게 변경'}
          </button>
        </div>
      )}
      {waiting && !available(roster, date, p, request.to) && (
        <small role="alert">지원 인원이 부족해 승인할 수 없습니다.</small>
      )}
      {!personal && !c.cover && p.position < 12 && (
        <small>
          선택 시간대에 교대 가능한 인원 {capacity(roster, date, p, waiting ? request.to : target)}명
        </small>
      )}
      {personal && (
        <>
          <button className="rCheckOpen" onClick={() => check(true)}>
            <LockKeyhole />
            근무 전 몸 상태 확인
            <ChevronRight />
          </button>
          {checking && <Preflight close={() => check(false)} />}
        </>
      )}
    </div>
  )
}
export function RosterView({ personal = false }: { personal?: boolean }) {
  const { data, save, go, notify } = useBiz()
  const [{ date, id }, setFocus] = useState(focus)
  const p = member(id),
    month = date.slice(0, 7)
  const roster = data.roster ?? {}
  const pending = Object.entries(roster).filter(([, v]) => v.request?.state === '검토 중')
  function choose(date: string, id = p.id) {
    setFocus({ date, id })
    remember(date, id)
  }
  function apply(action: Action) {
    const result = change(roster, date, id, action)
    if (result === roster) {
      notify('현재 편성과 지원 가능 인원을 확인하세요.')
      return
    }
    save(
      { ...data, roster: result },
      action.kind === '확인'
        ? '배정을 확인했습니다.'
        : action.kind === '요청'
          ? '휴게 시간만 관리자에게 요청했습니다.'
          : '휴게 조정을 처리했습니다.',
    )
  }
  const props = { p, date, personal, choose, roster }
  const controls = (
    <Controls key={date + id + record(roster, date, p).revision} {...props} apply={apply} />
  )
  function toDetails(day: string, staff: string) {
    choose(day, staff)
    requestAnimationFrame(() =>
      document.getElementById('roster-detail')?.scrollIntoView({ block: 'center' }),
    )
  }
  const openRole = () => {
    remember(date, id)
    go(personal ? 'roster' : 'my-roster')
  }
  const monthLabel = month.slice(0, 4) + '년 ' + Number(month.slice(5)) + '월'
  if (personal)
    return (
      <main className="personal rMine">
        <header className="mineNav">
          <div className="flex">
            <b>쉼표</b>
            <button onClick={openRole}>
              <ArrowLeft /> 관리자 시연
            </button>
          </div>
        </header>
        <div className="rMineBody">
          <div className="flex">
            <div>
              <small>광양항 · 가상 근무표 · {p.group}조</small>
              <h1>{p.name} 님의 근무표</h1>
            </div>
            <CalendarDays size={29} />
          </div>
          <div>
            <PersonCard {...props} />
            {duty(date, p.group) !== 'OFF' && (
              <button className="rShortcut" onClick={() => toDetails(date, id)}>
                배정 확인 · 휴게 조정 <ChevronRight />
              </button>
            )}
          </div>
          {!record(roster, date, p).cover && <RosterCalendar {...props} />}
          <section id="roster-detail" className="card rMineAction">
            <h2>
              {dayName(date)} · {duties[duty(date, p.group)]}
            </h2>
            {controls}
            {duty(date, p.group) === 'OFF' && (
              <button className="link" onClick={() => choose(nextWork(date, p.group))}>
                다음 근무 보기 <ArrowRight />
              </button>
            )}
            <small>관리자에게는 배정 확인과 직접 보낸 휴게 요청만 표시됩니다.</small>
          </section>
          {record(roster, date, p).cover && <RosterCalendar {...props} />}
          <div className="rTools">
            <button
              className="outline"
              onClick={() => saveCSV('내근무표_' + month, personalSheet(roster, month, p))}
            >
              <Download /> 내 근무표 CSV
            </button>
            <button
              className="outline"
              onClick={() =>
                data.released?.[month + '/' + id]
                  ? downloadConfirmed(data, { id, month, source: 'rotation' })
                  : download(p, month, roster)
              }
            >
              <FileJson /> 연동용 JSON
            </button>
          </div>
          <Rule lock>관리자 확정 후 내려받은 파일을 쉼표 설정에서 열면 강도까지 반영됩니다.</Rule>
          {p.id === myId && (
            <button className="link" onClick={() => go('me')}>
              4월 야간 근무 예시 보기 <ArrowRight />
            </button>
          )}
        </div>
      </main>
    )
  return (
    <>
      <Head
        title="교대 근무표"
        caption="3조 2교대 · 주 5일 근무, 2일 휴무 · 매주 화요일 한 조가 주간 지원을 맡는 3주 순환 예시입니다."
      >
        <button
          className="outline"
          onClick={() => saveCSV('교대근무표_' + month, rosterSheet(roster, month))}
        >
          <Download /> 조별 CSV
        </button>
        <button className="primary" onClick={openRole}>
          <ArrowLeftRight />
          {p.name} 화면 보기
        </button>
      </Head>
      <WatchAction
        key={
          date +
          '_' +
          id +
          '_' +
          record(roster, date, p).revision +
          '_' +
          !!record(roster, date, p).cover?.result
        }
        {...props}
        openRole={openRole}
      />
      {pending.length > 0 && (
        <div className="rQueue">
          <strong>휴게 조정 {pending.length}건</strong>
          {pending.map(([k]) => {
            const [day, staff] = k.split('_')
            return (
              <button className="link" key={k} onClick={() => toDetails(day, staff)}>
                {dayName(day)} · {member(staff).name} 검토 <ChevronRight />
              </button>
            )
          })}
        </div>
      )}
      <div className="rSummaries">
        {groups.map((g) => (
          <button
            className="card"
            key={g}
            aria-pressed={p.group === g}
            onClick={() => choose(date, members(g)[0].id)}
          >
            <div>
              <b>{g}조</b> <small>{members(g).length}명</small>
            </div>
            <Counts month={month} group={g} />
          </button>
        ))}
      </div>
      <div className="rColumns">
        <div className="rStack">
          <RosterCalendar {...props} />
          <Rule>
            주간과 야간은 각각 11시간의 편성 구간입니다. 휴게·대기·실작업은 다르게 기록합니다. 이
            순환표는 가상 예시이며 실제 투입 전 인력과 휴게 기준을 별도로 검토해야 합니다.
          </Rule>
        </div>
        <div className="rStack">
          <TeamBoard {...props} />
          <section id="roster-detail" className="card rDetail">
            <div className="flex wrap">
              <div className="row">
                <Users size={18} />
                <h2>{p.name}</h2>
                <small>{p.id}</small>
              </div>
              <button className="link" onClick={openRole}>
                개인 표 보기 <ArrowRight />
              </button>
            </div>
            <PersonCard {...props} />
            {controls}
            <SendDuty key={date + id} month={month} person={id} date={date} />
            <button
              className="link"
              onClick={() => saveCSV(p.id + '_' + month + '_근무표', personalSheet(roster, month, p))}
            >
              <Download />
              {monthLabel} 개인 근무표
            </button>
          </section>
        </div>
      </div>
      <div className="rFooter">
        <span>월~일 출근일 기준 · 야간은 다음 날 06시 종료 · 교대 사이 각 1시간 제외</span>
        <button className="link" onClick={() => go('plan')}>
          5·6월 선박별 근무 편성 <ChevronRight />
        </button>
      </div>
    </>
  )
}
