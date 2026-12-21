import { useState } from 'react'
import {
  ArrowLeftRight,
  CalendarDays,
  Check,
  CircleCheck,
  Coffee,
  Fingerprint,
  LockKeyhole,
  MoonStar,
  ShieldCheck,
} from 'lucide-react'
import { useBiz } from './ui.tsx'
import { duration } from './model.ts'
import { useNight } from './Watch.tsx'
import { Preflight } from './Preflight.tsx'
import { sampleRest, tick, weekly, who, type NightSleep } from './watch.ts'
import { available, myId, pauseLabel, referenceDay } from './roster.ts'

// 수면과 체감 응답은 이 탭에서 시연하는 동안만 유지한다.
let privateExample = { ...sampleRest }
function Diary() {
  const [entry, set] = useState(privateExample)
  const setEntry = (patch: Partial<NightSleep>) => {
    privateExample = { ...entry, ...patch }
    set(privateExample)
  }
  const [check, open] = useState(false)
  const w = weekly(entry),
    invalid = entry.mode === 'period' && w.today === null
  const prompt = (w.today !== null && w.today < 420) || w.mean < 420 || (entry.rating ?? 0) >= 4
  return (
    <section className="card wBox">
      <div className="flex wrap">
        <h2>
          <MoonStar /> 내 수면과 피로
        </h2>
        <small>
          <LockKeyhole size={14} /> 나만 보기
        </small>
      </div>
      <div className="wStats">
        <div>
          <small>근무 시작 전 24시간</small>
          <strong>{w.today === null ? '미기록' : duration(w.today)}</strong>
        </div>
        <div>
          <small>최근 {w.count}일 기록 평균</small>
          <strong>{duration(w.mean)}</strong>
        </div>
      </div>
      <div className="wSleepBars">
        {w.days.map((d, i) => (
          <div key={i}>
            <span>{d === null ? '—' : Math.floor(d / 60) + ':' + String(d % 60).padStart(2, '0')}</span>
            <div>
              <i
                style={{ height: ((d ?? 0) / Math.max(540, ...w.days.map((h) => h ?? 0))) * 100 + '%' }}
              />
            </div>
            <small>{i === 6 ? '오늘' : 15 + i + '일'}</small>
          </div>
        ))}
      </div>
      <details>
        <summary>12월 21일 수면 수정</summary>
        <p>전날 20시부터 오늘 20시까지 한 구간을 기록합니다.</p>
        <div className="wRadios">
          {(['period', 'none', 'blank'] as const).map((mode, i) => (
            <button key={mode} aria-pressed={entry.mode === mode} onClick={() => setEntry({ mode })}>
              {['시각 입력', '못 잤어요', '미기록'][i]}
            </button>
          ))}
        </div>
        {entry.mode === 'period' && (
          <div className="wInputs">
            {(['from', 'until'] as const).map((s, i) => (
              <label key={s}>
                {i ? '깬 시각' : '잠든 시각'}
                <input
                  type="time"
                  value={entry[s]}
                  onChange={(e) => setEntry({ [s]: e.target.value })}
                />
              </label>
            ))}
          </div>
        )}
        {invalid && <p role="alert">시작과 끝을 확인하세요. 잘못된 시간은 평균에서 제외합니다.</p>}
        <button className="link" onClick={() => setEntry(sampleRest)}>
          개인 예시 복원
        </button>
      </details>
      <div className="wSubline">
        <h3>지금 얼마나 피곤한가요?</h3>
        <div className="wRadios">
          {[1, 2, 3, 4, 5].map((r) => (
            <button
              key={r}
              aria-pressed={entry.rating === r}
              onClick={() => setEntry({ rating: entry.rating === r ? null : r })}
            >
              {r}
            </button>
          ))}
        </div>
        <div className="flex">
          <small>가뿐함</small>
          <small>선택 응답 · 다시 누르면 해제</small>
          <small>매우 피곤함</small>
        </div>
        {prompt && (
          <p className="wHint">
            수면 시간과 지금 느끼는 피로를 살펴보세요. 집중하기 어렵다면 작업을 멈추고 현장 담당자와
            교대나 휴게를 상의하세요.
          </p>
        )}
        <button className="outline" onClick={() => open(true)}>
          <Fingerprint /> 몸 상태 7문항 점검
        </button>
        {check && <Preflight close={() => open(false)} />}
      </div>
      <div className="wSubline">
        <h3>다음 야간 전 수면 계획</h3>
        <p>
          12/22 08시 퇴근 후 이동과 준비에 90분을 두면 <b>09:30–16:30</b>에 7시간을 계획할 수 있어요.
          다음 출근은 20시입니다.
        </p>
        <small>
          18~60세 가상 인물의 계획 예시입니다. 의료 상담이나 근무 가능 판정으로 사용할 수 없습니다.{' '}
          <a href="https://www.cdc.gov/sleep/about/index.html" target="_blank" rel="noreferrer">
            CDC 수면 자료 ↗
          </a>
        </small>
        <small>
          <ShieldCheck size={15} /> 몸 상태 점검은 닫으면 사라집니다. 이 카드의 수면·체감 기록은
          새로고침하면 가상 예시로 돌아갑니다.
        </small>
      </div>
    </section>
  )
}
export function Rest() {
  const { go, data } = useBiz(),
    { j, event, calendar } = useNight(),
    { c } = j
  const actual = c.actual
  const canStart = !!c.seen && available(data.roster ?? {}, referenceDay, who, c.slot)
  const complicated = c.slot !== 8 && j.clash(c.slot) > 0 && !actual
  return (
    <main className="personal rMine">
      <header className="mineNav">
        <div className="flex">
          <b>쉼표</b>
          <button onClick={() => go('watch')}>
            <ArrowLeftRight /> 관리자 시연
          </button>
        </div>
      </header>
      <div className="rMineBody wMine">
        <div className="flex wrap">
          <div>
            <small>12월 21일 야간 · A조 · 가상 근무</small>
            <h1>김민수 님의 야간 근무</h1>
          </div>
          <button className="outline" onClick={() => calendar(referenceDay, myId, true)}>
            <CalendarDays /> 내 근무표
          </button>
        </div>
        <section className="wPersonal">
          <div className="flex wrap">
            <span>20:00 – 익일 08:00</span>
            <b>12/22 {tick(j.now)}</b>
          </div>
          <p>가상해운04호 · 1선석 · 번호와 봉인 대조</p>
          <h2>
            <Coffee /> {pauseLabel('N', c.slot)}
          </h2>
          <div className="flex wrap">
            <span>
              {c.revision}차 배정 · {c.seen ? '확인 완료' : '확인 필요'}
            </span>
            {!c.seen && (
              <button className="wGo" onClick={() => event('확인')}>
                <Check /> 배정 확인
              </button>
            )}
          </div>
        </section>
        <section className="card wBox">
          <h2>
            {actual?.end ? (
              <>
                <CircleCheck /> 휴게 이행을 기록했어요
              </>
            ) : actual ? (
              '교대 후 쉬고 있어요'
            ) : j.pending ? (
              '휴게 조정을 요청했어요'
            ) : j.missed ? (
              '휴게 기록을 확인해 주세요'
            ) : j.clash(c.slot) ? (
              '검수와 휴게가 겹쳐요'
            ) : c.request?.state === '승인' ? (
              '휴게 변경이 승인됐어요'
            ) : (
              '휴게를 확인하세요'
            )}
          </h2>
          <p>
            실작업 {duration(j.work)} · 대기 {j.standby}분 · 작업 강도{' '}
            {data.watch?.recheck ? '5단계 예상' : '4단계'}
            <br />
            {j.now < j.finish ? '검수 종료 예상' : '검수 종료'} {tick(j.finish)}
            {!actual && j.clash(c.slot) > 0 ? ' · 휴게와 ' + j.clash(c.slot) + '분 겹침' : ''}
          </p>
          {actual?.end ? (
            <p>
              익일 {tick(actual.start)}–{tick(actual.end)} · {actual.end - actual.start}분 휴게 후 복귀
            </p>
          ) : actual ? (
            <button className="primary" onClick={() => event('복귀 확인')}>
              복귀 확인 · {tick(actual.start + 60)}
            </button>
          ) : j.pending ? (
            <>
              <p>{pauseLabel('N', j.target)} 요청 중 · 승인 전에는 원래 휴게가 유지됩니다.</p>
              <button className="primary" onClick={() => go('watch')}>
                관리자 시연으로 이동
              </button>
              <button className="link" onClick={() => event('철회')}>
                요청 철회
              </button>
            </>
          ) : (
            <>
              {c.request && c.request.state !== '승인' && <small>최근 요청 · {c.request.state}</small>}
              {c.slot !== 8 && (
                <button
                  className={complicated || j.missed ? 'primary' : 'outline'}
                  onClick={() => event('요청')}
                  disabled={!j.availableNow}
                >
                  04시 조정 요청
                </button>
              )}
              {c.slot !== 8 && !j.availableNow && (
                <small>04시 교대 여력이 없습니다. 다른 시간 또는 현장 지원을 확인하세요.</small>
              )}
              {j.now <= j.at && (
                <>
                  <button
                    className={complicated ? 'outline' : 'primary'}
                    disabled={!canStart}
                    onClick={() => event('휴게 시작')}
                  >
                    휴게 시작 · {tick(j.at)}
                  </button>
                  <small>
                    {!c.seen ? '배정 확인 후 시작할 수 있습니다. ' : ''}시연 시계는 해당 시각으로
                    이동합니다. 교대자에게 인계한 후에만 기록하세요.
                  </small>
                </>
              )}
            </>
          )}
          <small>관리자에게는 배정 확인, 희망 시간과 이행 기록만 전달됩니다.</small>
        </section>
        <Diary />
        <button className="link" onClick={() => calendar(referenceDay, myId, true)}>
          다른 휴게 시간 선택 · 전체 근무표
        </button>
      </div>
    </main>
  )
}
