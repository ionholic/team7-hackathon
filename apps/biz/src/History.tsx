import { DayPreview } from './Monthly.tsx'
import { FlowEntry } from './flow/Flow.tsx'
import { useState } from 'react'
import { Download, ChevronLeft, ChevronRight, Ship, Search } from 'lucide-react'
import { Head, Rule, saveCSV, useBiz } from './ui.tsx'
import { num, person, records, time, burden } from './model.ts'
import { buildHistory, shiftTable, callTable, compact, offsetDate } from './operations.ts'

export function HistoryPage() {
  const { data, go, changeMonth, show } = useBiz()
  const [month, setMonth] = useState(0),
    [view, setView] = useState<'calls' | 'shifts'>('calls')
  const [q, query] = useState(''),
    [page, turn] = useState(0)
  const rows = [...records(4, data.edits), ...records(5, data.edits)].filter(
    (e) => !month || e.month === month,
  )
  const h = buildHistory(rows)
  const isShip = view === 'calls',
    key = q.trim().toUpperCase()
  const calls = h.calls.filter((c) => (c.id + c.ship + c.kind + c.berthName + c.date).includes(key))
  const shifts = h.shifts.filter((s) =>
    (s.e.id + s.first + s.last + person(s.e.staff).name + s.sky.name).includes(key),
  )
  const size = (isShip ? calls : shifts).length
  const start = page * 10,
    end = start + 10
  function switchTable(v: typeof view, s = '') {
    turn(0)
    setView(v)
    query(s)
  }
  return (
    <>
      <Head title="가상 데이터" caption="월간 편성 연습용 고정 표본 · 2026년 4–5월 · 한국시간">
        <select
          aria-label="표본 기간"
          value={month}
          onChange={(e) => {
            setMonth(+e.target.value)
            switchTable(view)
          }}
        >
          <option value="0">4–5월 전체</option>
          <option value="4">4월</option>
          <option value="5">5월</option>
        </select>
        <button
          className="primary"
          onClick={() =>
            saveCSV(
              '쉼표_가상_' + (isShip ? '항차' : '근무') + '_' + (month || '전체'),
              isShip ? callTable({ ...h, calls }) : shiftTable({ ...h, shifts }),
            )
          }
          disabled={!size}
        >
          <Download /> 조회 결과 CSV
        </button>
      </Head>
      <DayPreview />
      <FlowEntry note="선박·배정·개인 시간표 내려받기" />
      <div className="dataKpi">
        {[
          ['검수원', new Set(rows.map((e) => e.staff)).size, '명'],
          ['야간 근무', rows.length, '건'],
          ['선박', new Set(h.calls.map((c) => c.code)).size, '척'],
          ['항차', h.calls.length, '건'],
        ].map(([label, n, unit]) => (
          <div className="card" key={label}>
            <small>{label}</small>
            <strong>
              {n}
              {unit}
            </strong>
          </div>
        ))}
      </div>
      <section className="card panel">
        <div className="flex wrap">
          <div className="demoRoles">
            <button aria-pressed={isShip} onClick={() => switchTable('calls')}>
              입출항
            </button>
            <button aria-pressed={!isShip} onClick={() => switchTable('shifts')}>
              근무·날씨
            </button>
          </div>
          <label className="search">
            <Search size={16} />
            <input
              type="search"
              aria-label="예시 검색"
              value={q}
              onChange={(e) => {
                query(e.target.value)
                turn(0)
              }}
              placeholder={isShip ? '선박, 항차, 검수일' : '이름, 항차, 날씨'}
            />
          </label>
        </div>
        <div className="scroll wideReport" tabIndex={0} role="region" aria-label="가상 데이터 표">
          <table className="historyTable">
            <thead>
              <tr>
                {(isShip
                  ? [
                      '입항일',
                      '선박 · 항차',
                      '화물',
                      '입항 예정 → 실제',
                      '접안',
                      '검수 구간',
                      '출항',
                      '배정 보기',
                    ]
                  : ['근무일', '검수원', '날씨', '퇴근', '실작업', '대기', '휴게', '실제 부담', '상세']
                ).map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isShip
                ? calls.slice(start, end).map((c) => (
                    <tr key={c.id}>
                      <td>{offsetDate(c.date, Math.floor(c.arrival / 1440)).slice(5)}</td>
                      <td>
                        <b>{c.ship}</b>
                        <small>
                          {c.id} · {c.berthName}
                        </small>
                      </td>
                      <td>{c.kind}</td>
                      <td>
                        {time(c.eta)} → {time(c.arrival)}
                      </td>
                      <td>{time(c.berth)}</td>
                      <td>
                        {time(c.start)} – {time(c.finish)}
                        {Math.floor(c.finish / 1440) > Math.floor(c.start / 1440) ? '⁺¹' : ''}
                      </td>
                      <td>
                        {time(c.departure)}
                        {Math.floor(c.departure / 1440) > Math.floor(c.arrival / 1440) ? '⁺¹' : ''}
                      </td>
                      <td>
                        <button className="link" onClick={() => switchTable('shifts', c.id)}>
                          {c.count}명 <ChevronRight />
                        </button>
                      </td>
                    </tr>
                  ))
                : shifts.slice(start, end).map(({ e, date, wait, rest, sky, end: finish }) => (
                    <tr key={e.id}>
                      <td>{date.slice(5)}</td>
                      <td>
                        <b>{person(e.staff).name}</b>
                        <small>{e.staff}</small>
                      </td>
                      <td>
                        {sky.name}
                        <small>
                          {sky.temp}°C · 시정 {sky.visibility} km
                        </small>
                      </td>
                      <td className={finish > 1800 ? 'warn' : ''}>익일 {time(finish)}</td>
                      <td>{compact(e.first + e.last)}</td>
                      <td>{compact(wait)}</td>
                      <td>
                        {compact(rest)} · {e.rest}
                      </td>
                      <td>{num(burden(e))}점·시간</td>
                      <td>
                        <button
                          className="link"
                          onClick={() => {
                            changeMonth(e.month)
                            show({ kind: 'log', id: e.id })
                          }}
                        >
                          기록 <ChevronRight />
                        </button>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
        <div className="flex wrap historyPages">
          <span>
            {size ? start + 1 : 0}–{Math.min(end, size)} / {size}건
          </span>
          <div className="row">
            {q && (
              <button className="link" onClick={() => switchTable(view)}>
                검색 해제
              </button>
            )}
            <button className="outline" disabled={!page} onClick={() => turn(page - 1)}>
              <ChevronLeft /> 이전
            </button>
            <button className="outline" disabled={end >= size} onClick={() => turn(page + 1)}>
              다음 <ChevronRight />
            </button>
          </div>
        </div>
        <Rule>
          ⁺¹은 입항일 다음 날입니다. 검수원별 작업 종료가 다르면 마지막 종료를 항차에 표시합니다. 한
          근무에 두 항차를 연결합니다. 수면과 피로 원본은 포함하지 않습니다.
        </Rule>
      </section>
      <div className="flex wrap historyLinks">
        <button className="link" onClick={() => go('lab')}>
          <Ship /> 입항 지연 시뮬레이션
        </button>
        <a
          href="https://github.com/ionholic/team7-hackathon/blob/main/docs/data.md"
          target="_blank"
          rel="noreferrer"
        >
          데이터 사전과 생성 기준 ↗
        </a>
      </div>
    </>
  )
}
