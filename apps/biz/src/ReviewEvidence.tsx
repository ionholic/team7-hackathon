import {
  burden,
  cargo,
  num,
  raw,
  siteWeather,
  shipName,
  type Entry,
  type Ticket,
  type ReviewNote,
} from './model.ts'
import { clock, compact, shiftEnd, shiftRest, weather } from './operations.ts'
import './reviewEvidence.css'

export function reviewTime(at: string) {
  return (
    new Date(at).toLocaleString('ko-KR', {
      timeZone: 'Asia/Seoul',
      dateStyle: 'short',
      timeStyle: 'short',
    }) + ' KST'
  )
}
export function HoldNote({ note }: { note?: ReviewNote }) {
  return note ? (
    <div className="rv-warn">
      <b>보류 메모 · {reviewTime(note.at)}</b>
      <p>{note.reason}</p>
    </div>
  ) : null
}
export function CorrectionEvidence({ ticket, current }: { ticket: Ticket; current: Entry }) {
  const next = { ...current, ...ticket.proposal }
  const original = raw[current.month].find((e) => e.id === current.id)!
  const peers = raw[current.month].filter(
    (e) => e.day === current.day && e.id !== current.id && shipName(e) === shipName(current),
  )
  const sky = weather[siteWeather(current.month, current.day)]
  const rest = shiftRest(current)
  const wait = (e: Entry) => shiftEnd(e) - 1140 - e.first - e.last - rest
  const rows = [
    ['첫 검수 종료', clock(1140 + current.first), clock(1140 + next.first)],
    ['첫 검수 강도', current.actual + '점', next.actual + '점'],
    ['총 실작업', compact(current.first + current.last), compact(next.first + next.last)],
    ['총 대기', compact(wait(current)), compact(wait(next))],
    ['업무 부담', num(burden(current)), num(burden(next))],
  ]
  return (
    <section className="rv-evidence">
      <div className="rv-source">
        <b>현장 일지 · {cargo(current)} 검수</b>
        <p>{original.memo}</p>
        {current.memo !== original.memo && <p>수정 메모 · {current.memo}</p>}
        <small>
          19:00 출근 → {clock(shiftEnd(current))} 퇴근 · 휴게 {current.rest} ({rest}분)
        </small>
        <small>
          당일 가상 기상 · {sky.name} · 풍속 {sky.speed} m/s · 강수 {sky.rain} mm/h
        </small>
      </div>
      {peers.length > 0 && (
        <details className="rv-peer">
          <summary>같은 날 · 같은 선박의 다른 검수 기록 {peers.length}건 보기</summary>
          {peers.map((peer, i) => (
            <p key={peer.id}>
              기록 {i + 1} · 첫 검수 종료 {clock(1140 + peer.first)} · 강도 {peer.actual}점<br />
              {peer.memo}
            </p>
          ))}
          <small>가상 원본 일지 기준입니다. 담당 구역이 달라 종료 시각과 강도가 다를 수 있습니다.</small>
        </details>
      )}
      <div className="rv-warn">
        <b>추가로 확인할 사항</b>
        {ticket.proposal.first !== ticket.log.first && (
          <p>
            검수 종료와 서류 인계를 구분해 인계 시각을 확인하세요. 대기 시간은 휴게로 집계되지 않습니다.
          </p>
        )}
        {ticket.proposal.actual !== ticket.log.actual && (
          <p>날씨만으로 강도를 확정할 수 없습니다. 재검수 내용과 횟수를 작업 지시서와 대조하세요.</p>
        )}
        <small>가상 근무 기록입니다. 별도 증빙 파일은 연결되어 있지 않습니다.</small>
      </div>
      <table aria-label="근태 정정 전후 비교">
        <thead>
          <tr>
            <th>구분</th>
            <th>처리 전</th>
            <th>요청안</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, a, b]) => (
            <tr key={name} className={a !== b ? 'rv-change' : ''}>
              <th>{name}</th>
              <td>{a}</td>
              <td>{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <small>
        업무 부담(점·시간) = 첫 검수 시간 × 강도 + 다음 검수 {compact(current.last)} × 3점. 퇴근·휴게
        시각은 유지됩니다.
      </small>
    </section>
  )
}
