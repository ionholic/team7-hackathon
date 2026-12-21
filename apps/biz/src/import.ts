import { unzipSync, strFromU8 } from 'fflate'
import Papa from 'papaparse'
import { groupAt, iso, keyOf, minute, monthDays, pad, suggested, teams, type Sailing } from './model.ts'
import { fromTerminal } from './terminal.ts'
export const headings = [
  '선박 코드',
  '항차',
  '선박명',
  '화물',
  '선석',
  '검수일',
  '시작',
  '종료',
  '근무조',
  '예상 강도',
]
export const sample = (m: number) => [
  ['AR01', pad(m) + '07', '가상해운01호', '컨테이너', '1선석', iso(m, 7), '19:00', '06:00', 'A', '4'],
  ['BW12', '101', '새물결12호', '벌크', '2선석', iso(m, 7), '20:00', '05:00', 'B', '3'],
  ['CC07', '212', '청해07호', '철재', '', iso(m, 9), '21:00', '02:00', groupAt(9), '4'],
]
export function validate(r: string[], m: number, existing: Set<string>) {
  const [code, voyage, vessel, cargo, berth, date, start, end, team, grade] = r.map((x) => x.trim())
  if ([code, voyage, vessel, cargo, berth, date, start, end, team, grade].some((t) => !t))
    return '필수 항목 누락'
  if (
    [code, voyage, vessel, cargo, berth].some((v) => v.length > 30) ||
    !/^[\w가-힣-]+$/.test(code) ||
    !/^[\w가-힣-]+$/.test(voyage)
  )
    return '코드·항차 또는 길이 확인'
  if (existing.has(keyOf({ code, voyage } as Sailing))) return '중복 항차'
  if (!Array.from({ length: monthDays(m) }, (_, i) => iso(m, i + 1)).includes(date))
    return m + '월 날짜 확인'
  if (
    [start, end].some((t) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) ||
    start === end ||
    (minute(end) - minute(start) + 1440) % 1440 > 720
  )
    return '검수 시각 확인'
  if (!teams.includes(team.replace(/조$/, '')) || !/^[1-5]$/.test(grade)) return '근무조·강도 확인'
  const result: Sailing = {
    code,
    voyage,
    vessel,
    cargo,
    berth,
    date,
    start,
    end,
    team: team.replace(/조$/, ''),
    grade: +grade,
    need: suggested(cargo) || 1,
    confirmed: false,
    crew: [],
  }
  existing.add(keyOf(result))
  return result
}
function xml(file: Uint8Array) {
  const doc = new DOMParser().parseFromString(strFromU8(file), 'application/xml')
  if (doc.querySelector('parsererror')) throw Error('엑셀 시트를 읽을 수 없습니다.')
  return doc
}
function xlsx(bytes: Uint8Array) {
  let total = 0
  const files = unzipSync(bytes, {
    filter: (file) => {
      if (!/^xl\/(worksheets\/sheet1|sharedStrings)\.xml$/.test(file.name)) return false
      total += file.originalSize
      if (total > 4_000_000) throw Error('시트가 너무 큽니다.')
      return true
    },
  })
  const shared = files['xl/sharedStrings.xml']
  const strings = shared ? [...xml(shared).querySelectorAll('si')].map((n) => n.textContent || '') : []
  const sheet = files['xl/worksheets/sheet1.xml']
  if (!sheet) throw Error('첫 번째 시트를 확인하세요.')
  // 터미널 선석배정 파일은 열이 15개 안팎이라 A부터 Z까지 읽는다.
  return [...xml(sheet).querySelectorAll('row')].map((row) => {
    const fields: string[] = []
    for (const c of row.querySelectorAll('c')) {
      const col = c.getAttribute('r')?.match(/^[A-Z]+/)?.[0] || ''
      if (col.length !== 1) continue
      const type = c.getAttribute('t')
      let v = c.querySelector('v')?.textContent || ''
      if (type === 's') v = strings[+v] || ''
      else if (type === 'inlineStr') v = c.querySelector('is')?.textContent || ''
      fields[col.charCodeAt(0) - 65] = v
    }
    return Array.from({ length: Math.max(fields.length, headings.length) }, (_, i) => fields[i] || '')
  })
}
// 앱 양식에서 날짜·시각 셀이 엑셀 서식이면 텍스트로 바꾼다.
function appCells(row: string[]) {
  return headings.map((_, i) => {
    let v = row[i] || ''
    if (i === 5 && /^\d{5}$/.test(v)) v = new Date((+v - 25569) * 86400000).toISOString().slice(0, 10)
    else if ((i === 6 || i === 7) && v !== '' && +v >= 0 && +v < 1) {
      const mins = Math.round(+v * 1440) % 1440
      v = pad(Math.floor(mins / 60)) + ':' + pad(mins % 60)
    }
    return v
  })
}
export type Sheet = { rows: string[][]; note: string }
// 파일 읽기와 나눠 두어 테스트에서 표만으로 확인한다.
export function toSchedule(table: string[][], excel = false): Sheet {
  const filled = table.filter((r) => r.some((v) => (v || '').trim()))
  const at = filled.slice(0, 10).findIndex((r) => headings.every((h, i) => h === (r[i] || '').trim()))
  if (at >= 0) {
    const rows = filled
      .slice(at + 1)
      .map((row) => (excel ? appCells(row) : headings.map((_, i) => row[i] || '')))
    if (!rows.length) throw Error('예시와 같은 순서의 열 제목과 한 행 이상의 일정을 넣으세요.')
    if (rows.length > 100) throw Error('100건 이하로 나누어 주세요.')
    return { rows, note: '' }
  }
  const terminal = fromTerminal(filled)
  if (!terminal) throw Error('쉼표 비즈 양식이나 터미널 선석배정 파일의 열 제목을 확인하세요.')
  if (!terminal.rows.length) throw Error('야간조(19:00–06:00)에 걸친 작업이 없습니다.')
  if (terminal.rows.length > 100) throw Error('100건 이하로 나누어 주세요.')
  const { nights, skipped, estimated } = terminal
  return {
    rows: terminal.rows,
    note:
      `터미널 선석배정 형식에서 야간 검수 ${nights}건을 만들었습니다. ` +
      (skipped.length
        ? `제외한 ${skipped.length}건은 ${skipped.slice(0, 4).join(', ')}${skipped.length > 4 ? ' 외' : ''}입니다. `
        : '') +
      '근무조는 날짜별 야간조, 예상 강도는 시간당 물량으로 정한 추정값입니다. ' +
      (estimated ? `물량이 비어 있는 ${estimated}척은 보통(3)으로 두었습니다. ` : '') +
      '등록 전에 확인하세요.',
  }
}
export async function readSheet(file: File): Promise<Sheet> {
  if (file.size > 2_000_000) throw Error('2MB 이하 파일을 사용하세요.')
  if (!/\.(csv|xlsx)$/i.test(file.name)) throw Error('CSV 또는 XLSX만 읽을 수 있습니다.')
  const excel = /\.xlsx$/i.test(file.name)
  const table = excel
    ? xlsx(new Uint8Array(await file.arrayBuffer()))
    : Papa.parse<string[]>(await file.text(), { skipEmptyLines: true }).data
  return toSchedule(table, excel)
}
