import { groups, duty, isSupport } from './rotation.ts'
import { members } from './roster.ts'
import { useState, type ReactNode } from 'react'
import { ArrowRight, ArrowLeft, Download, Ship, ClipboardCheck, Check, CheckCircle2 } from 'lucide-react'
import { shiftStudy as data } from './shiftStudy.ts'
import { useBiz, type Page } from './ui.tsx'
import './managerGuide.css'
const chapters = [
  '3조 2교대',
  '자료 구분',
  '주야간 비교',
  '집중 시간',
  '교대 기록',
  '작업 부담',
  '휴게 공백',
  '피로 변화',
  '편성 개선',
]
const link = 'https://ionholic.github.io/team7-hackathon/'
function PageLink({ page, children }: { page: Page; children: ReactNode }) {
  const { go, changeMonth } = useBiz()
  return (
    <a
      className="mgJump"
      href={link + '#' + page}
      onClick={(e) => {
        if (!e.metaKey && !e.ctrlKey) {
          e.preventDefault()
          if (page === 'analysis') changeMonth(4)
          go(page)
        }
      }}
    >
      {children}
      <ArrowRight size={16} />
    </a>
  )
}
function Chapter({
  n,
  title,
  lead,
  children,
  action,
  tip,
}: {
  n: number
  title: string
  lead: string
  children: ReactNode
  action: ReactNode
  tip: ReactNode
}) {
  return (
    <article id={'guide-' + n} className="mgPage">
      <div className="mgMeta">
        <b>쉼표 비즈　/　관리자 매뉴얼</b>
        <span>
          {n === 1 ? '자료 안내' : n === 4 ? '공개 일정 예시' : '가상 사례'}　·　0{n} / 0
          {chapters.length}
        </span>
      </div>
      <header>
        <small>
          {'0' + n}　{chapters[n - 1]}
        </small>
        <h2>{title}</h2>
        <p>{lead}</p>
      </header>
      <div className="mgBody">{children}</div>
      <div className="mgAction">
        <div>{tip}</div>
        {action}
      </div>
    </article>
  )
}
function BerthChart({ night = false }: { night?: boolean }) {
  const hours = night ? [8, 3, 0] : [11, 8, 6],
    offset = night ? [0, 8, 0] : [0, 1, 5]
  return (
    <div className={'mgChart ' + (night ? 'mgBlue' : '')}>
      <div>
        <b>{night ? '야간　19–06시' : '주간　07–18시'}</b>
        <strong>{night ? '보통' : '높음'}</strong>
      </div>
      {hours.map((h, i) => (
        <div className="mgShip" key={i}>
          <span>{'ABC'[i]}선</span>
          <div>
            {!!h && (
              <i style={{ width: (h / 11) * 100 + '%', marginLeft: (offset[i] / 11) * 100 + '%' }} />
            )}
          </div>
          <span>{h ? h + '시간' : '–'}</span>
        </div>
      ))}
      <div className="mgResult">
        {night ? '11' : '25'}시간 ÷ 11시간 <b>평균 {night ? '1.0' : '2.3'}척</b>
      </div>
    </div>
  )
}
function Rate({
  label,
  a,
  b,
  accent = false,
}: {
  label: string
  a: number
  b: number
  accent?: boolean
}) {
  return (
    <div className="mgRate">
      <span>{label}</span>
      <span>
        {a}/{b}건
      </span>
      <div>
        <i style={{ width: (a / b) * 100 + '%', background: accent ? '#d9602b' : '#18877e' }} />
      </div>
      <b>{Number(((a / b) * 100).toFixed(1))}%</b>
    </div>
  )
}
function Checklist() {
  const items = [
    '선박이 몰리는 시간과 기상 확인 구간을 찾았습니다.',
    '호출을 대신 받을 사람과 시간을 확인했습니다.',
    '인계와 복귀 시각 또는 미실시 사유를 확인했습니다.',
  ]
  const [done, set] = useState<boolean[]>([])
  return (
    <div className="mgList">
      {items.map((text, i) => (
        <label key={text}>
          <input
            type="checkbox"
            checked={!!done[i]}
            onChange={(e) => {
              const v = [...done]
              v[i] = e.target.checked
              set(v)
            }}
          />
          <span>
            <Check size={16} />
          </span>
          {text}
        </label>
      ))}
      <small aria-live="polite">
        연습용 확인표 · {done.filter(Boolean).length} / 3 · 근무표에 저장되지 않습니다.
      </small>
    </div>
  )
}
export function ManagerGuide() {
  const { go } = useBiz()
  const [index, select] = useState(() =>
    Number.isInteger(history.state?.guidePage) &&
    history.state.guidePage >= 0 &&
    history.state.guidePage < chapters.length
      ? Number(history.state.guidePage)
      : 0,
  )
  const open = (i: number) => {
    try {
      history.replaceState({ ...history.state, guidePage: i }, '')
    } catch {
      /* 오프라인 파일 열람 */
    }
    select(i)
    window.scrollTo(0, 0)
  }
  const r = data.responses
  return (
    <div className="mg">
      <div className="mgTop">
        <h1>관리자 매뉴얼</h1>
        <div className="row wrap">
          <button className="outline" onClick={() => go('port')}>
            <Ship /> 선박 현황
          </button>
          <a href="./manager-guide.pdf" download="쉼표비즈_관리자_매뉴얼.pdf" className="primary">
            <Download size={16} /> PDF 저장
          </a>
        </div>
      </div>
      <details className="mgVideos">
        <summary>
          영상 자료 보기 <span>3조 2교대 관리자 해설과 전체 시연</span>
        </summary>
        <div className="mgVideoContent">
          <video
            controls
            preload="metadata"
            poster="./videos/assets/manager.jpg?v=3crew"
            aria-label="관리자 해설 영상"
          >
            <source src="./videos/manager.mp4?v=3crew" type="video/mp4" />
            <track kind="captions" src="./videos/manager.vtt?v=3crew" srcLang="ko" label="한국어" />이
            브라우저에서 영상을 재생할 수 없습니다.
          </video>
          <div>
            <h2>3조 2교대 근무표와 야간 업무 조정</h2>
            <p>
              주 5일 순환과 화요일 지원조를 확인한 뒤, 무전 인수와 검수 분담을 비교합니다. 약 2분 ·
              한국어 자막 제공
            </p>
            <a href="./videos/" target="_blank" rel="noreferrer">
              발표용 요약 영상 보기 ↗
            </a>
            <a href="./videos/#manager" target="_blank" rel="noreferrer">
              관리자 영상과 대본 보기 ↗
            </a>
            <a href="./videos/#full" target="_blank" rel="noreferrer">
              전체 시연 영상 보기 ↗
            </a>
          </div>
        </div>
      </details>
      <div className="mgTabs">
        {chapters.map((c, i) => (
          <button key={c} aria-pressed={i === index} onClick={() => open(i)}>
            {i + 1}. {c}
          </button>
        ))}
      </div>
      <div className={'mgSheets mgShow' + (index + 1)}>
        <Chapter
          n={1}
          title="3조 2교대 근무표, 화요일에는 누가 지원할까요?"
          lead="주간은 07:00~18:00, 야간은 19:00~익일 06:00입니다. 각 조는 월요일부터 일요일까지 출근일 기준으로 5일 일하고 2일 쉽니다."
          action={<PageLink page="roster">교대 근무표 열기</PageLink>}
          tip={
            <>
              <b>12월 22일 화요일</b>　A조는 야간, B조는 주간, C조는 주간 지원입니다. A조의 23일 새벽
              휴게는 22일 야간에서 확인하세요.
            </>
          }
        >
          <div className="mgRotation">
            <table>
              <caption>2026년 12월 21~27일 · 3주 순환 중 한 주 예시</caption>
              <thead>
                <tr>
                  <th scope="col">근무조</th>
                  {Array.from('월화수목금토일', (day, i) => (
                    <th key={day} scope="col">
                      {21 + i} {day}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g}>
                    <th scope="row">
                      {g}조 <small>{members(g).length}명</small>
                    </th>
                    {Array.from({ length: 7 }, (_, i) => {
                      const d = '2026-12-' + (21 + i)
                      const k = isSupport(d, g) ? 'S' : duty(d, g)
                      return (
                        <td key={d} data-kind={k}>
                          {{ D: '주', N: '야', S: '지', OFF: '휴' }[k]}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              <b>주</b> 주간　 <b>야</b> 야간　 <b>지</b> 주간 지원　 <b>휴</b> 휴무
            </p>
            <p>
              화요일에는 한 조가 주간 지원을 맡습니다. 지원도 근무일에 포함해 3주 동안 조별로 주간 8회,
              야간 7회, 휴무 6일이 됩니다. 이 순환 순서는 시연용 가정입니다.
            </p>
            <p>
              교대당 11시간에는 휴게와 대기가 포함됩니다. 교대 사이 06~07시와 18~19시는 제외합니다.{' '}
              <a href={link + 'simulator.html'} target="_blank" rel="noreferrer">
                근무 시뮬레이터
              </a>
              에서 야간 예보는 퇴근일을 선택하세요.
            </p>
          </div>
        </Chapter>
        <Chapter
          n={2}
          title="오늘 근무를 준비할 때, 어디부터 볼까요?"
          lead="처음 맡은 야간반장 이지현은 오늘의 접안 계획부터 엽니다. 교대 연습과 월간 분석에는 서로 다른 예시 자료를 씁니다."
          action={<PageLink page="port">선박 현황 열기</PageLink>}
          tip={
            <>
              <b>오늘의 순서</b>　집중 시간 확인 → 휴게 편성 보기 → 지원 배정과 수신 → 인계·복귀 기록 →
              부족한 시간 확인
            </>
          }
        >
          <div className="mgMap">
            <div>
              <strong>공개 조회</strong>
              <b>07–18시 / 19–06시</b>
              <p>
                KIT 컨테이너 터미널의 접안·출항 예정과 상태를 봅니다. 기상청 광양시 관측과 부두 인근
                예보를 구분하세요.
              </p>
              <PageLink page="port">선박 현황</PageLink>
            </div>
            <div>
              <strong>제품부두 사례</strong>
              <b>19시–익일 06시 · 61일</b>
              <p>
                2025년 4~5월 실제 입항 신고 시각을 2026년 가상 근무에 적용합니다. 검수·대기·교대는
                가정입니다.
              </p>
              <PageLink page="flow">입항 변동과 근무</PageLink>
            </div>
            <div>
              <strong>배정 연습</strong>
              <b>가상 선박 2척 · 야간</b>
              <p>
                교대자 부재를 가정합니다. 김민수가 휴게 지원을 요청하고 반장이 인계와 복귀를 확인합니다.
              </p>
              <PageLink page="lab">야간 교대 실습</PageLink>
            </div>
            <div>
              <strong>월간 분석</strong>
              <b>가상 50명 · 4월 야간 180건</b>
              <p>
                업무 강도별로 피로 변화와 휴게 누락을 비교합니다. 공개 일정과 이번 연습 결과는 합산하지
                않습니다.
              </p>
              <PageLink page="analysis">피로·휴게 분석</PageLink>
            </div>
          </div>
        </Chapter>
        <Chapter
          n={3}
          title="어느 조에 지원 인력이 더 필요할까요?"
          lead="광양항의 이지현 반장은 먼저 선박이 겹치는 시간을 봅니다. 같은 11시간 근무라도 동시에 맡는 배가 다릅니다."
          tip={
            <>
              <b>선박 현황</b>에서 날짜와 근무조를 선택하세요. 막대가 높은 시간대에 쉴 사람과 호출을 받을
              사람을 확인합니다.
            </>
          }
          action={<PageLink page="port">입출항 조회</PageLink>}
        >
          <div className="mgTwo">
            <BerthChart />
            <BerthChart night />
          </div>
          <div className="mgNote">
            <b>주간에 먼저 지원을 검토합니다.</b> 세 선박의 접안 시간을 합하면 25시간입니다. 한 사람이
            일한 시간과는 다릅니다.
          </div>
          <p className="mgFine">
            평균 동시 접안이 2척 이상이면 높음, 1척 이상 2척 미만이면 보통입니다. 물량이 모두 확인되면
            시간당 90개 초과는 높음, 50개 초과는 최소 보통입니다. 그림은 물량 미확정 예시입니다. 조회
            화면의 주황 점은 기상 확인 시간입니다. 0.96척이면 1척 미만입니다.
          </p>
        </Chapter>

        <Chapter
          n={4}
          title="같은 3척이라도, 다섯 시간 겹치는 구간부터"
          lead="12월 22일 야간에는 20~21시와 23~04시의 평균 동시 접안이 모두 3척입니다. 그중 00~04시는 저시정 예보까지 겹칩니다."
          tip={
            <>
              <b>‘야간 → 휴게 편성 보기’</b>를 누르세요. 집중 시간이나 기상 확인 구간과 휴게가 겹치는
              가상 검수원부터 확인합니다.
            </>
          }
          action={<PageLink page="port">시간대 비교하기</PageLink>}
        >
          <div className="mgNight">
            <div className="mgChartTitle">
              <b>12월 22일 19시 → 23일 06시</b>
              <span>주황 점은 기상 확인 구간</span>
            </div>
            <div className="mgHours">
              {[2, 3, 2, 2.5, 3, 3, 3, 3, 3, 2, 2].map((v, i) => (
                <div key={i}>
                  <span>{i >= 5 && i <= 8 ? '●' : ''}</span>
                  <div>
                    <i style={{ height: (v / 3) * 100 + '%' }} data-focus={i >= 4 && i < 9}>
                      {v || ''}
                    </i>
                  </div>
                  <small>{String((19 + i) % 24).padStart(2, '0')}시</small>
                </div>
              ))}
            </div>
            <div className="mgNightKey">
              <b>23:00–04:00　5시간</b>
              <span>20:00–21:00　1시간</span>
            </div>
          </div>
          <p className="mgFine">
            2026년 12월 22일 08:52 수집한{' '}
            <a
              href="https://info.kitl.com/jsp/T01/sunsuk.jsp?mainType=T01&amp;subType=01"
              target="_blank"
              rel="noreferrer"
            >
              KIT 선석표
            </a>
            와 당시{' '}
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Open-Meteo 예보
            </a>
            를 재구성했습니다. 숫자는 시간당 평균 접안 척수입니다. 현재 조회 결과는 바뀔 수 있습니다.
          </p>
          <div className="mgNote">
            <b>저시정은 현장 확인 신호입니다.</b>　‘시간별 접안·날씨 보기’에서 확인하세요. 표식을 다시
            대조했거나 검수가 길어진 경우에 해당 작업의 기록을 조정합니다.
          </div>
        </Chapter>
        <Chapter
          n={5}
          title="한 시간 배정했는데 45분만 쉬었다면"
          lead="‘휴게 편성 보기’에서 열린 가상 근무표로 연습합니다. 예시 휴게는 익일 02~03시입니다. 다른 시간이 선택됐다면 해당 한 시간 안에서 입력하세요."
          tip={
            <>
              <b>15분 부족</b>　남은 시간을 현장과 다시 조율하세요. ‘조회 화면에서 조치 결과 보기’로
              돌아가 기록 건수와 부족 시간을 확인합니다.
            </>
          }
          action={<PageLink page="port">조회부터 시작</PageLink>}
        >
          <div className="mgProcedure">
            <div>
              <b>1　지원 배정</b>
              <p>
                휴게 대상과 호출 지원자를 선택합니다. 응답·자격·도착 가능 여부를 확인한 뒤 배정합니다.
              </p>
            </div>
            <div>
              <b>2　배정 수신</b>
              <p>
                ‘근로자 배정 확인하기 → 배정 확인 → 관리자 시연’을 누릅니다. 같은 브라우저에서
                연습합니다.
              </p>
            </div>
            <div>
              <b>3　인계·복귀 저장</b>
              <p>
                02:15에 인계하고 03:00에 복귀했다면 두 시각을 입력합니다. 수신만으로 휴게가 기록되지는
                않습니다.
              </p>
            </div>
          </div>
          <div className="mgTimeCompare">
            <span>예정 60분</span>
            <div>
              <b>인계 전 15분</b>
              <strong>기록상 휴게 45분</strong>
            </div>
            <span className="mgTransfer">
              <span>02:00</span>
              <b>02:15</b>
              <span>03:00</span>
            </span>
          </div>
          <p className="mgFine">
            응답이 없으면 지원을 확정하지 마세요. 쉬지 못한 사실을 확인한 경우에만 ‘휴게 미실시 기록’에서
            사유를 골라 0분을 기록합니다. 확인 전은 미확인입니다.
          </p>
        </Chapter>
        <Chapter
          n={6}
          title="비가 오면 어떤 일이 늘어날까요?"
          lead="검수원 김민수는 젖은 표식을 다시 대조했습니다. 관리자는 추가 검수 시간과 작업 난이도 중 무엇이 달라졌는지 기록합니다."
          tip={
            <>
              <b>입항만 늦어졌다면</b> 작업 부담은 29점·시간 그대로입니다. 늘어난 호출 대기와 늦어진
              퇴근은 별도로 확인합니다.
            </>
          }
          action={<PageLink page="intensity">작업 강도 근거</PageLink>}
        >
          <div className="mgPicture">
            <img
              src="./port-check.png"
              alt="맑을 때 컨테이너 봉인을 확인하고 비가 올 때 젖은 표식을 다시 읽는 검수원"
            />
            <div className="mgFacts">
              <b>작업 부담 = 작업별 시간 × 강도의 합</b>
              {[
                ['예정대로 검수', '5시간 × 4점 + 3시간 × 3점', 29],
                ['30분 더 걸린 경우', '5.5시간 × 4점 + 3시간 × 3점', 31],
                ['같은 시간에 반복 대조', '5시간 × 5점 + 3시간 × 3점', 34],
              ].map(([t, f, v]) => (
                <div key={t}>
                  <strong>
                    {t}
                    <em>{v}점·시간</em>
                  </strong>
                  <span>{f}</span>
                </div>
              ))}
            </div>
          </div>
          <p className="mgFine">
            3점은 수량·외관, 4점은 개별 번호·봉인, 5점은 반복 대조입니다. 세 줄은 서로 다른 상황입니다.
            같은 추가 작업을 시간과 강도에 중복해 더하지 않습니다.
          </p>
          <div className="mgNote">
            <b>4월 야간 가상 비교</b>　맑은 날과 강풍·비·안개가 낀 날의 평균 작업 부담은 모두{' '}
            {data.weather[0].avgWork}점·시간입니다. 06시 이후에 퇴근한 근무는 각각{' '}
            {data.weather[0].delayed}/{data.weather[0].shifts}건, {data.weather[1].delayed}/
            {data.weather[1].shifts}건입니다.
          </div>
        </Chapter>
        <Chapter
          n={7}
          title="대기 3시간 30분, 왜 한 번도 못 쉬었을까요?"
          lead="두 선박으로 연습합니다. 첫 검수는 00시 30분에 끝나고 다음 검수는 04시입니다. 그 사이에도 김민수 혼자 무전에 응답해야 합니다."
          tip={
            <>
              <b>02:15 인계 → 03:00 복귀</b>라면 기록상 휴게는 45분입니다. 부족한 15분을 다시 조율하세요.
              기록이 없으면 미확인으로 둡니다.
            </>
          }
          action={<PageLink page="lab">교대 실습 열기</PageLink>}
        >
          <div className="mgPicture">
            <img
              src="./radio-break.png"
              alt="혼자 무전을 받는 김민수와 서민재에게 무전을 넘긴 뒤 쉬는 김민수"
            />
            <div className="mgSwap">
              <b>02시에 서민재가 호출을 맡습니다.</b>
              <div className="mgTrack">
                <span>김민수</span>
                <strong>서민재</strong>
                <span>김민수</span>
              </div>
              <div className="mgTimes">
                <span>00:30</span>
                <span>02:00</span>
                <span>03:00</span>
                <span>04:00</span>
              </div>
              <p>① ‘휴게 공백 → 변경 배정 전달’을 누릅니다.</p>
              <p>② 근로자 화면에서 배정을 확인하고 지원을 요청합니다.</p>
              <p>③ 반장이 자격과 도착을 확인해 지원을 확정합니다.</p>
            </div>
          </div>
          <p className="mgFine">
            4월 가상 휴게 누락 26건 중 {data.gapReasons[1].shifts}건은 교대 인력 공백,{' '}
            {data.gapReasons[0].shifts}건은 입항 변경 뒤 교대를 다시 맞추지 못한 상황으로 설정했습니다.
            근로자의 재수신 후 ‘현장 기록 보기’에서 입력합니다.
          </p>
        </Chapter>
        <Chapter
          n={8}
          title="피로가 크게 늘어난 근무를 셉니다"
          lead="한 근무의 퇴근 후 피로에서 출근 전 피로를 뺍니다. 1~5점 중 2점에서 4점으로 오르면 상승 1건입니다. 아래는 발표 비율에 맞춘 합성 응답입니다."
          tip={
            <>
              <b>스스로 점검하고, 관리자는 집단으로 봅니다.</b> 전후 응답이 없는 {data.shifts - r.pairs}
              건은 피로 비교에서 제외합니다. 휴게 누락은 전체 근무로 계산합니다.
            </>
          }
          action={<PageLink page="analysis">월간 통계 보기</PageLink>}
        >
          <div className="mgSample">
            <b>4월 야간 {data.workers}명</b>
            <span>근무 {data.shifts}건</span>
            <span>사전 점검 {r.preChecks}건</span>
            <span>반응 테스트 {r.reactionChecks}건</span>
            <span>전후 응답 {r.pairs}건</span>
          </div>
          <div className="mgTwo mgStat">
            <div>
              <h3>피로 2점 이상 상승</h3>
              {data.byIntensity.map((x, i) => (
                <Rate key={i} label={x.label} a={x.rises} b={x.pairs} accent={!i} />
              ))}
            </div>
            <div>
              <h3>예정 휴게 누락</h3>
              {data.byIntensity.map((x, i) => (
                <Rate key={i} label={x.label} a={x.missed} b={x.shifts} accent={!i} />
              ))}
            </div>
          </div>
          <p className="mgFine">
            높음과 보통은 배정 당시의 작업 강도입니다. 아래는 조건별 2점 이상 상승률입니다. 반응 테스트는
            전후 피로 응답까지 있는 111건을 비교합니다.
          </p>
          <div className="mgFactors">
            {data.observations.map((o, i) => (
              <div key={o.label}>
                <b>{o.label}</b>
                {o.groups.map((g, j) => (
                  <span key={j}>
                    {i === 3 && !j ? '20% 이상 느림' : g.label} <strong>{g.rate}%</strong>
                    <small>
                      {g.rises}/{g.pairs}건
                    </small>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </Chapter>
        <Chapter
          n={9}
          title="다음 근무표에서 바꿀 한 가지"
          lead="이지현 반장은 고강도 야간에 휴게 누락이 더 잦은 것을 보고, 검수가 몰리는 시간에 호출을 맡을 지원자를 미리 지정합니다."
          tip={
            <>
              <b>해석 범위</b>　표본은 설계한 가상 근무입니다. 반복 참여와 미응답이 있어 원인이나 사고
              예방 효과를 확정할 수 없습니다. 주간 피로 자료도 없습니다.
            </>
          }
          action={<PageLink page="compare">편성안 비교</PageLink>}
        >
          <div className="mgTwo mgLast">
            <div>
              <h3>
                <ClipboardCheck /> 근무를 넘기기 전
              </h3>
              <Checklist />
            </div>
            <div>
              <h3>
                <CheckCircle2 /> 고강도 야간 휴게 누락
              </h3>
              <Rate label="4월" a={16} b={80} accent />
              <Rate label="5월" a={8} b={80} />
              <p>
                같은 기준으로 다시 셉니다. 20%에서 10%로 바뀌는 가상 예시입니다. 지원 조치의 효과는 실제
                운영에서 검증해야 합니다.
              </p>
            </div>
          </div>
          <div className="mgNote">
            <b>근무 전 점검은 선택입니다.</b> 회복감은 1~5점으로 답하고, 간이 반응 시간은 같은 기기에서
            본인의 평소 기록과 비교한다고 가정합니다. 개인 수면과 반응 기록은 관리자에게 제공하지
            않습니다.
          </div>
          <div className="mgRefs">
            <b>자료와 근거</b>
            <PageLink page="analysis">4월 동일 참여자 {data.paired.people}명 비교</PageLink>
            <a
              href="https://github.com/ionholic/team7-hackathon/blob/main/docs/shift-study.md"
              target="_blank"
              rel="noreferrer"
            >
              가상 표본·계산식
            </a>
            <a
              href="https://www.porttaranaki.co.nz/news/new-app-puts-focus-on-fatigue"
              target="_blank"
              rel="noreferrer"
            >
              타라나키항의 자율 참여
            </a>
            <a
              href="https://www.cdc.gov/niosh/learning/safetyculturehc/module-2/9.html"
              target="_blank"
              rel="noreferrer"
            >
              NIOSH 교대근무와 피로
            </a>
            <PageLink page="lab">선박·날씨 조건 실습</PageLink>
          </div>
        </Chapter>
      </div>
      <div className="mgBottom">
        <button className="outline" disabled={!index} onClick={() => open(index - 1)}>
          <ArrowLeft />
          이전
        </button>
        <span>
          {index + 1} / {chapters.length}
        </span>
        <button
          className="primary"
          onClick={() => (index < chapters.length - 1 ? open(index + 1) : go('port'))}
        >
          {index < chapters.length - 1 ? chapters[index + 1] : '조회 화면으로'}
          <ArrowRight />
        </button>
      </div>
    </div>
  )
}
