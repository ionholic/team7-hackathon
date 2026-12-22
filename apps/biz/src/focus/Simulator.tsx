import { initialPlan, dawnWindow, type ShiftPlan } from './shiftPlan.ts'
import { ShiftPlanner } from './ShiftPlanner.tsx'
import { WeatherCalendar, useForecastDays } from './WeatherCalendar.tsx'
import { useRef, useState, type ReactNode } from 'react'
import {
  ArrowRightLeft,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BedDouble,
  TimerOff,
  Bookmark,
  Check,
  ChevronDown,
  ClipboardCheck,
  Clock3,
  CloudRain,
  CloudSun,
  Container,
  HardHat,
  Info,
  LockKeyhole,
  Moon,
  RotateCcw,
  ScanLine,
  SlidersHorizontal,
  Snowflake,
  Sun,
  Sunrise,
  ThermometerSun,
  UsersRound,
  Wind,
  X,
} from 'lucide-react'
import {
  counts,
  dates,
  tasks,
  weatherAt,
  type AssignmentInput,
  type Health,
  type Score,
} from './estimate.ts'
import {
  baseDuty,
  changedFields,
  difference,
  endAt,
  example,
  examples,
  minutes,
  names,
  points,
  personalExamples,
  personalExample,
  readCase,
  scenarioName,
  withDuty,
  withHealth,
  type Case,
} from './compare.ts'
import './simulator.css'

