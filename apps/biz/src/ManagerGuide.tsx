import { useState, type ReactNode } from 'react'
import { ArrowRight, ArrowLeft, Download, Ship, ClipboardCheck, Check, CheckCircle2 } from 'lucide-react'
import { shiftStudy as data } from './shiftStudy.ts'
import { useBiz, type Page } from './ui.tsx'
import './managerGuide.css'
const chapters = ['주야간 비교', '작업 부담', '휴게 공백', '피로 변화', '편성 개선']
const link = 'https://ionholic.github.io/team7-hackathon/'
function PageLink({ page, children }: { page: Page; children: ReactNode }) {
  const { go } = useBiz()
  return (
    <a
      className="mgJump"
      href={link + '#' + page}
      onClick={(e) => {
        if (!e.metaKey && !e.ctrlKey) {
          e.preventDefault()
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
        <span>가상 사례　·　0{n} / 05</span>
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
  const hours = night ? [8, 4, 0] : [12, 8, 6],
    offset = night ? [0, 8, 0] : [0, 1, 5]
  return (
    <div className={'mgChart ' + (night ? 'mgBlue' : '')}>
      <div>
        <b>{night ? '야간　20–08시' : '주간　08–20시'}</b>
        <strong>{night ? '보통' : '높음'}</strong>
      </div>
      {hours.map((h, i) => (
        <div className="mgShip" key={i}>
          <span>{'ABC'[i]}선</span>
          <div>
            {!!h && (
              <i style={{ width: (h / 12) * 100 + '%', marginLeft: (offset[i] / 12) * 100 + '%' }} />
            )}
          </div>
          <span>{h ? h + '시간' : '–'}</span>
        </div>
      ))}
      <div className="mgResult">
        {night ? '12' : '26'}시간 ÷ 12시간 <b>평균 {night ? '1.0' : '2.2'}척</b>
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
  const [index, select] = useState(0)
  const open = (i: number) => {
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
            <Ship /> 선박과 날씨
          </button>
          <a href="./manager-guide.pdf" download="쉼표비즈_관리자_매뉴얼.pdf" className="primary">
            <Download size={16} /> PDF 저장
          </a>
        </div>
      </div>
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
          title="어느 조에 지원 인력이 더 필요할까요?"
          lead="광양항의 이지현 반장은 먼저 선박이 겹치는 시간을 봅니다. 같은 12시간 근무라도 동시에 맡는 배가 다릅니다."
          tip={
            <>
              <b>선박과 날씨</b>에서 날짜와 근무조를 선택하세요. 막대가 높은 시간대에 쉴 사람과 호출을
              받을 사람을 확인합니다.
            </>
          }
          action={<PageLink page="port">입출항 조회</PageLink>}
        >
          <div className="mgTwo">
            <BerthChart />
            <BerthChart night />
          </div>
          <div className="mgNote">
            <b>주간에 먼저 지원을 검토합니다.</b> 세 선박의 접안 시간을 합하면 26시간입니다. 한 사람이
            일한 시간과는 다릅니다.
          </div>
          <p className="mgFine">
            평균 동시 접안이 2척 이상이면 높음, 1척 이상이면 보통입니다. 물량이 모두 확인되면 시간당 90개
            초과는 높음, 50개 초과는 최소 보통입니다. 그림은 물량 미확정 예시입니다. 조회 화면의 주황
            점은 기상 확인이 필요한 시간입니다.
          </p>
        </Chapter>
        <Chapter
          n={2}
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
          n={3}
          title="대기 3시간 30분, 왜 한 번도 못 쉬었을까요?"
          lead="첫 검수가 00시 30분에 끝나고 다음 검수는 04시입니다. 그 사이에도 김민수 혼자 무전에 응답해야 합니다."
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
              <p>① 지원자의 자격과 도착 가능 여부를 확인합니다.</p>
              <p>② 배정을 전달하고 근로자의 수신을 확인합니다.</p>
              <p>③ 실제로 무전을 넘기고 돌려받은 시각을 적습니다.</p>
            </div>
          </div>
          <p className="mgFine">
            4월 가상 휴게 누락 26건 중 {data.gapReasons[1].shifts}건은 교대 인력 공백,{' '}
            {data.gapReasons[0].shifts}건은 입항 변경 뒤 교대를 다시 맞추지 못한 상황으로 설정했습니다.
            배정 확인만으로 휴게를 인정하지 않습니다.
          </p>
        </Chapter>
        <Chapter
          n={4}
          title="피로가 크게 늘어난 근무를 셉니다"
          lead="한 근무의 퇴근 후 피로에서 출근 전 피로를 뺍니다. 1~5점 척도에서 2점에서 4점으로 올랐다면 상승 1건입니다."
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
            높음과 보통은 배정 당시 작업 강도입니다. 아래는 조건별 피로 상승률입니다. 자발적으로 참여한
            사람의 응답만 비교합니다.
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
          n={5}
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
        <span>{index + 1} / 5</span>
        <button className="primary" onClick={() => (index < 4 ? open(index + 1) : go('port'))}>
          {index < 4 ? chapters[index + 1] : '조회 화면으로'}
          <ArrowRight />
        </button>
      </div>
    </div>
  )
}
