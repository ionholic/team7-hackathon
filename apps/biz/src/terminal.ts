// 컨테이너 터미널이 공개하는 선석배정 엑셀을 쉼표 비즈의 선박 일정 양식으로 바꾼다.
// 실제 연동 전 단계다. 관리자가 터미널에서 내려받은 파일을 올리면 야간조 검수 구간만 추린다.
import { groupAt, pad } from './model.ts'

// 열 이름은 터미널마다 다르다. 공백을 뺀 이름으로 비교한다.
// 공개 선석배정 현황표의 열 이름을 참고했다. 실제 내려받은 파일로 다시 확인해야 한다.
const aliases = {
  berth: ['선석'],
  voyage: ['모선항차', '터미널항차'],
  vessel: ['선박명', '모선명'],
  start: ['작업시작일시', '작업시작', '접안예정일시', '접안일시'],
  end: ['작업완료일시', '작업완료', '출항예정일시', '출항일시'],
  discharge: ['양하'],
  load: ['선적'],
  total: ['총물량IN/OUT', '총물량'],
} as const
type Field = keyof typeof aliases
const required: Field[] = ['berth', 'voyage', 'vessel', 'start', 'end']
const squash = (s: string) => s.replace(/\s+/g, '')

export function terminalColumns(header: string[]) {
  const names = header.map((h) => squash(h || ''))
  const found = {} as Record<Field, number>
  // 앞쪽 별칭을 먼저 찾는다. 작업 완료 열이 있으면 출항 일시보다 우선한다.
  for (const field of Object.keys(aliases) as Field[]) {
    const name = aliases[field].find((a) => names.includes(a))
    found[field] = name ? names.indexOf(name) : -1
  }
  return required.every((f) => found[f] >= 0) ? found : null
}

// 텍스트(2026/05/12 21:30, 2026-05-12 21:30, 2026.05.12 21:30)와 엑셀 날짜 일련번호를 받는다.
// 시간대 계산을 피하려고 한국 시각의 벽시계 값을 UTC 분으로 다룬다.
export function wallMinutes(value: string) {
  const v = value.trim()
  const text = v.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})[ T]+(\d{1,2}):(\d{2})(?::\d{2})?$/)
  if (text) {
    const [, y, m, d, h, mi] = text.map(Number)
    if (m < 1 || m > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null
    const stamp = Date.UTC(y, m - 1, d, h, mi)
    if (new Date(stamp).getUTCDate() !== d) return null
    return stamp / 60000
  }
  if (/^\d{5}(\.\d+)?$/.test(v)) return Math.round((+v - 25569) * 1440)
  return null
}
const dateOf = (t: number) => new Date(t * 60000).toISOString().slice(0, 10)
const clock = (t: number) => pad(Math.floor((t % 1440) / 60)) + ':' + pad(t % 60)
const count = (v: string | undefined) => {
  const n = Number((v || '').replace(/,/g, ''))
  return Number.isFinite(n) && n > 0 ? n : 0
}

// 야간조는 그날 19:00부터 다음 날 06:00까지다. 앱의 기본 근무표와 같은 구간이다.
const NIGHT_START = 19 * 60,
  NIGHT_HOURS = 11

// 시간당 물량으로 예상 강도를 정한다. 검수원이 확인할 컨테이너가 많을수록 높게 둔다.
// MVP 단순화 기준이며 관리자가 등록 전에 고친다.
export function gradeFrom(boxes: number, minutes: number) {
  if (!boxes || minutes <= 0) return 3
  const perHour = boxes / (minutes / 60)
  return perHour > 90 ? 5 : perHour > 50 ? 4 : 3
}

export type Converted = { rows: string[][]; nights: number; skipped: string[]; estimated: number }

export function fromTerminal(table: string[][]): Converted | null {
  const at = table.findIndex((row) => terminalColumns(row))
  if (at < 0) return null
  const col = terminalColumns(table[at])!
  const rows: string[][] = [],
    skipped: string[] = []
  let estimated = 0
  for (const raw of table.slice(at + 1)) {
    if (!raw.some((v) => (v || '').trim())) continue
    const get = (f: Field) => (col[f] >= 0 ? (raw[col[f]] || '').trim() : '')
    const vessel = get('vessel').slice(0, 30)
    const start = wallMinutes(get('start')),
      end = wallMinutes(get('end'))
    if (start == null || end == null || end <= start || end - start > 101 * 1440) {
      skipped.push(vessel + ' · 작업 일시 확인')
      continue
    }
    const total = get('total').split('/').map(count)
    const boxes = count(get('discharge')) + count(get('load')) || total.reduce((a, b) => a + b, 0)
    const grade = gradeFrom(boxes, end - start)
    // 모선항차 'VORI-012'를 선박 코드 VORI와 항차 012로 나눈다.
    const id = get('voyage').toUpperCase()
    const [, code = id, voyage = ''] =
      id.match(/^([A-Z0-9가-힣]+)[-_](\d[A-Z0-9]*)$/) || id.match(/^([A-Z]{2,})(\d[A-Z0-9]*)$/) || []
    const berth = get('berth') && /^\d+$/.test(get('berth')) ? get('berth') + '선석' : get('berth')
    // 작업이 이틀 밤에 걸치면 밤마다 한 줄씩 만든다.
    const parts: [number, number, string][] = []
    for (let night = Math.floor(start / 1440) - 1; night <= Math.floor(end / 1440); night++) {
      const from = Math.max(start, night * 1440 + NIGHT_START),
        to = Math.min(end, night * 1440 + NIGHT_START + NIGHT_HOURS * 60)
      if (to > from) parts.push([from, to, dateOf(night * 1440)])
    }
    if (!parts.length) {
      skipped.push(vessel + ' · 야간 작업 없음')
      continue
    }
    if (!boxes) estimated++
    parts.forEach(([from, to, shift], k) => {
      const day = Number(shift.slice(-2))
      rows.push([
        code,
        voyage ? voyage + (parts.length > 1 ? '-' + (k + 1) : '') : '',
        vessel,
        '컨테이너',
        berth,
        // 자정 이후에 시작하면 달력 날짜를 쓰고 근무조는 전날 밤 조를 유지한다.
        dateOf(from),
        clock(from),
        clock(to),
        groupAt(day),
        String(grade),
      ])
    })
  }
  return { rows, nights: rows.length, skipped, estimated }
}