const jobIcons = [ScanLine, ClipboardCheck, Container, HardHat]
const wxIcons = [CloudSun, Sunrise, ThermometerSun, CloudRain, Wind, Snowflake]
const levels = ['가뿐해요', '조금 피곤해요', '많이 피곤해요']
const wxNames = ['12월 예보', '온화한 새벽', '더운 새벽', '비 오는 새벽', '바람 부는 새벽', '추운 새벽']
const sunny = [Sun, CloudRain, Wind]
function Climate({ a }: { a: AssignmentInput }) {
  const w = weatherAt(a)
  return (
    <div className="sc-weather-line">
      <span>
        {a.forecast
          ? (a.forecast.saved ? '저장본 ' : '예보 ') + a.forecast.date.slice(2).replaceAll('-', '.')
          : (a.weather === 0 ? '저장본 ' : '재분석 ') + dates[a.weather].slice(2).replaceAll('-', '.')}
      </span>
      {[
        points(w.temp) + '°C',
        Number(w.rain.toFixed(2)) + ' mm/h',
        Number(w.wind.toFixed(2)) + ' m/s',
      ].map((v, i) => {
        const Icon = sunny[i]
        return (
          <span key={i}>
            <Icon size={15} />
            <span className="sc-sr">{['기온', '강수', '풍속'][i]}</span>
            {v}
          </span>
        )
      })}
    </div>
  )
}
function Part({ label, note, children }: { label: string; note?: ReactNode; children: ReactNode }) {
  return (
    <div className="sc-part" role="group" aria-label={label}>
      <div className="sc-label">
        <strong>{label}</strong>
        <span>{note}</span>
      </div>
      {children}
    </div>
  )
}
function Adjust({
  name,
  value,
  min,
  max,
  step = 1,
  format = minutes,
  on,
}: {
  name: string
  value: number
  min: number
  max: number
  step?: number
  format?: (n: number) => string
  on: (n: number) => void
}) {
  return (
    <div className="sc-range">
      <label>
        <span>{name}</span>
        <strong>{format(value)}</strong>
        <input
          type="range"
          aria-label={name}
          min={min}
          max={max}
          step={step}
          value={value}
          aria-valuetext={format(value)}
          onChange={(e) => on(Number(e.currentTarget.value))}
        />
      </label>
      <div>
        <button
          type="button"
          aria-label={name + ' 줄이기'}
          disabled={value <= min}
          onClick={() => on(Math.max(min, value - step))}
        >
          −
        </button>
        <button
          type="button"
          aria-label={name + ' 늘리기'}
          disabled={value >= max}
          onClick={() => on(Math.min(max, value + step))}
        >
          ＋
        </button>
      </div>
    </div>
  )
}
function History({ a, set }: { a: AssignmentInput; set: (d: Partial<AssignmentInput>) => void }) {
  return (
    <>
      <div className="sc-hint">
        19시 출근 후 분석 구간은 20:00부터 01:40까지 340분입니다. 입항 전 목록 확인과 배정된 서류 대조도 실작업에 포함하세요. 호출
        대기는 별도입니다. 01:40–04:00은 입력 범위에서 제외됩니다.
      </div>
      <div className="sc-line">
        <span style={{ flex: a.work, background: '#167c76' }} />
        <span style={{ flex: a.wait, background: '#e5a353' }} />
        <span style={{ flex: 340 - a.work - a.wait, background: '#c8d8e0' }} />
      </div>
      <div className="sc-duration">
        실작업 {a.work}분　 대기 {a.wait}분　 인계·휴게 등 {340 - a.work - a.wait}분
      </div>
      <Adjust name="호출 대기" min={0} max={150} value={a.wait} on={(wait) => set({ wait })} />
      <Adjust
        name="이전 실작업"
        min={100}
        max={310 - a.wait}
        value={a.work}
        on={(work) => set({ work })}
      />
      <Adjust
        name="그중 집중 검수"
        min={20}
        max={Math.min(297, a.work)}
        value={a.focus}
        on={(focus) => set({ focus })}
      />
      <Adjust name="입항 지연" min={0} max={180} value={a.delay} on={(delay) => set({ delay })} />
      <div className="sc-options">
        {['첫 야간', '이틀 연속 야간'].map((x, i) => (
          <button key={x} aria-pressed={i === a.second} onClick={() => set({ second: i })}>
            {x}
          </button>
        ))}
      </div>
    </>
  )
}
function DutyInputs({ a, set }: { a: AssignmentInput; set: (d: Partial<AssignmentInput>) => void }) {
  return (
    <>
      <Part label="맡을 업무">
        <div className="sc-options sc-tasks">
          {tasks.map((t, i) => {
            const Icon = jobIcons[i]
            return (
              <button key={t} onClick={() => set({ task: i })} aria-pressed={i === a.task}>
                <Icon size={19} />
                {t}
              </button>
            )
          })}
        </div>
      </Part>
      <Part
        label="새벽 날씨"
        note={a.forecast ? '캘린더 선택 중 · 아래는 저장 자료' : '광양항 인근 · 저장 자료'}
      >
        <div className="sc-options sc-weather">
          {names.map((label, i) => {
            const Icon = wxIcons[i]
            return (
              <button
                key={i}
                title={dates[i] + ' ' + wxNames[i]}
                onClick={() => set({ weather: i, forecast: undefined })}
                aria-pressed={!a.forecast && i === a.weather}
              >
                <Icon size={19} />
                {i === 3
                  ? '비 오는 날'
                  : i === 4
                    ? '바람 강한 날'
                    : i === 5
                      ? '추운 날'
                      : i === 2
                        ? '더운 날'
                        : i === 1
                          ? '온화한 날'
                          : label}
              </button>
            )
          })}
        </div>
        <Climate a={a} />
      </Part>
      <Part label="새벽 업무 구간 · 06시 이후는 연장 가정" note={'익일 04:00–' + endAt(a.hours)}>
        <div className="sc-options sc-times">
          {[1, 2, 3, 4].map((h) => (
            <button key={h} aria-pressed={a.hours === h} onClick={() => set({ hours: h })}>
              {h}시간
            </button>
          ))}
        </div>
      </Part>
      {a.task === 3 ? (
        <div className="sc-guidance">
          <Info size={17} />
          구간 전체 {a.hours}시간은 호출 대기입니다. 실작업 0분이며 휴게에 포함되지 않습니다.
        </div>
      ) : (
        <Part label="1시간 중 실작업" note="구간 평균">
          <div className="sc-options">
            {[30, 45, 60].map((p) => (
              <button key={p} aria-pressed={a.pace === p} onClick={() => set({ pace: p })}>
                {p}분
              </button>
            ))}
          </div>
          <div className="sc-hint">
            구간 합계 · 실작업 {minutes(a.hours * a.pace)} · 나머지 {minutes(a.hours * (60 - a.pace))}
            <br />
            나머지 시간은 대기 등을 포함하며 휴게로 확정되지 않습니다.
          </div>
        </Part>
      )}
      <details className="sc-more">
        <summary>
          <SlidersHorizontal size={16} />
          20:00–익일 01:40 조정{' '}
          <small>
            실작업 {a.work}분 · 대기 {a.wait}분
          </small>
          <ChevronDown size={17} />
        </summary>
        <History a={a} set={set} />
      </details>
    </>
  )
}
function SleepInputs({ p, set }: { p: Health; set: (v: Partial<Health>) => void }) {
  return (
    <Part label="최근 수면" note="가상 일지">
      <Adjust
        name="실제 잔 시간"
        min={180}
        max={600}
        step={15}
        value={p.sleep}
        on={(sleep) => set({ sleep })}
      />
      <Adjust
        name="중간에 깬 횟수"
        value={p.wakes}
        min={0}
        max={6}
        format={(n) => n + '회'}
        on={(wakes) => set({ wakes })}
      />
      {p.wakes > 0 && (
        <Adjust
          name="깨어 있던 합계"
          min={p.wakes}
          max={75}
          value={p.awake}
          on={(awake) => set({ awake })}
        />
      )}
      <Adjust name="잠들기까지" min={1} max={75} value={p.onset} on={(onset) => set({ onset })} />
    </Part>
  )
}
function HealthInputs({ p, set }: { p: Health; set: (v: Partial<Health>) => void }) {
  return (
    <>
      <div className="sc-guidance">
        <LockKeyhole size={17} />
        근무는 그대로 두고 수면이나 응답을 바꿔 보세요. 관리자 화면으로 돌아가면 개인 입력은 지워집니다.
      </div>
      <SleepInputs p={p} set={set} />
      <Part label="지금 느끼는 피로" note="01:40 자가 점검">
        <div className="sc-options">
          {levels.map((l, i) => (
            <button key={i} aria-pressed={p.rating === i} onClick={() => set({ rating: i })}>
              {l}
            </button>
          ))}
        </div>
        <Adjust
          name="선택한 몸의 신호"
          min={0}
          max={7}
          value={p.signals}
          format={(n) => n + '개'}
          on={(signals) => set({ signals })}
        />
        <label className="sc-checkbox">
          <input
            type="checkbox"
            checked={p.reaction !== null}
            onChange={(e) => set({ reaction: e.target.checked ? 380 : null })}
          />
          반응 시간 반영 (5회 중앙값)
        </label>
        {p.reaction !== null && (
          <Adjust
            name="반응 시간"
            min={180}
            max={466}
            value={p.reaction}
            format={(n) => n + ' ms'}
            on={(reaction) => set({ reaction })}
          />
        )}
      </Part>
    </>
  )
}
function delta(now: number, previous: number, higherIsBetter: boolean) {
  const d = difference(now, previous)
  const burden = higherIsBetter ? -d : d
  return (
    <span className={'sc-delta ' + (burden > 0 ? 'worse' : burden < 0 ? 'better' : 'even')}>
      {d === 0 ? '같음' : (d > 0 ? '+' : '−') + points(Math.abs(d)) + '점'}
    </span>
  )
}
function Stat({
  label,
  current,
  baseline,
  primary = false,
  higherIsBetter = false,
}: {
  label: string
  current: Score
  baseline: Score
  primary?: boolean
  higherIsBetter?: boolean
}) {
  return (
    <div className={'sc-stat' + (primary ? ' sc-primary' : '')}>
      <span>{label}</span>
      <div>
        <b>{points(current.mean)}</b>
        <small>점</small>
        {delta(current.mean, baseline.mean, higherIsBetter)}
      </div>
      <span className="sc-prev">기준 {points(baseline.mean)}점</span>
    </div>
  )
}
function Figures({ from, to, canPin, pin }: { from: Case; to: Case; canPin: boolean; pin: () => void }) {
  const next = readCase(to),
    prev = readCase(from)
  if (!next || !prev) return <div role="alert">조건을 지원하는 가상 표본이 부족합니다.</div>
  return (
    <div className="sc-summary" aria-live="polite" aria-atomic="true">
      <div className="sc-note">
        <span>
          {to.health ? '개인 예시' : '가상 집단'} · {scenarioName(to)}
        </span>
        <button onClick={pin} disabled={!canPin}>
          <Bookmark size={14} />
          {canPin ? '기준으로 설정' : '기준과 동일'}
        </button>
      </div>
      <div className="sc-numbers">
        <Stat
          primary
          label={endAt(to.duty.hours) + ' 예상 피로'}
          current={next.fatigue}
          baseline={prev.fatigue}
        />
        {next.quality && prev.quality ? (
          <Stat higherIsBetter label="지난 수면의 질" current={next.quality} baseline={prev.quality} />
        ) : (
          <Stat label="평균 작업강도" current={next.load} baseline={prev.load} />
        )}
      </div>
    </div>
  )
}
function DurationChart({ now, on }: { now: Case; on: (hours: number) => void }) {
  const h = now.duty.hours
  return (
    <div className="sc-chart">
      <div className="sc-label">
        <strong>현재 조건의 종료 시각별 피로</strong>
        <span>100점 만점</span>
      </div>
      <div className="sc-draw" role="group" aria-label="종료 시각을 눌러 담당 시간 변경">
        <div className="sc-grid" aria-hidden="true">
          {[100, 75, 50, 25, 0].map((n, i) => (
            <span key={n} style={{ top: i * 25 + '%' }}>
              <i>{n}</i>
            </span>
          ))}
        </div>
        {[1, 2, 3, 4].map((i) => {
          const f = readCase(withDuty(now, { hours: i }))?.fatigue
          if (!f)
            return (
              <button key={i} disabled>
                표본 부족
              </button>
            )
          return (
            <button
              type="button"
              key={i}
              onClick={() => on(i)}
              aria-pressed={h === i}
              aria-label={endAt(i) + ' 종료, ' + i + '시간 예상 피로 ' + points(f.mean) + '점'}
              title={'95% 평균 구간 ' + points(f.lo) + '~' + points(f.hi) + '점'}
            >
              <div className="sc-barbox">
                <div className="sc-bar" style={{ height: f.mean + '%' }} />
                <span className="sc-error" style={{ bottom: f.lo + '%', height: f.hi - f.lo + '%' }} />
                <b style={{ bottom: 'min(96%, ' + f.hi + '%)' }}>{points(f.mean)}</b>
              </div>
              <span className="sc-hour">{endAt(i)}</span>
            </button>
          )
        })}
      </div>
      <p className="sc-hint">막대를 눌러 종료 시각을 바꾸세요. 세로선은 평균의 95% 신뢰구간입니다.</p>
    </div>
  )
}
function Details({ x }: { x: Case }) {
  const s = readCase(x),
    n = counts(x.duty)
  if (!s) return null
  const metrics: [string, Score][] = [
    ['종료 피로', s.fatigue],
    ['작업강도', s.load],
  ]
  if (s.quality) metrics.push(['수면의 질', s.quality])
  return (
    <details className="sc-more sc-explain">
      <summary>
        <Info size={16} />
        점수 해석과 예상 오차
        <ChevronDown size={17} />
      </summary>
      <p>
        점수가 높을수록 피로와 작업 부담이 큽니다. 수면의 질은 높을수록 잘 잤다는 뜻입니다. 개인 건강이나
        업무 적합성을 판정하지 않습니다.
      </p>
      <table>
        <thead>
          <tr>
            <th>항목</th>
            <th>평균 점수</th>
            <th>평균 95% 구간</th>
            <th>평균 오차</th>
          </tr>
        </thead>
        <tbody>
          {metrics.map(([label, m]) => (
            <tr key={label}>
              <td>{label}</td>
              <td>{points(m.mean)}</td>
              <td>
                {points(m.lo)}–{points(m.hi)}
              </td>
              <td>{points(m.mae)}점</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        검수원 50명의 야간 근무 2,400건을 가상으로 만들었습니다. 40명의 1,440건으로 학습하고 별도 10명의
        120건에서 평균 절대오차를 확인했습니다. 신뢰구간은 개인별 점수의 범위와 다릅니다. 점수 차이는
        표시된 소수 첫째 자리끼리 비교합니다.
      </p>
      <p>
        같은 업무와 근무 길이에 해당하는 학습 인원은 {n.task}명, 유사 기상은 {n.weather}명입니다. 두
        기준을 따로 집계하며 각각 10명 이상일 때만 표시합니다. 날씨는 Open-Meteo 예보, 12월 예보 저장본과
        2025년 ERA5 재분석입니다. 시간별 기온·풍속·강수의 구간 평균이 반영됩니다.
      </p>
    </details>
  )
}

function diffRows(x: Case) {
  const a = x.duty,
    p = x.health
  return [
    [
      '날씨',
      a.forecast ? a.forecast.date + (a.forecast.saved ? ' 저장본' : ' 예보') : wxNames[a.weather],
    ],
    ['업무', tasks[a.task]],
    ['업무 종료', endAt(a.hours)],
    ['1시간 중 실작업', (a.task === 3 ? 0 : a.pace) + '분'],
    ['구간 실작업', minutes(a.task === 3 ? 0 : a.hours * a.pace)],
    ['이전 실작업', minutes(a.work)],
    ['집중 검수', minutes(a.focus)],
    ['호출 대기', minutes(a.wait)],
    ['입항 지연', minutes(a.delay)],
    ['연속 야간', a.second ? '이틀째' : '첫날'],
    ...(p
      ? [
          ['수면', minutes(p.sleep)],
          ['깬 횟수', p.wakes + '회'],
          ['깨어 있던 시간', minutes(p.awake)],
          ['잠들기까지', minutes(p.onset)],
          ['현재 피로', levels[p.rating]],
          ['몸의 신호', p.signals + '개'],
          ['반응', p.reaction === null ? '미반영' : p.reaction + ' ms'],
        ]
      : []),
  ]
}
function baselineLabel(from: Case, to: Case, changes: string[]) {
  const a = from.health,
    b = to.health
  if (!changes.length || scenarioName(from) !== scenarioName(to)) return scenarioName(from)
  if (changes.length === 1) {
    if (changes[0] === '실작업 비중') return '시간당 실작업 ' + from.duty.pace + '분'
    if (a && b) {
      const changed = diffRows(from).filter(([, value], i) => value !== diffRows(to)[i][1])
      if (changed.length === 1) return changed[0].join(' ')
      if (a.wakes !== b.wakes && a.sleep === b.sleep && a.onset === b.onset && changes[0] === '수면')
        return '중간 각성 ' + a.wakes + '회 · ' + a.awake + '분'
    }
  }
  return (
    changes.slice(0, 2).join(' · ') +
    (changes.length > 2 ? ' 외 ' + (changes.length - 2) + '개' : '') +
    ' 변경 전'
  )
}
function Comparison({ from, to }: { from: Case; to: Case }) {
  const a = diffRows(from),
    b = diffRows(to)
  const diff = a.map(([name, x], i) => [name, x, b[i][1]]).filter(([, x, y]) => x !== y)
  return (
    <div className="sc-compare">
      {diff.length === 0 ? (
        <div className="sc-guidance">
          <Check size={17} />
          현재 조건을 기준으로 잡았습니다. 조건 하나를 바꿔 차이를 확인하세요.
        </div>
      ) : (
        <details className="sc-more">
          <summary>
            <ArrowRightLeft size={16} />
            바뀐 조건 {diff.length}개
            <small>{diff.length === 1 ? diff[0][1] + ' → ' + diff[0][2] : '기준과 비교하기'}</small>
            <ChevronDown size={17} />
          </summary>
          <table>
            <thead>
              <tr>
                <th>항목</th>
                <th>기준</th>
                <th>현재</th>
              </tr>
            </thead>
            <tbody>
              {diff.map(([name, x, y]) => (
                <tr key={name}>
                  <td>{name}</td>
                  <td>{x}</td>
                  <td>{y}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {from.health &&
            to.health &&
            (from.health.reaction === null) !== (to.health.reaction === null) && (
              <p>
                검사를 생략하면 반응 시간을 쓰지 않는 별도 모형을 사용합니다. 두 추정치의 차이가 검사
                자체의 효과를 뜻하지는 않습니다.
              </p>
            )}
          {a[0][1] !== b[0][1] && (
            <p>다른 날짜의 기온·강수·바람이 함께 바뀝니다. 비 한 가지의 효과로 해석할 수 없습니다.</p>
          )}
          {a[2][1] !== b[2][1] && (
            <p>종료 시각에 맞춰 기상 자료의 평균 구간과 실작업 시간도 다시 계산합니다.</p>
          )}
          {a[1][1] !== b[1][1] && (from.duty.task === 3 || to.duty.task === 3) && (
            <p>지원 대기는 휴게가 아닙니다. 인계받는 동료의 업무 부담은 별도로 검토하세요.</p>
          )}
        </details>
      )}
    </div>
  )
}
function LinkedDawn({ plan, now }: { plan: ShiftPlan; now: Case }) {
  return (
    <div className="sp-card sp-dawn">
      <strong>야간 근무표 연동 · 익일 04시부터</strong>
      <p>
        근무표의 본인 실작업량을 적용한 종료 시각별 예상 피로입니다. 날씨, 업무와 01:40까지의 이력은 아래
        비교 조건을 사용합니다. 전 구간 대기는 지원 대기로 봅니다.
      </p>
      <div className="sp-totals">
        {[1, 2].map((hours) => {
          const { active, pace, reason } = dawnWindow(plan, hours, now.duty.task)
          const incompatible = reason
          const score = incompatible
            ? null
            : readCase(withDuty(now, { hours, pace, task: pace === 0 ? 3 : now.duty.task }))
          return (
            <div key={hours}>
              <span>
                {endAt(hours)} · 실작업 {active}분
              </span>
              <strong>{score ? points(score.fatigue.mean) + '점' : incompatible || '자료 부족'}</strong>
            </div>
          )
        })}
      </div>
      <p>
        새벽 설문 모형은 시간당 평균 30·45·60분 또는 지원 대기만 지원합니다. 휴게·인계가 포함되면 점수를
        생략합니다. 날씨·업무·연속 야간·개인 수면은 11시간 그래프와 공유합니다. 아래 업무 구간과 실작업
        비중은 새벽 비교에만 적용됩니다.
      </p>
    </div>
  )
}
export function Simulator({ lab = false, onClose }: { lab?: boolean; onClose?: () => void }) {
  const calendar = useForecastDays()
  const [night, setNight] = useState(initialPlan)
  const [planning, setPlanning] = useState(lab)
  const [pair, put] = useState(() => example(0, false)),
    [selected, mark] = useState<number | null>(0)
  const [healthTab, tab] = useState(false),
    [version, tick] = useState(0)
  const { ref, now } = pair,
    personal = !!now.health
  const changes = changedFields(ref, now)
  const changed = changes.length > 0
  const manager = useRef<{ pair: typeof pair; selected: number | null }>({ pair, selected })
  const start = useRef<HTMLDivElement>(null),
    graph = useRef<HTMLDivElement>(null)
  function jump(target: HTMLDivElement | null) {
    if (!target) return
    target.scrollIntoView({ block: 'start' })
    target
      .querySelector<HTMLButtonElement>(
        'button[aria-pressed="true"]:not(:disabled),button:not(:disabled)',
      )
      ?.focus({ preventScroll: true })
  }
  function reset() {
    put(personal ? personalExample(manager.current.pair.now.duty, null) : example(0, false))
    mark(personal ? null : 0)
    tab(personal)
    tick((v) => v + 1)
  }
  function role(next: boolean) {
    if (next === personal) return
    if (next) {
      manager.current = { pair, selected }
      put(personalExample(now.duty, null))
      mark(null)
    } else {
      put(manager.current.pair)
      mark(manager.current.selected)
    }
    tab(next)
    tick((v) => v + 1)
  }
  function apply(i: number) {
    if (healthTab) {
      put(personalExample(now.duty, i))
    } else {
      const test = example(i, personal)
      put({ ref: { ...test.ref, health: now.health }, now: { ...test.now, health: now.health } })
    }
    mark(i)
    tick((v) => v + 1)
  }
  function change(x: Case) {
    put({ ref, now: x })
    mark(null)
  }
  function pin() {
    put({ ref: now, now })
    mark(null)
  }
  function swap() {
    put({ ref: now, now: ref })
    mark(null)
  }
  function update(d: Partial<AssignmentInput>) {
    change(withDuty(now, d))
  }
  const icons = healthTab ? [BedDouble, Moon, TimerOff] : [CloudRain, Clock3, UsersRound]
  function pane(next: boolean) {
    if (next !== healthTab) {
      tab(next)
      mark(null)
    }
  }
  return (
    <div className="sc-root">
      <div className="sc-ui">
        <div className="sc-head" ref={start}>
          <div className="sc-title">
            <svg aria-hidden="true" viewBox="0 0 36 36">
              <path d="M5 14a12 12 0 0 1 24 0c0 10-7 17-18 19l6-8A12 12 0 0 1 5 14" fill="#1dbd9f" />
              <path d="M4 15q6-5 12-1t14-2" stroke="#102f42" strokeWidth="3.4" fill="none" />
            </svg>
            근무 시뮬레이터
          </div>
          {lab && (
            <div className="sc-tabs sc-roles" role="group" aria-label="시점 전환">
              <button aria-pressed={!personal} onClick={() => role(false)}>
                <UsersRound size={16} />
                관리자 · 집단
              </button>
              <button aria-pressed={personal} onClick={() => role(true)}>
                <Moon size={16} />
                근로자 · 개인
              </button>
            </div>
          )}
          {!planning && (
            <button className="sc-reset" onClick={reset}>
              <RotateCcw size={16} />
              초기화
            </button>
          )}
          {onClose && (
            <button className="sc-close" onClick={onClose} aria-label="시뮬레이터 닫기">
              <X size={20} />
            </button>
          )}
        </div>
        <div className="sc-tabs sp-mode" role="group" aria-label="시뮬레이션 선택">
          <button aria-pressed={planning} onClick={() => setPlanning(true)}>
            2교대 근무표 · 피로
          </button>
          <button aria-pressed={!planning} onClick={() => setPlanning(false)}>
            새벽 피로 예측
          </button>
        </div>
        <div hidden={!planning}>
          <ShiftPlanner
            night={night}
            setNight={setNight}
            now={now}
            update={update}
            calendar={calendar}
            sleepInputs={
              now.health ? <SleepInputs p={now.health} set={(p) => change(withHealth(now, p))} /> : null
            }
          />
        </div>
        {!planning && (
          <>
            <LinkedDawn plan={night} now={now} />
            <div className="sc-examples" role="group" aria-label="비교 예시">
              <strong>비교 예시</strong>
              {(healthTab ? personalExamples : examples).map((v, i) => {
                const Icon = icons[i]
                return (
                  <button key={i} onClick={() => apply(i)} aria-pressed={selected === i}>
                    <Icon size={17} />
                    {v}
                  </button>
                )
              })}
              <span>
                {healthTab
                  ? '같은 근무에 가상 일지의 한 조건만 바꿉니다'
                  : '예시를 누르면 기준과 현재 조건이 함께 바뀝니다'}
              </span>
            </div>
            <WeatherCalendar calendar={calendar} now={now} choose={(forecast) => update({ forecast })} />
            <div className="sc-layout" key={version}>
              <div className="sc-controls">
                {personal ? (
                  <div className="sc-tabs sc-toggle" role="group" aria-label="조정할 조건">
                    <button aria-pressed={healthTab} onClick={() => pane(true)}>
                      내 컨디션
                    </button>
                    <button aria-pressed={!healthTab} onClick={() => pane(false)}>
                      근무 조건
                    </button>
                  </div>
                ) : null}
                {healthTab && now.health ? (
                  <HealthInputs p={now.health} set={(p) => change(withHealth(now, p))} />
                ) : (
                  <DutyInputs a={now.duty} set={update} />
                )}
                <button className="sc-jump" onClick={() => jump(graph.current)}>
                  종료 시각별 그래프 보기
                  <ArrowDown size={16} />
                </button>
              </div>
              <div className="sc-aside">
                <div className="sc-results">
                  <Figures from={ref} to={now} canPin={changed} pin={pin} />
                  <div className="sc-base">
                    <span>
                      <b>기준</b> {baselineLabel(ref, now, changes)}
                    </span>
                    <button disabled={!changed || !readCase(now)} onClick={swap}>
                      <ArrowRightLeft size={15} />
                      맞바꾸기
                    </button>
                  </div>
                </div>
                <div className="sc-feedback" ref={graph}>
                  <DurationChart now={now} on={(hours) => update({ hours })} />
                  <Comparison from={ref} to={now} />
                  <Details x={now} />
                  <button className="sc-jump" onClick={() => jump(start.current)}>
                    비교 예시로 돌아가기
                    <ArrowUp size={16} />
                  </button>
                </div>
              </div>
            </div>
            <div className="sc-footer">
              <Info size={16} />
              <span>
                검수원 50명의 가상 설문으로 추정한 100점 척도입니다.{' '}
                {personal
                  ? '개인 입력은 관리자 화면으로 전환하면 지워집니다.'
                  : '관리자 추정에는 개인 수면이나 응답을 쓰지 않습니다.'}{' '}
                실제 배정에는 반영되지 않습니다.
                <br />이 비교는 새벽의 한 구간만 다룹니다. 출항 뒤 정정 문의와 인계는{' '}
                <a
                  style={{ color: 'inherit', textDecoration: 'underline' }}
                  href={personal ? './쉼표.html#worker?night=4' : './index.html#flow?night=4'}
                >
                  4월 4일 야간 근무표
                </a>
                에서 따로 확인하세요.
              </span>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
export function Forecast({ lab = false }: { lab?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [active, set] = useState(false)
  if (lab) return <Simulator lab />
  const score = readCase({ duty: baseDuty, health: null })
  return (
    <section className="fx-card est-admin">
      <h2>조건별 작업 부담</h2>
      <p>
        04~06시 표식 재확인 · 12월 예보 기준
        <br />
        가상 집단의 평균입니다. 날씨나 종료 시각을 바꿔 보세요.
      </p>
      {score && (
        <div className="sc-mini">
          <span>
            예상 피로 <b>{points(score.fatigue.mean)}점</b>
          </span>
          <span>
            작업강도 <b>{points(score.load.mean)}점</b>
          </span>
        </div>
      )}
      <button
        className="sc-launch"
        aria-haspopup="dialog"
        onClick={() => {
          set(true)
          dialog.current?.showModal()
          dialog.current?.scrollTo(0, 0)
        }}
      >
        날씨와 근무 조건 비교
        <ArrowUpRight size={18} />
      </button>
      <dialog
        className="sc-modal"
        aria-label="근무 시뮬레이터"
        ref={dialog}
        onClose={() => set(false)}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close()
        }}
      >
        {active && <Simulator onClose={() => dialog.current?.close()} />}
      </dialog>
    </section>
  )
}
