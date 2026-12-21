import { useState } from 'react'
import {
  AlarmClock,
  ArrowLeftRight,
  ArrowRight,
  CalendarDays,
  Check,
  CircleHelp,
  Clock3,
  Coffee,
  FileCheck,
  LockKeyhole,
  MoonStar,
  RotateCcw,
  Ship,
  Users,
} from 'lucide-react'
import { duration } from './model.ts'
import { saveCSV, useBiz } from './ui.tsx'
import { focusRoster } from './RosterView.tsx'
import { member, myId, referenceDay as day, pauseLabel, available, change } from './roster.ts'
import {
  job,
  ledger,
  ledgerCsv,
  reviewSignal,
  tick,
  periods,
  spread,
  slotsLoad,
  nextNight,
  processWatch,
  resetNight,
  who,
  type WatchEvent,
} from './watch.ts'
import { WatchFeed } from './WatchFeed.tsx'

export function useNight() {
  const { data, save, go, notify } = useBiz()
  function event(action: WatchEvent) {
    const next = processWatch(data, action)
    if (next === data) {
      notify('지원 인원과 현재 배정을 다시 확인하세요.')
      return
    }
    save(
      next,
      action === '미확인 재현'
        ? '03:00까지 휴게 기록이 없는 상황입니다.'
        : action === '요청'
          ? '희망 휴게 시간만 전달했습니다.'
          : action === '승인'
            ? '새 배정을 보냈습니다. 근로자 확인이 필요합니다.'
            : action + ' 처리했습니다.',
    )
  }
  const calendar = (date = day, id = myId, worker = false) => {
    focusRoster(date, id)
    go(worker ? 'my-roster' : 'roster')
  }
  return { j: job(data), calendar, event }
}
function Timeline({ signal }: { signal: string }) {
  const { data, save } = useBiz(),
    j = job(data),
    { c, now } = j
  const timing = (a: number, b: number) => ({
    left: (a / 720) * 100 + '%',
    width: ((b - a) / 720) * 100 + '%',
  })
  function update(delay: number, recheck: boolean, units = j.units) {
    save({ ...data, watch: { ...data.watch, delay, recheck, units } }, '현장 예시를 다시 계산했습니다.')
  }
  const clash = j.clash(c.slot)
  return (
    <section className="card wBox">
      <div className="flex wrap">
        <h2>
          <Ship /> 1선석 · 가상해운04호
        </h2>
        <small>컨테이너 · 가상 작업일지</small>
      </div>
      <div className="wChoices">
        <select
          aria-label="입항 지연 예시"
          value={j.delay}
          disabled={!!c.actual}
          onChange={(e) => update(+e.target.value, !!data.watch?.recheck)}
        >
          {[0, 60, 90, 120].map((n) => (
            <option key={n} value={n}>
              {n ? '입항 ' + n + '분 지연' : '정시 입항'}
            </option>
          ))}
        </select>
        <select
          aria-label="담당 대조 건수"
          value={j.units}
          disabled={!!c.actual}
          onChange={(e) => update(j.delay, !!data.watch?.recheck, +e.target.value)}
        >
          {[110, 130, 150, 170, 190, 210].map((n) => (
            <option key={n} value={n}>
              대조 {n}건
            </option>
          ))}
        </select>
        <label>
          <input
            type="checkbox"
            checked={!!data.watch?.recheck}
            disabled={!!c.actual}
            onChange={(e) => update(j.delay, e.target.checked)}
          />{' '}
          표식 재확인 30분
        </label>
      </div>
      <div className="wDates wMilestones">
        <div>
          <small>입항 예정 → 기록</small>
          <b>20:30 → {tick(j.arrival)}</b>
        </div>
        <div>
          <small>접안 예정 → 기록</small>
          <b>21:00 → {tick(j.berth)}</b>
        </div>
        <div>
          <small>검수 시작 → {j.now >= j.finish ? '종료' : '종료 예상'}</small>
          <b>
            {tick(j.start)} → {tick(j.finish)}
          </b>
        </div>
      </div>
      <div className="wTimes">
        <div>
          <small>근무</small>
          <div className="wAxis">
            {['20시', '22', '00', '02', '04', '06', '08'].map((h) => (
              <span key={h}>{h}</span>
            ))}
          </div>
        </div>
        <div>
          <small>업무</small>
          <div className="wTrack">
            <i className="wHandover" style={timing(0, 30)}></i>
            <i className="wRoutine" style={timing(30, 90)}></i>
            <i className="wIdle" style={timing(90, j.start)}></i>
            <i className="wWork" style={timing(j.start, j.finish)}></i>
            {now < j.finish && <i className="wLater" style={timing(now, j.finish)}></i>}
            <span className="wNow" style={{ left: (now / 720) * 100 + '%' }} />
          </div>
        </div>
        <div>
          <small>휴게</small>
          <div className="wTrack">
            <i className={clash && !c.actual ? 'wAlarm' : 'wPause'} style={timing(j.at, j.at + 60)}></i>
            {j.pending && <i className="wProposal" style={timing(j.target * 60, j.target * 60 + 60)} />}
          </div>
        </div>
      </div>
      <div className="wKey">
        <span>
          <i className="wRoutine" />
          수량 대조
        </span>
        <span>
          <i className="wIdle" />
          대기
        </span>
        <span>
          <i className="wWork" />
          고강도 검수
        </span>
        <span>
          <i className="wLater wWork" />
          예상
        </span>
        <span>
          <i className={clash && !c.actual ? 'wAlarm' : 'wPause'} />
          {clash && !c.actual ? '겹치는 휴게' : '휴게'}
        </span>
        {j.pending && (
          <span>
            <i className="wProposal" />
            조정 요청
          </span>
        )}
      </div>
      <div className="wMeasure">
        <span>
          실작업 <b>{duration(j.work)}</b>
        </span>
        <span>
          대기 <b>{j.standby}분</b>
        </span>
        <span>
          휴게 <b>{j.rest}분</b>
        </span>
        <span>
          인계 등 <b>{j.other}분</b>
        </span>
      </div>
      <div className="wSubline wMicro">
        <b>
          검수 {j.checking}분 · 강도 4단계{data.watch?.recheck ? ' + 재확인 5단계' : ''}
        </b>
        <small>
          {signal}
          {signal.includes('모델값') && (
            <>
              {' '}
              ·{' '}
              <a href="https://open-meteo.com" target="_blank" rel="noreferrer">
                Open-Meteo
              </a>
            </>
          )}
        </small>
      </div>
      <details>
        <summary>강도와 시간은 어떻게 계산하나요?</summary>
        <p>
          20시부터 인계 30분, 이전 화물 수량 대조 60분 후 접안 준비가 끝날 때까지 대기합니다. 입항에서
          접안까지 30분, 검수 준비 30분을 가정했습니다.
        </p>
        <p>
          번호와 봉인을 건별 대조하는 검수는 4단계, 표식 재확인은 5단계로 설정했습니다. 담당 {j.units}
          건을 시간당 40건씩 대조해 기본 {j.estimate}분을 예상합니다. 표식 재확인을 선택하면 30분을
          더합니다. 처리 속도와 물량은 해커톤 가정입니다. 이 가상 단계는 업무 복잡도를 나타냅니다.
        </p>
        <p>
          {tick(now)}까지 고강도 검수 {j.checking}분을 실작업에 포함했습니다. 대기·휴게는 제외하며 작업과
          겹친 휴게는 교대자가 맡습니다. ‘인계 등’에는 준비 및 검수 종료 이후 정리 구간이 포함됩니다.
          20시 이후 합계 {duration(now)}입니다.
        </p>
      </details>
    </section>
  )
}
function NightAction() {
  const { data, save, go } = useBiz(),
    { j, event, calendar } = useNight()
  const { c } = j,
    actual = c.actual,
    clash = j.clash(c.slot)
  const messages = [
    [j.pending, '휴게 조정 요청을 검토하세요'],
    [!!actual?.end, '복귀까지 확인했습니다'],
    [!!actual, '교대 중입니다. 복귀를 확인하세요'],
    [j.missed, '예정한 휴게의 이행 기록이 없습니다'],
    [j.now >= j.at, '휴게 시작 기록을 확인하세요'],
    [!!clash, '검수와 휴게가 ' + clash + '분 겹칩니다'],
    [!c.seen, c.revision === 1 ? '배정 확인을 기다리고 있습니다' : '변경된 휴게를 전달했습니다'],
    [true, '휴게 시간에 교대 인원을 확인하세요'],
  ] as const
  const title = messages.find(([ok]) => ok)![1]
  const status = !!actual || (!clash && !j.missed && !j.pending && j.now < j.at)
  return (
    <section className={'wHero ' + (status ? 'wCalm' : '')}>
      <div className="wHeroBody">
        <div className="wHeroIntro">
          <span>
            <AlarmClock />
            {j.state}
          </span>
          김민수 · A조　{c.revision}차 배정
        </div>
        <h2>{title}</h2>
        <p>
          휴게 {pauseLabel('N', c.slot)}　·　{c.seen ? '근로자 확인 완료' : '근로자 확인 대기'}
          {actual?.end
            ? '　·　실제 ' + (actual.end - actual.start) + '분'
            : j.missed
              ? '　·　당사자 확인 후 대체 휴게 배정'
              : c.request && !j.pending
                ? '　·　조정 ' + c.request.state
                : ''}
        </p>
        {data.watch?.missedAt && <small>03시 미확인 이력 유지 · 이후 이행 여부 별도 확인</small>}
      </div>
      <div className="wHeroButtons">
        {j.pending ? (
          <>
            <b>
              {tick(j.at)} → {tick(j.target * 60)} 요청
            </b>
            <small>
              교대 가능 {j.free}명{' '}
              {j.availableNow ? ' · 반영 후 ' + (j.free - 1) + '명' : ' · 승인 불가'}
            </small>
            {j.clash(j.target) > 0 && (
              <small>변경 후에도 {j.clash(j.target)}분 겹쳐 교대 인계 필요</small>
            )}
            <div className="row">
              <button onClick={() => event('반려')}>반려</button>
              <button className="wGo" disabled={!j.availableNow} onClick={() => event('승인')}>
                <Check /> 휴게 조정 승인
              </button>
            </div>
          </>
        ) : (
          <>
            <button className="wGo" onClick={() => go('rest')}>
              <ArrowLeftRight /> 김민수 화면 보기
            </button>
            {j.now === 340 && c.slot === 6 && !actual ? (
              <button onClick={() => event('미확인 재현')}>03시 미확인 상황 보기</button>
            ) : (
              <button onClick={() => calendar()}>
                교대 근무표 확인 <ArrowRight />
              </button>
            )}
          </>
        )}
      </div>
      {j.missed && !j.pending && j.availableNow && (
        <button
          className="wGo"
          onClick={() =>
            save(
              { ...data, roster: change(data.roster ?? {}, day, myId, { kind: '변경', to: 8 }) },
              '대체 휴게를 배정했습니다.',
            )
          }
        >
          04시 대체 휴게 배정
        </button>
      )}
    </section>
  )
}
function Coverage() {
  const { data, go } = useBiz()
  const cur = job(data)
  const bins = slotsLoad(data.roster ?? {}, day)
  const pending = Object.entries(data.roster ?? {}).filter(
    ([k, r]) => k.startsWith(day + '_') && r.request?.state === '검토 중',
  )
  return (
    <section className="card wBox">
      <div className="flex wrap">
        <h2>
          <Coffee /> 교대 여력
        </h2>
        <button
          className="link"
          onClick={() => {
            focusRoster(day, myId)
            go('roster')
          }}
        >
          근무표 <ArrowRight />
        </button>
      </div>
      <p>
        <b>A조 17명</b>　1·2선석 각 6명　교대 지원 5명
      </p>
      <div className="wCover">
        {bins.slice(1).map((r) => (
          <div key={r.slot} className={cur.c.slot === r.slot ? 'wSelected' : ''}>
            <b>{tick(r.slot * 60)}</b>
            <div>
              {Array.from({ length: r.support }, (_, i) => (
                <i key={i} className={i < r.count ? 'used' : ''} />
              ))}
            </div>
            <span>
              여유 <b>{r.free}명</b>
            </span>
          </div>
        ))}
      </div>
      <small>
        채운 칸은 투입 예정, 빈 칸은 추가 교대 가능 인원입니다. 지원 인력의 자체 휴게를 제외했습니다.
      </small>
      <div className="wSubline">
        <b>12/21 조정 대기 {pending.length}건</b>
        {pending.map(([k, r]) => (
          <button
            key={k}
            className="link"
            onClick={() => {
              focusRoster(day, k.slice(11))
              go('roster')
            }}
          >
            {member(k.slice(11)).name} ·{' '}
            {pauseLabel(member(k.slice(11)).group === 'A' ? 'N' : 'D', r.request!.to)} 검토{' '}
            <ArrowRight />
          </button>
        ))}
        {!pending.length && (
          <span>김민수 · {cur.c.actual?.end ? '휴게 완료' : (cur.c.request?.state ?? '조정 전')}</span>
        )}
      </div>
    </section>
  )
}
function Aggregate() {
  const { data, save, go } = useBiz()
  const plan = spread(data.roster ?? {})
  const mean = periods.at(-1)?.mean,
    prior = periods.at(-2)?.mean
  const [preview, setPreview] = useState(false)
  if (!mean || !prior)
    return (
      <section className="card wBox">
        <h2>야간조 집계 비교 보류</h2>
        <p>두 기간 모두 동의한 참여자가 10명 이상이어야 합니다.</p>
      </section>
    )
  return (
    <section className="card wBox">
      <div className="flex wrap">
        <h2>
          <Users /> 야간조 피로와 다음 편성
        </h2>
        <small>가상 주간 집계 · A조</small>
      </div>
      <div className="wStats">
        <div>
          <small>평균 수면</small>
          <strong>{duration(mean.sleep)}</strong>
          <span>전주 대비 {mean.sleep - prior.sleep}분</span>
        </div>
        <div>
          <small>체감 피로 · 5점 기준</small>
          <strong>{mean.tired.toFixed(1)}점</strong>
          <span>
            전주 대비 {mean.tired > prior.tired ? '+' : ''}
            {(mean.tired - prior.tired).toFixed(1)}점
          </span>
        </div>
      </div>
      <div className="wChart">
        {periods.map((row) => (
          <div key={row.label}>
            <small>{row.label}</small>
            {row.mean ? (
              <>
                <span>
                  <i style={{ width: row.mean.tired * 20 + '%' }} />
                </span>
                <b>{row.mean.tired.toFixed(1)}</b>
                <small>{row.mean.n}명</small>
              </>
            ) : (
              <small className="wHidden">10명 미만 · 비공개</small>
            )}
          </div>
        ))}
      </div>
      <small>
        동의한 참여자별 주간 평균을 한 번씩 반영한 가상 집계입니다. 주마다 표본이 달라 개인 변화나 원인을
        알 수 없습니다.
      </small>
      <div className="wSubline">
        <h3>12/22 두 번째 야간 근무 · {reviewSignal(prior, mean)}</h3>
        <p>
          {plan.changes.length
            ? '심야 휴게가 몰립니다. 01~04시 교대 여력을 늘릴 수 있도록 휴게를 나누고 변경할 시간대에 예비 1명을 남깁니다.'
            : '변경 가능한 추가 분산 대상이 없습니다. 확정·요청 이력을 유지합니다.'}
        </p>
        {plan.changes.length > 0 && (
          <button className="outline" onClick={() => setPreview(!preview)}>
            {preview ? '미리보기 닫기' : '다음 야간 분산안 비교'} <ArrowRight />
          </button>
        )}
        {preview && plan.changes.length > 0 && (
          <>
            <div className="wPlan">
              {plan.after.map((r, i) => (
                <div key={r.slot}>
                  <small>{tick(r.slot * 60)}</small>
                  <b>
                    {plan.before[i].count} → {r.count}명
                  </b>
                  <span>지원 {r.support}명</span>
                </div>
              ))}
            </div>
            <small>12/23 새벽 · 선석 휴게 인원 변경 전 → 후</small>
            <p>
              {plan.changes
                .map((d) => d.name + ' ' + tick(d.slot * 60) + ' → ' + tick(d.to * 60))
                .join(' · ')}
            </p>
            <small>
              자정의 교대 여유는 {plan.after[0].free}명입니다. 휴게가 늦어지는 경우와 추가 휴게를
              검토하고 당사자와 협의하세요. 표에 반영하면 다시 확인을 받습니다.
            </small>
            <button
              className="primary"
              onClick={() => {
                save({ ...data, roster: plan.proposed }, '다음 야간 근무표에 휴게 시간을 반영했습니다.')
                setPreview(false)
              }}
            >
              {plan.changes.length}명 휴게 반영
            </button>
          </>
        )}
        <button
          className="link"
          onClick={() => {
            focusRoster(nextNight, myId)
            go('roster')
          }}
        >
          12/22 근무표 보기 <ArrowRight />
        </button>
      </div>
    </section>
  )
}
function CrewList() {
  const { data, go } = useBiz()
  const crew = ledger(data),
    count = crew.filter((r) => r.done).length
  const missing = crew.filter((r) => r.state === '이행 미확인').length
  return (
    <section className="card wBox">
      <div className="flex wrap">
        <h2>
          <Clock3 /> 야간조 휴게 확인표
        </h2>
        <button
          className="outline"
          onClick={() => saveCSV('A조_휴게일지_20261221_가상', ledgerCsv(data))}
        >
          휴게일지 CSV
        </button>
      </div>
      <div className="wStats">
        <div>
          <small>이행 기록 · 17명 기준</small>
          <strong>{count}명</strong>
        </div>
        <div>
          <small>종료 시각이 지난 미확인</small>
          <strong>{missing}명</strong>
        </div>
      </div>
      <small>
        김민수는 직접 시연하고, 다른 16명은 원래 배정에 대한 가상 인계 기록을 대조합니다. 기록이 없으면
        이행을 확정하지 않습니다.
      </small>
      <div className="wCrew">
        {crew.map((p) => {
          const state = p.state
          return (
            <button
              key={p.id}
              onClick={() => {
                focusRoster(day, p.id)
                go('roster')
              }}
            >
              <b>{p.name}</b>
              <span>
                {p.location} · {tick(p.start)}
              </span>
              <em className={state.includes('미확인') || state.includes('겹침') ? 'needs' : ''}>
                {state}
              </em>
            </button>
          )
        })}
      </div>
    </section>
  )
}
export function Watch() {
  const { data, save, go } = useBiz(),
    { j, calendar } = useNight()
  const [tab, setTab] = useState(0)
  const [signal, setSignal] = useState('02시 날씨 확인 중')
  const group = periods.at(-1)?.mean
  return (
    <div className="wBoard">
      <div className="flex wrap">
        <div>
          <small className="wEyebrow">12월 21일 야간 · 20시 – 익일 08시</small>
          <h1>
            휴게 관제 <span>12/22　{tick(j.now)}</span>
          </h1>
        </div>
        <div className="row wrap">
          <button className="outline" onClick={() => calendar()}>
            <CalendarDays /> 근무표
          </button>
          <button
            className="outline"
            disabled={!available(data.roster ?? {}, day, who, 6)}
            onClick={() => {
              save(resetNight(data), '야간 시연과 분산안을 초기화했습니다.')
              setTab(0)
            }}
          >
            <RotateCcw /> 야간 시연 초기화
          </button>
        </div>
      </div>
      <NightAction />
      <div className="wStrip">
        <div className="wNav" role="group" aria-label="휴게 관제 보기">
          {['현장과 교대', '선박·날씨', '17명 휴게표', '편성 개선'].map((t, i) => (
            <button key={t} aria-pressed={tab === i} onClick={() => setTab(i)}>
              {t}
            </button>
          ))}
        </div>
        {group && (
          <button className="wSummary" onClick={() => setTab(3)}>
            <span>주간 집계 {group.n}명</span> 수면 {duration(group.sleep)}　피로 {group.tired} / 5{' '}
            <ArrowRight />
          </button>
        )}
      </div>
      <div className="wPair" hidden={tab !== 0}>
        <Timeline signal={signal} />
        <Coverage />
      </div>
      <div hidden={tab !== 1}>
        <WatchFeed onSignal={setSignal} />
      </div>
      {tab === 2 && <CrewList />}
      {tab === 3 && <Aggregate />}
      {tab === 0 && (
        <>
          <Aggregate />
          <button className="link" onClick={() => setTab(1)}>
            광양항 공개 선석표와 날씨 확인 <ArrowRight />
          </button>
        </>
      )}
      <details className="card wBox">
        <summary>
          <CircleHelp size={16} /> 시연 기준과 사고 예방 근거
        </summary>
        <p>
          <MoonStar /> 12월 가상 근무표입니다. 업무 지연과 배정 충돌을 살피는 예시이며, 휴게 전부나 실제
          근무 적합성을 판단하지 않습니다. 충돌 시 지원 자격·이동 시간·현장 상황을 직접 확인하세요.
        </p>
        <p>
          <FileCheck /> 미국 NTSB는 어선 Eileen Rita 좌초의 추정 원인으로 누적 수면 부족과 낮은 수면의
          질로 피로해진 선장이 운항 중 잠든 점을 들었습니다. 항만 검수와는 다른 직무이며 서비스의 사고
          감소 효과를 뜻하지 않습니다.{' '}
          <a
            href="https://www.ntsb.gov/investigations/AccidentReports/Reports/MIR2607.pdf"
            target="_blank"
            rel="noreferrer"
          >
            조사 보고서 8쪽 ↗
          </a>
        </p>
        <p>
          NIOSH는 교대 근무 중 휴게를 업무와 함께 편성하고 대체 인력을 마련하도록 권합니다.{' '}
          <a
            href="https://www.cdc.gov/niosh/work-hour-training-for-nurses/longhours/mod5/10.html"
            target="_blank"
            rel="noreferrer"
          >
            휴게 계획 자료 ↗
          </a>
        </p>
        <p>
          <LockKeyhole /> 가상 건강 집계와 개별 업무 배정을 분리했습니다. 역할 전환은 동일 브라우저
          시연용이며 인증 기능이 없습니다. 실제 개인정보를 입력하지 마세요.
        </p>
        <button className="link" onClick={() => go('home')}>
          이전 4·5월 월간 분석 보기 <ArrowRight />
        </button>
      </details>
    </div>
  )
}
