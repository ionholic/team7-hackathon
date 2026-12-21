import { unzipSync, strFromU8 } from 'fflate'
import Papa from 'papaparse'
import { groupAt, iso, keyOf, minute, monthDays, pad, suggested, teams, type Sailing } from './model.ts'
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
  return [...xml(sheet).querySelectorAll('row')].map((row) => {
    const fields = headings.map(() => '')
    for (const c of row.querySelectorAll('c')) {
      const col = c.getAttribute('r')?.match(/^[A-Z]+/)?.[0] || ''
      if (col.length !== 1 || col > 'J') continue
      const i = col.charCodeAt(0) - 65
      const type = c.getAttribute('t')
      let v = c.querySelector('v')?.textContent || ''
      if (type === 's') v = strings[+v] || ''
      else if (type === 'inlineStr') v = c.querySelector('is')?.textContent || ''
      else if (i === 5 && /^\d{5}$/.test(v))
        v = new Date((+v - 25569) * 86400000).toISOString().slice(0, 10)
      else if ((i === 6 || i === 7) && v !== '' && +v >= 0 && +v < 1) {
        const mins = Math.round(+v * 1440) % 1440
        v = pad(Math.floor(mins / 60)) + ':' + pad(mins % 60)
      }
      fields[i] = v
    }
    return fields
  })
}
export async function readSheet(file: File) {
  if (file.size > 2_000_000) throw Error('2MB 이하 파일을 사용하세요.')
  if (!/\.(csv|xlsx)$/i.test(file.name)) throw Error('CSV 또는 XLSX만 읽을 수 있습니다.')
  const rows = (
    /\.xlsx$/i.test(file.name)
      ? xlsx(new Uint8Array(await file.arrayBuffer()))
      : Papa.parse<string[]>(await file.text(), { skipEmptyLines: true }).data
  ).filter((r) => r.some((v) => v.trim()))
  if (rows.length < 2 || headings.some((h, i) => h !== rows[0][i]?.trim()))
    throw Error('예시와 같은 순서의 열 제목과 한 행 이상의 일정을 넣으세요.')
  if (rows.length > 101) throw Error('100건 이하로 나누어 주세요.')
  return rows.slice(1).map((row) => headings.map((_, i) => row[i] || ''))
}
