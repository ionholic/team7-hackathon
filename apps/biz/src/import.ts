import { dayCell, timeCell, workbookTabs } from './workbook.ts'
import { fromTerminal, terminalColumns } from './terminal.ts'
import Papa from 'papaparse'
import {
  groupAt,
  iso,
  keyOf,
  minute,
  monthDays,
  overlap,
  pad,
  suggested,
  teams,
  type Sailing,
} from './model.ts'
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
  ['CC07', '212', '청해07호', '철재', '', iso(m, 9), '21:00', '02:00', groupAt(9,m), '4'],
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

export type Sheet = { rows: string[][]; note: string }
type NamedSheet = Sheet & { name: string }
const headerAt = (table: string[][]) =>
  table.slice(0, 10).findIndex((row) => headings.every((h, i) => h === row[i]?.trim()))
const supported = (rows: string[][]) =>
  headerAt(rows) >= 0 || rows.slice(0, 10).some((r) => terminalColumns(r))

export function toSchedule(table: string[][], excel = false): Sheet {
  const filled = table.filter((row) => row.some((x) => x?.trim()))
  const at = headerAt(filled)
  if (at >= 0) {
    const rows = filled.slice(at + 1).map((row) =>
      headings.map((_, i) => {
        const value = row[i]?.trim() ?? ''
        if (!excel) return value
        if (i === 5) return dayCell(value)
        if (i === 6 || i === 7) return timeCell(value)
        return value
      }),
    )
    if (!rows.length) throw Error('열 제목과 한 행 이상의 선박 일정을 넣으세요.')
    if (rows.length > 100) throw Error('100건 이하로 나누어 주세요.')
    return { rows, note: '' }
  }
  const converted = fromTerminal(filled)
  if (!converted) throw Error('선박 일정 또는 터미널 선석배정의 열 제목을 확인하세요.')
  const { rows, nights, estimated, skipped } = converted
  if (!rows.length) throw Error('야간조(19:00–06:00) 시간에 해당하는 작업이 없습니다.')
  if (rows.length > 100) throw Error('야간 검수 구간이 100건을 넘습니다. 파일을 나누어 주세요.')
  return {
    rows,
    note:
      `터미널 선석배정에서 야간 검수 ${nights}건을 만들었습니다. ` +
      (skipped.length
        ? `제외한 ${skipped.length}건은 ${skipped.slice(0, 4).join(', ')}${skipped.length > 4 ? ' 외' : ''}입니다. `
        : '') +
      '컨테이너 작업으로 가정했습니다. 날짜별 야간조와 시간당 물량으로 추정한 강도를 확인하세요. ' +
      (estimated ? `물량이 비어 있는 ${estimated}척은 강도 3으로 두었습니다.` : ''),
  }
}

export async function readSchedules(file: File): Promise<NamedSheet[]> {
  if (file.size > 2_000_000) throw Error('2MB 이하 파일을 사용하세요.')
  if (/\.csv$/i.test(file.name)) {
    const parsed = Papa.parse<string[]>(await file.text(), { skipEmptyLines: true })
    return [{ name: file.name, ...toSchedule(parsed.data) }]
  }
  if (!/\.xlsx$/i.test(file.name)) throw Error('CSV 또는 XLSX만 읽을 수 있습니다.')
  const tabs = workbookTabs(new Uint8Array(await file.arrayBuffer())).filter((t) => supported(t.rows))
  if (!tabs.length)
    throw Error('첫 10행에서 선박 일정 또는 터미널 선석배정의 열 제목을 찾지 못했습니다.')
  return tabs.map((t) => ({ name: t.name, ...toSchedule(t.rows, true) }))
}

export async function readSheet(file: File) {
  return (await readSchedules(file))[0].rows
}

// 같은 시각의 선박과 선석을 돌려 쓰지 않는다. 제외된 행은 다음 행의 항차를 선점하지 않는다.
export function reviewRows(rows: string[][], month: number, plans: Sailing[]) {
  const taken = [...plans]
  const seen = new Set(taken.map(keyOf))
  const norm = (name: string) => name.replace(/\s/g, '').toUpperCase()
  const berth = (name: string) => norm(name).replace(/^0*(\d+)(?:번)?(?:선석)?$/, '$1선석')
  return rows.map((row) => {
    const item = validate(row, month, seen)
    if (typeof item === 'string') return item
    const clash = taken.find(
      (job) =>
        (norm(job.code) === norm(item.code) || berth(job.berth) === berth(item.berth)) &&
        overlap(item, job),
    )
    if (clash) {
      seen.delete(keyOf(item))
      return norm(clash.code) === norm(item.code) ? '선박 시간 중복' : '선석 시간 중복'
    }
    taken.push(item)
    return item
  })
}
