import { useState } from 'react'
import { Download, FileSpreadsheet, FileUp, Plus, Trash2 } from 'lucide-react'
import { dayNum, groupAt, iso, type Sailing } from './model.ts'
import { headings, sample, readSchedules, reviewRows } from './import.ts'
import { useBiz, Dialog, Rule, SheetActions, saveCSV } from './ui.tsx'
import './shipImport.css'

// 내려받기와 미리보기에 동일한 XLSX를 사용한다. 단일 HTML에서도 작동한다.
const sources = import.meta.glob<string>('../fixtures/ship-{plan,berths,check}.xlsx', {
  eager: true,
  query: '?url&inline',
  import: 'default',
})
const examples = [
  ['plan', '5월과 6월 선박 일정', '월별 16건씩, 총 8척의 검수 일정입니다.'],
  [
    'berths',
    '5월 터미널 선석배정',
    '입항과 출항 사이 야간 작업을 추립니다. 선석 누락 1건을 확인하세요.',
  ],
  [
    'check',
    '등록 오류와 월말 중복 검증',
    '기본 편성에서 5월 4건과 6월 2건이 유효합니다. 다른 일정을 등록하면 선석 중복으로 더 제외될 수 있습니다.',
  ],
]
export function ImportPanel() {
  const { data, next, day, setDay, save } = useBiz()
  const [rows, setRows] = useState<string[][]>([]),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(false)
  const [example, setExample] = useState(0)
  const [sheets, setSheets] = useState<Awaited<ReturnType<typeof readSchedules>>>([])
  const [active, setActive] = useState(0)
  const [filename, setFilename] = useState('')
  const [kind, caption, desc] = examples[example]
  const url = sources[`../fixtures/ship-${kind}.xlsx`]
  const downloadName = `쉼표비즈_가상_${caption.replaceAll(' ', '_')}.xlsx`
  const jobs = data.plans[next]
  const results = reviewRows(rows, next, Object.values(data.plans).flat())
  const valid = results.filter((r): r is Sailing => typeof r !== 'string')
  async function openWorkbook(file?: File) {
    setBusy(true)
    setErr('')
    try {
      const input = file ?? new File([await (await fetch(url)).blob()], downloadName)
      const tables = await readSchedules(input)
      const i = Math.max(
        0,
        tables.findIndex((t) => t.name.startsWith(next + '월')),
      )
      setSheets(tables)
      setFilename(input.name)
      setActive(i)
      setRows(tables[i].rows)
    } catch (e) {
      setErr(
        e instanceof Error && /[가-힣]/.test(e.message)
          ? e.message
          : '파일을 읽을 수 없습니다. XLSX 또는 CSV 형식을 확인하세요.',
      )
      setFilename('')
      setSheets([])
      setRows([])
    } finally {
      setBusy(false)
    }
  }
  const importRows = () => {
    if (!valid.length) return
    setDay(dayNum(valid[0].date))
    save(
      {
        ...data,
        plans: {
          ...data.plans,
          [next]: [...jobs, ...valid].sort(
            (a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start),
          ),
        },
      },
      valid.length + '건 등록 · 제외 ' + (rows.length - valid.length) + '건',
    )
  }
  return (
    <Dialog title={next + '월 선박 일정 등록'} wide>
      <div className="body">
        <section className="shipSamples">
          <div className="shipExampleTitle">
            <FileSpreadsheet size={18} />
            가상 엑셀로 연습하기
          </div>
          <div className="shipSampleActions">
            <select
              aria-label="가상 엑셀 선택"
              value={example}
              disabled={busy}
              onChange={(e) => setExample(+e.target.value)}
            >
              {examples.map(([, title], i) => (
                <option key={title} value={i}>
                  {title}
                </option>
              ))}
            </select>
            <button className="outline" disabled={busy} onClick={() => openWorkbook()}>
              엑셀 미리보기
            </button>
            <a className="link" href={url} download={downloadName}>
              <Download size={15} />
              엑셀 받기
            </a>
          </div>
          <small>
            {desc} {kind === 'berths' && next !== 5 ? '편성 월을 5월로 선택하세요.' : ''}
          </small>
        </section>
        <div className="row wrap">
          <label className="file">
            <FileUp />
            엑셀 / CSV 열기
            <input
              aria-label="선박 일정 파일"
              type="file"
              disabled={busy}
              accept=".xlsx,.csv"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (!file) return
                e.target.value = ''
                openWorkbook(file)
              }}
            />
          </label>
          <button
            className="outline"
            disabled={busy}
            onClick={() => {
              setErr('')
              setFilename('')
              setSheets([])
              setRows(sample(next))
            }}
          >
            예시 불러오기
          </button>
          <button className="link" onClick={() => saveCSV('선박일정_양식', [headings, sample(next)[1]])}>
            <Download />
            CSV 양식 받기
          </button>
        </div>
        <Rule>
          XLSX 또는 UTF-8 CSV로 2MB 이내, 시트당 100건까지 읽습니다. 종료가 시작보다 이르면 다음
          날입니다. 검수는 최대 12시간이며 등록 전까지 편성표에 반영되지 않습니다.
        </Rule>
        {filename && (
          <div className="shipSheet">
            <small>{filename}</small>
            {sheets.length > 1 ? (
              <label>
                등록할 시트
                <select
                  aria-label="등록할 시트"
                  value={active}
                  disabled={busy}
                  onChange={(e) => {
                    const i = +e.target.value
                    setSheets(sheets.map((s, n) => (n === active ? { ...s, rows } : s)))
                    setActive(i)
                    setRows(sheets[i].rows)
                  }}
                >
                  {sheets.map((s, i) => (
                    <option key={i} value={i}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {sheets[active]?.note && <p>{sheets[active].note}</p>}
          </div>
        )}
        {!!rows.length && (
          <div className="shipTotal" aria-live="polite">
            <b>
              {next}월 등록 가능 {valid.length}건
            </b>
            <span>예상 강도 4~5점 {valid.filter((v) => v.grade >= 4).length}건</span>
            {rows.length > valid.length && (
              <button
                onClick={(e) => {
                  const first = e.currentTarget
                    .closest('.body')
                    ?.querySelector<HTMLElement>('.importRow[data-excluded]')
                  first?.focus({ preventScroll: true })
                  first?.scrollIntoView({ block: 'center' })
                }}
              >
                제외 {rows.length - valid.length}건 보기
              </button>
            )}
          </div>
        )}
        {err && (
          <p role="alert" className="error">
            {err}
          </p>
        )}
        {rows.map((row, i) => (
          <section
            className="importRow"
            key={i}
            tabIndex={-1}
            data-excluded={typeof results[i] === 'string' ? 'yes' : undefined}
          >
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
          disabled={rows.length >= 100 || busy}
          onClick={() =>
            setRows([...rows, ['', '', '', '', '', iso(next, day), '19:00', '06:00', groupAt(day,next), '3']])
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
