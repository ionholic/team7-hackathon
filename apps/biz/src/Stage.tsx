import { FlowEntry } from './flow/Flow.tsx'
import {
  ArrowLeft,
  ArrowRight,
  ChartColumn,
  Clock3,
  CloudFog,
  CloudRain,
  Download,
  HardHat,
  MoveRight,
  RotateCcw,
  Ship,
  SlidersHorizontal,
  Sun,
  ThermometerSun,
  Wind,
} from 'lucide-react'
import { useBiz, saveCSV } from './ui.tsx'
import { useLink } from './link.tsx'
import { cases, compact, reviseDispatch, simulate, type Simulation } from './operations.ts'
import { num, report, raw, time } from './model.ts'
import { Port } from './Port.tsx'
import { cause, findTrial, recovery, trials, trialTable } from './weatherLab.ts'
import { PersonalLink } from './Handoff.tsx'

const icons = [Sun, Wind, CloudRain, CloudFog, ThermometerSun, Clock3]
const normal = simulate(cases['정상 입항'])
const april = report(4, raw[4])
const names = { work: '첫 검수', wait: '대기', bulk: '벌크', pause: '휴게' }
function Strip({ r, span, label }: { r: Simulation; span: number; label: string }) {
  return (
    <div className="wxStrip">
      <b>{label}</b>
      <div className="wxTrack">
        {r.parts.map((p) => (
          <span
            key={p.start}
            className={p.type}
            style={{ width: ((p.end - p.start) * 100) / span + '%' }}
            title={p.title + ' ' + time(p.start) + '–' + time(p.end)}
          >
            {p.end - p.start >= 90 ? names[p.type] : ''}
          </span>
        ))}
      </div>
      <strong>{time(r.end)}</strong>
    </div>
  )
}
export function Stage() {
  const { live, send } = useLink()
  const { go, show, changeMonth } = useBiz()
  const s = live.conditions,
    r = simulate(s, live.cover),
    trial = findTrial(s)
  const info = recovery(s, live.cover)
  const span = Math.max(720, r.duty)
  function setCase(key: string) {
    if (
      (live.cover || live.requested) &&
      !window.confirm(
        '다른 조건으로 연습하면 이전 휴게 지원과 요청, 현장 기록이 초기화됩니다. 전환할까요?',
      )
    )
      return
    send(reviseDispatch(live, cases[key]), '')
  }
  return (
    <main className="wxStage">
      <header>
        <div>
          <button onClick={() => go('home')}>
            <ArrowLeft /> 쉼표 비즈
          </button>
          <span>광양항 제품부두　/　4월 2일 야간 · 가상 시연</span>
          <button onClick={() => setCase('정상 입항')}>
            <RotateCcw /> 맑음으로
          </button>
          <button onClick={() => go('lab')}>
            <SlidersHorizontal /> 조건 조정
          </button>
        </div>
      </header>
      <div className="wxBody">
        <div className="wxHeading">
          <div>
            <small>쉼표 × 쉼표 비즈　 /　 근무와 회복</small>
            <h1>같은 야간근무, 무엇이 달라질까요?</h1>
          </div>
          <button onClick={() => saveCSV('가상_기상별_근무와_회복', trialTable())}>
            <Download /> 6개 조건 비교표
          </button>
        </div>
        <FlowEntry note="아래 6개 조건은 같은 두 작업으로 기상 영향만 비교합니다." />
        <div className="wxChoices" role="group" aria-label="날씨와 작업 변화">
          {trials.map(({ id, key, label, note }, i) => {
            const Icon = icons[i]
            return (
              <button
                key={id}
                data-case={id}
                aria-pressed={trial?.id === id}
                onClick={() => setCase(key)}
              >
                <Icon />
                <span>
                  <strong>{label}</strong>
                  <small>{note}</small>
                </span>
              </button>
            )
          })}
        </div>
        <div className="wxStory" aria-live="polite">
          <div>
            <strong>{trial?.headline ?? '직접 조정한 작업 조건을 비교해 보세요.'}</strong>
            <p>{cause(s)}</p>
          </div>
          <div className="wxObs">
            <b>
              {r.sky.name} · {r.sky.temp}°C
            </b>
            <span>
              풍속 {r.sky.speed} m/s　강수 {r.sky.rain} mm/h　시정 {r.sky.visibility} km
            </span>
          </div>
        </div>
        <div className="wxPair">
          <section className="wxWork">
            <div className="wxSec">
              <h2>
                <Ship /> 현장 작업
              </h2>
              <button onClick={() => show({ kind: 'formula', r })}>
                계산 근거 <ArrowRight />
              </button>
            </div>
            <div className="wxMetrics">
              <div>
                <small>첫 검수 강도</small>
                <strong>
                  {r.grade}
                  <em> / 5</em>
                </strong>
                <div className="meter5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <i key={n} className={r.grade >= n ? 'on' : ''} />
                  ))}
                </div>
              </div>
              <div>
                <small>작업 부담</small>
                <strong>
                  {num(r.work)}
                  <em> 점·시간</em>
                </strong>
                <b>기준 29 {r.work === 29 ? '유지' : '→ ' + num(r.work)}</b>
              </div>
              <div>
                <small>호출 대기</small>
                <strong>{compact(r.waiting)}</strong>
                <b>휴게 {compact(r.rest)}</b>
              </div>
            </div>
            <div className="wxScale">
              <span>19시 출근</span>
              <span>실검수 {compact(r.active)}</span>
              <span>익일 퇴근</span>
            </div>
            <Strip r={normal} label="기준" span={span} />
            <Strip r={r} label="선택" span={span} />
            <div className="wxLegend">
              {Object.entries(names).map(([k, v]) => (
                <span key={k}>
                  <i className={k} />
                  {v}
                </span>
              ))}
            </div>
          </section>
          <section className="wxSleep">
            <div className="wxSec">
              <h2>
                <HardHat /> 퇴근 후 회복 계획
              </h2>
              <button onClick={() => go('me')}>
                근로자 화면 <ArrowRight />
              </button>
            </div>
            <div className="wxPort" data-sky={s.sky}>
              <div>
                <small>수면 가능 구간</small>
                <strong>{info.usable}</strong>
              </div>
              <Port sky={s.sky} />
            </div>
            <div className="wxTimes">
              <div>
                <small>퇴근</small>
                <b>{time(r.end)}</b>
              </div>
              <MoveRight />
              <div>
                <small>취침 가능</small>
                <b>{time(info.start)}</b>
              </div>
              <MoveRight />
              <div>
                <small>준비 시작</small>
                <b>{time(info.until)}</b>
              </div>
            </div>
            <p>
              19시 재출근 · 귀가와 출근 준비에 각각 90분을 가정합니다. 실제 수면은 본인이 기록합니다.
            </p>
            <PersonalLink />
          </section>
        </div>
        <section className="wxStudy">
          <div>
            <small>별도 집계　/　4월 야간 근무</small>
            <h2>피로가 2점 이상 오른 비율</h2>
            <p>근무 전후 응답 {april.survey?.pairs}건 · 예상 강도별 비교</p>
          </div>
          <div className="wxBars">
            {april.groups.map(
              (g) =>
                g.survey && (
                  <div key={g.level}>
                    <span>{g.level === '높음' ? '고강도' : '보통'}</span>
                    <i>
                      <u style={{ width: g.survey.rate + '%' }} />
                    </i>
                    <strong>{g.survey.rate}%</strong>
                    <small>
                      {g.survey.up} / {g.survey.pairs}건
                    </small>
                  </div>
                ),
            )}
          </div>
          <div className="wxSteps">
            <button onClick={() => go('home')}>
              <ChartColumn /> 월간 분석
            </button>
            <button
              onClick={() => {
                changeMonth(4)
                go('compare')
              }}
            >
              5월 편성안 비교 <ArrowRight />
            </button>
          </div>
        </section>
        <div className="wxFoot">
          <span>
            조건을 고르면 가상 배정이 갱신됩니다. 실제로 달라진 작업만 계산하며, 피로 응답은 고정됩니다.
          </span>
          <button onClick={() => go('demo')}>
            기록 정정·휴게 실습 <ArrowRight />
          </button>
        </div>
      </div>
    </main>
  )
}
