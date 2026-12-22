import { useState } from 'react'
import { people } from './model.ts'
import { member, monthDates, duty } from './roster.ts'
import { useBiz } from './ui.tsx'
import { openWorker, confirmed, downloadConfirmed, keyFor, type Target } from './confirmed.ts'

export function SendDuty({ month, person, date }: { month: string; person?: string; date?: string }) {
  const { data, save, notify } = useBiz()
  const [selected, choose] = useState('GM001')
  const id = person ?? selected
  const target: Target = { id, month, source: date ? 'rotation' : 'plan' }
  const p = member(id)
  const key = keyFor(target)
  const grades = data.released?.[key]
  const [grade, setGrade] = useState(
    (date && grades?.[date]) || (p.position < 6 ? 4 : p.position < 12 ? 3 : 2),
  )
  const working = date && duty(date, p.group) !== 'OFF'
  const [only, setOnly] = useState(Boolean(working && grades))
  const list = confirmed(data, target).assignments
  const ready = list.length > 0
  function release() {
    const dates = monthDates(month).filter((d) => duty(d, p.group) !== 'OFF')
    const updated =
      grades && only && date
        ? { ...grades, [date]: grade }
        : Object.fromEntries(dates.map((d) => [d, grade]))
    save(
      { ...data, released: { ...data.released, [key]: updated } },
      '개인 교대 근무표와 강도를 확정했습니다.',
    )
    setOnly(Boolean(working))
  }
  return (
    <section className="card panel" style={{ marginBlock: 12 }}>
      <h2>{Number(month.slice(5))}월 확정 근무표 · 쉼표로 보내기</h2>
      <div className="row wrap" style={{ marginBlock: 12 }}>
        {!person && (
          <select aria-label="받는 근무자" value={id} onChange={(e) => choose(e.target.value)}>
            {people.map((x) => (
              <option value={x.id} key={x.id}>
                {x.team}조 · {x.name}
              </option>
            ))}
          </select>
        )}
        <b>
          {p.name} · {month} · 확정 {list.filter((s) => s.type !== 'OFF').length}건
        </b>
      </div>
      {date && (
        <div className="row wrap" style={{ marginBottom: 12 }}>
          <select
            aria-label="강도 적용 범위"
            value={only ? 'day' : 'month'}
            onChange={(e) => setOnly(e.target.value === 'day')}
          >
            <option value="month">월 전체 근무일</option>
            {working && grades && <option value="day">{date} 하루</option>}
          </select>
          <select aria-label="확정 근무 강도" value={grade} onChange={(e) => setGrade(+e.target.value)}>
            {[1, 2, 3, 4, 5].map((g) => (
              <option key={g} value={g}>
                강도 {g} / 5
              </option>
            ))}
          </select>
          <button className="outline" onClick={release}>
            {grades ? '강도 변경 확정' : '근무표 확정'}
          </button>
        </div>
      )}
      {ready && (
        <div className="row wrap">
          <button
            className="primary"
            onClick={() => {
              if (!openWorker(target, data)) notify('새 창 열기를 허용해 주세요.')
            }}
          >
            확정표로 쉼표 열기
          </button>
          <button className="outline" onClick={() => downloadConfirmed(data, target)}>
            개인 확정표 저장
          </button>
        </div>
      )}
      <small>
        {ready
          ? '마지막으로 연 쉼표 창과 연결돼요. 다른 기기는 저장한 파일을 설정에서 불러오세요.'
          : date
            ? '강도를 확인하고 이 달 근무표를 먼저 확정하세요.'
            : '이 근무자에게 확정된 배정이 없습니다.'}
      </small>
    </section>
  )
}
