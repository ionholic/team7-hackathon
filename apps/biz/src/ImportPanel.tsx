import { useState } from 'react'
import { Download, FileUp, Plus, Trash2 } from 'lucide-react'
import { dayNum, groupAt, iso, keyOf, type Sailing } from './model.ts'
import { headings, sample, validate, readSheet } from './import.ts'
import { useBiz, Dialog, Rule, SheetActions, saveCSV } from './ui.tsx'
// 모두 가상 자료다. scripts/ship-samples.mjs가 만든다.
const samples = [
  ['samples/ship-schedule-template.xlsx', '선박일정_양식_가상.xlsx'],
  ['samples/ship-schedule-2026-05-demo.xlsx', '5월_선박일정_시연_가상.xlsx'],
  ['samples/terminal-berth-2026-05.xlsx', '터미널_선석배정_5월_가상.xlsx'],
]
export function ImportPanel() {
  const { data, next, day, setDay, save } = useBiz()
  const [rows, setRows] = useState<string[][]>([]),
    [err, setErr] = useState(''),
    [note, setNote] = useState(''),
    [busy, setBusy] = useState(false)
  const jobs = data.plans[next]
  const seen = new Set(jobs.map(keyOf)),
    results = rows.map((row) => validate(row, next, seen))
  const valid = results.filter((r): r is Sailing => typeof r !== 'string')
  const importRows = () => {
    if (!valid.length) return
    setDay(dayNum(valid[0].date))
    save(
      {
        ...data,
        plans: {
          ...data.plans,
          [next]: [...jobs, ...valid].sort((a, b) => a.date.localeCompare(b.date)),
        },
      },
      valid.length + '건 등록 · 제외 ' + (rows.length - valid.length) + '건',
    )
  }
  return (
    <Dialog title={next + '월 선박 일정 등록'} wide>
      <div className="body">
        <div className="row wrap">
          <label className="file">
            <FileUp />
            엑셀 / CSV 열기
            <input
              aria-label="선박 일정 파일"
              type="file"
              accept=".xlsx,.csv"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                if (!file) return
                e.target.value = ''
                setBusy(true)
                setErr('')
                setNote('')
                try {
                  const sheet = await readSheet(file)
                  setRows(sheet.rows)
                  setNote(sheet.note)
                } catch (e) {
                  setErr((e as Error).message)
                  setRows([])
                } finally {
                  setBusy(false)
                }
              }}
            />
          </label>
          <button
            className="outline"
            onClick={() => {
              setErr('')
              setNote('')
              setRows(sample(next))
            }}
          >
            예시 불러오기
          </button>
          <button className="link" onClick={() => saveCSV('선박일정_양식', [headings, sample(next)[1]])}>
            <Download />
            양식 받기
          </button>
        </div>
        <Rule>
          첫 시트 또는 UTF-8 CSV, 2MB·100건 이내입니다. 선박 코드와 항차로 중복을 확인합니다. 종료가
          이르면 익일로 계산합니다. 예시 검수 구간은 최대 12시간입니다. 터미널 선석배정 파일은 야간조
          구간만 골라 바꿉니다.
        </Rule>
        <p className="row wrap samples">
          <small>가상 엑셀</small>
          {samples.map(([href, name]) => (
            <a key={href} className="link" href={href} download={name}>
              <Download />
              {name.replace(/\.xlsx$/, '')}
            </a>
          ))}
        </p>
        {note && <Rule>{note}</Rule>}
        {err && (
          <p role="alert" className="error">
            {err}
          </p>
        )}
        {rows.map((row, i) => (
          <section className="importRow" key={i}>
            <div className="flex">
              <b className={typeof results[i] === 'string' ? 'warn' : 'ok'}>
                {i + 1}행 · {typeof results[i] === 'string' ? String(results[i]) : '등록 가능'}
              </b>
              <button
                className="mini"
                aria-label={i + 1 + '행 제거'}
                onClick={() => setRows(rows.filter((_, n) => n !== i))}
              >
                <Trash2 size={16} />
              </button>
            </div>
            <div>
              {headings.map((h, k) => (
                <label key={h}>
                  {h}
                  <input
                    value={row[k]}
                    maxLength={32}
                    placeholder={
                      [
                        'AR01',
                        '301',
                        '항만01호',
                        '철재',
                        '1선석',
                        iso(next, day),
                        '19:00',
                        '06:00',
                        'A',
                        '4',
                      ][k]
                    }
                    onChange={(e) =>
                      setRows(
                        rows.map((r, n) =>
                          i === n ? r.map((v, j) => (j === k ? e.target.value : v)) : r,
                        ),
                      )
                    }
                  />
                </label>
              ))}
            </div>
          </section>
        ))}
        <button
          className="outline"
          disabled={rows.length >= 100}
          onClick={() =>
            setRows([...rows, ['', '', '', '', '', iso(next, day), '19:00', '06:00', groupAt(day), '3']])
          }
        >
          <Plus />
          직접 입력
        </button>
        <small>
          등록 가능한 일정만 추가됩니다. 해당 날짜에서 필요 인원을 조정한 뒤 배정을 확정하세요.
        </small>
      </div>
      <SheetActions>
        <button className="primary" disabled={!valid.length || busy} onClick={importRows}>
          유효 일정 {valid.length}건 등록
        </button>
      </SheetActions>
    </Dialog>
  )
}
