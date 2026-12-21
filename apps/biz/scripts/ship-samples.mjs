// 선박 일정 가상 엑셀 3종을 만든다. 모든 선박·선사·일정은 가상 자료다.
// 실행: node --experimental-strip-types scripts/ship-samples.mjs
// 결과: public/samples/*.xlsx (빌드하면 dist/samples/로 복사되어 앱에서 내려받는다.)
import { mkdirSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { strToU8, zipSync } from 'fflate'
import { groupAt, iso } from '../src/model.ts'
import { headings } from '../src/import.ts'

// ── 최소 XLSX 작성기 ───────────────────────────────────────────
// 문자열은 inlineStr, 숫자는 숫자 셀로 쓴다. 앱의 xlsx 읽기와 같은 구조다.
const esc = (s) =>
  String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c])
const colName = (i) => String.fromCharCode(65 + i)
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships'

function sheetXml({ rows, widths, headerRow = 1, titleRow = 0 }) {
  const body = rows
    .map((row, r) => {
      const style = r + 1 === headerRow ? ' s="1"' : r + 1 === titleRow ? ' s="2"' : ''
      const cells = row
        .map((v, c) => {
          if (v === '' || v == null) return ''
          const ref = colName(c) + (r + 1)
          return typeof v === 'number'
            ? `<c r="${ref}"${style}><v>${v}</v></c>`
            : `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`
        })
        .join('')
      return `<row r="${r + 1}">${cells}</row>`
    })
    .join('')
  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')
  const pane = `<pane ySplit="${headerRow}" topLeftCell="A${headerRow + 1}" activePane="bottomLeft" state="frozen"/>`
  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
    `<worksheet xmlns="${NS}" xmlns:r="${REL}">` +
    `<sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews>` +
    `<sheetFormatPr defaultRowHeight="18"/><cols>${cols}</cols><sheetData>${body}</sheetData></worksheet>`
  )
}

const styles =
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
  `<styleSheet xmlns="${NS}">` +
  `<fonts count="2"><font><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><name val="맑은 고딕"/></font></fonts>` +
  `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>` +
  `<fill><patternFill patternType="solid"><fgColor rgb="FFDCEFEE"/><bgColor indexed="64"/></patternFill></fill></fills>` +
  `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
  `<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
  `<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>` +
  `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>` +
  `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
  `</styleSheet>`

// 압축 시각을 고정해 같은 입력이면 같은 파일이 나오게 한다.
const MTIME = new Date(2026, 4, 1)

export function workbook(sheets) {
  const parts = {
    '[Content_Types].xml':
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      sheets
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
        )
        .join('') +
      `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
      `</Types>`,
    '_rels/.rels':
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<Relationships xmlns="${PKG}"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml':
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>` +
      sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') +
      `</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<Relationships xmlns="${PKG}">` +
      sheets
        .map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
        .join('') +
      `<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': styles,
  }
  sheets.forEach((s, i) => (parts[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(s)))
  return zipSync(
    Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, strToU8(v)])),
    { level: 6, mtime: MTIME },
  )
}

// ── 1. 앱 양식 ─────────────────────────────────────────────────
const appWidths = [11, 8, 16, 10, 8, 12, 8, 8, 8, 10]
const v = (n) => '가상해운' + n + '호'
// 근무조는 그 날짜 밤의 야간조다. 자정 이후 시작이면 전날 밤 조를 쓴다.
const row = (code, voyage, vessel, cargo, berth, day, start, end, grade, team = groupAt(day), month = 5) => [
  code, voyage, vessel, cargo, berth, iso(month, day), start, end, team, grade,
]
export const templateRows = [
  row('AR31', '0509', v('31'), '벌크', '2선석', 9, '21:00', '03:00', 3),
  // 5월 10일 밤 근무가 자정을 넘겨 시작하는 예: 검수일은 11일, 근무조는 10일 밤 조
  row('AR32', '0511', v('32'), '컨테이너', '4선석', 11, '01:00', '05:00', 4, groupAt(10)),
]
const guide = [
  ['열', '쓰는 법', '예'],
  ['선박 코드', '영문·숫자 30자 이내. 선박 코드와 항차가 같으면 중복으로 제외합니다.', 'AR31'],
  ['항차', '영문·숫자. 앞자리 0을 지키려면 텍스트로 입력합니다.', '0509'],
  ['선박명', '30자 이내. 공개 저장소에는 실제 선박명을 넣지 않습니다.', '가상해운31호'],
  ['화물', '컨테이너·벌크·철재는 필요 인원 기본값(6·4·5명)을 채웁니다.', '벌크'],
  ['선석', '30자 이내. 비우면 등록할 수 없습니다.', '2선석'],
  ['검수일', 'YYYY-MM-DD. 등록하는 달의 날짜여야 합니다.', '2026-05-09'],
  ['시작 · 종료', 'HH:MM 24시간. 종료가 시작보다 이르면 다음 날입니다. 최대 12시간.', '21:00 · 03:00'],
  ['근무조', 'A~E. 그날 밤 야간조입니다.', 'C'],
  ['예상 강도', '1~5. 물량·날씨·대기 시간을 보고 관리자가 정합니다.', '3'],
  ['', '', ''],
  ['자정 이후 시작', '검수일은 달력 날짜를 쓰고 근무조는 전날 밤 조를 씁니다.', '2026-05-11 01:00 → 10일 밤 조'],
  ['예시 행', '2·3행은 가상 예시입니다. 지우고 쓰세요.', ''],
  ['개인정보', '근무자 이름, 수면·피로·검사 자료는 이 파일에 넣지 않습니다.', ''],
]

// ── 2. 5월 시연용 ──────────────────────────────────────────────
// 앱 기본 일정(AR01 컨테이너 6명 · AR02 벌크 4명, 매일 밤 한 척)에 두 번째 선박을 얹는다.
// 한 조는 10명이다. 벌크(4명)를 더하면 AR02 밤은 2명 남고 AR01 밤은 남는 사람이 없다.
// 철재(5명)를 AR01 밤에 더하면 1명이 모자란다.
export const demoRows = [
  row('AR11', '0503', v('11'), '벌크', '5선석', 3, '21:00', '03:00', 3),
  row('AR01', '0507', v('01'), '컨테이너', '1선석', 7, '19:00', '06:00', 4), // 이미 있는 항차
  row('AR12', '0512', v('12'), '벌크', '2선석', 12, '21:00', '02:00', 3),
  row('AR13', '0514', v('13'), '벌크', '5선석', 14, '22:00', '04:00', 3), // AR01 밤 · 여유 0명
  row('AR14', '0518', v('14'), '벌크', '2선석', 18, '20:00', '03:00', 3),
  row('AR15', '0520', v('15'), '철재', '4선석', 20, '21:00', '04:00', 4), // AR01 밤 · 1명 부족
  row('AR16', '0521', v('16'), '벌크', '2선석', 21, '20:30', '02:30', 3),
  row('AR17', '0524', v('17'), '벌크', '5선석', 24, '19:30', '01:30', 3),
  row('AR18', '0525', v('18'), '벌크', '', 25, '22:00', '04:00', 3), // 선석 빈칸
  row('AR19', '0527', v('19'), '벌크', '2선석', 27, '21:30', '03:30', 3),
  row('AR20', '0530', v('20'), '벌크', '5선석', 30, '22:00', '05:00', 3),
  row('AR21', '0601', v('21'), '벌크', '2선석', 1, '21:00', '03:00', 3, groupAt(1), 6), // 다음 달
]
export const demoExpected = [
  '등록 가능', '중복 항차', '등록 가능', '등록 가능', '등록 가능', '등록 가능',
  '등록 가능', '등록 가능', '필수 항목 누락', '등록 가능', '등록 가능', '5월 날짜 확인',
]
const demoGuide = [
  ['행', '선박', '확인할 점', '앱 결과'],
  ...demoRows.map((r, i) => [
    i + 2,
    r[0] + '-' + r[1],
    [
      'AR02 밤에 벌크 추가 · 2명 여유',
      '앱 기본 일정에 이미 있는 항차',
      'AR02 밤에 벌크 추가 · 2명 여유',
      'AR01 밤에 벌크 추가 · 여유 0명',
      'AR02 밤에 벌크 추가 · 2명 여유',
      'AR01 밤에 철재 추가 · 1명 부족',
      'AR02 밤에 벌크 추가 · 2명 여유',
      'AR02 밤에 벌크 추가 · 2명 여유',
      '선석 빈칸 · 앱에서 채우면 등록 가능',
      'AR02 밤에 벌크 추가 · 2명 여유',
      'AR02 밤에 벌크 추가 · 2명 여유',
      '6월 일정 · 5월 등록에서 제외',
    ][i],
    demoExpected[i],
  ]),
  ['', '', '', ''],
  ['사용법', '쉼표 비즈 4월 화면 → 근무 편성 → 다음 달(5월) 선박 일정 등록 → 엑셀 열기', '', ''],
  ['주의', '모든 선박·일정은 가상 자료입니다.', '', ''],
]

// ── 3. 터미널 선석배정 내려받기 형식 ─────────────────────────────
// 컨테이너 터미널 누리집의 선석 배정 현황 엑셀과 비슷한 열 구성이다. 선박·선사 모두 가상이다.
export const terminalHeader = [
  '선석', '모선항차', '선박명', '선사항차', '선사', '입항 일시', '출항 일시',
  '작업 시작일시', '작업 완료일시', '반입 마감일시', '양하', '선적', 'S/H', '전배', '항로',
]
const t = (berth, voyage, name, line, arrive, leave, start, end, cutoff, dis, load, route) => [
  berth, voyage, name, line.slice(-1) + voyage.slice(-3), line, arrive, leave, start, end, cutoff, dis, load, '', '', route,
]
export const terminalRows = [
  t('2', 'VORI-012', 'VIRTUAL ORION', '가상선사A', '2026/05/12 17:00', '2026/05/13 08:00', '2026/05/12 18:30', '2026/05/13 05:30', '2026/05/12 06:00', 420, 380, '동남아'),
  t('4', 'VCOR-008', 'VIRTUAL CORAL', '가상선사B', '2026/05/13 07:00', '2026/05/13 18:00', '2026/05/13 08:00', '2026/05/13 16:00', '2026/05/12 18:00', 300, 250, '중국'),
  t('5', 'VPEA-021', 'VIRTUAL PEARL', '가상선사C', '2026/05/16 00:00', '2026/05/16 11:00', '2026/05/16 01:00', '2026/05/16 09:00', '2026/05/15 12:00', 210, 190, '일본'),
  t('2', 'VAUR-015', 'VIRTUAL AURORA', '가상선사A', '2026/05/18 19:00', '2026/05/20 04:00', '2026/05/18 20:00', '2026/05/20 02:00', '2026/05/18 08:00', 1100, 1000, '미주'),
  t('4', 'VLUN-031', 'VIRTUAL LUNA', '가상선사B', '2026/05/21 18:00', '2026/05/22 06:00', '2026/05/21 19:00', '2026/05/22 04:00', '2026/05/21 06:00', '', '', '중국'),
  t('5', 'VSOL-007', 'VIRTUAL SOLAR', '가상선사C', '2026/05/23 20:00', '2026/05/24 07:00', '2026/05/23 21:00', '2026/05/24 05:00', '2026/05/23 08:00', 520, 480, '동남아'),
  t('5', 'VCOR-009', 'VIRTUAL CORAL', '가상선사B', '2026/05/25 18:00', '미정', '미정', '미정', '2026/05/25 06:00', 260, 240, '중국'),
  t('', 'VMER-019', 'VIRTUAL MERIDIAN', '가상선사A', '2026/05/26 21:00', '2026/05/27 06:00', '2026/05/26 22:00', '2026/05/27 04:00', '2026/05/26 10:00', 230, 210, '일본'),
  t('2', 'VNOV-044', 'VIRTUAL NOVA', '가상선사C', '2026/05/28 06:00', '2026/05/28 19:00', '2026/05/28 06:30', '2026/05/28 17:30', '2026/05/27 18:00', 480, 450, '동남아'),
  t('4', 'VZEN-003', 'VIRTUAL ZENITH', '가상선사B', '2026/05/29 14:00', '2026/05/30 03:00', '2026/05/29 15:00', '2026/05/30 01:00', '2026/05/29 03:00', 330, 290, '중국'),
]

export function build() {
  return {
    'ship-schedule-template.xlsx': workbook([
      { name: '선박 일정', rows: [headings, ...templateRows], widths: appWidths },
      { name: '작성 안내', rows: guide, widths: [16, 64, 30] },
    ]),
    'ship-schedule-2026-05-demo.xlsx': workbook([
      { name: '선박 일정', rows: [headings, ...demoRows], widths: appWidths },
      { name: '시연 안내', rows: demoGuide, widths: [8, 14, 40, 16] },
    ]),
    'terminal-berth-2026-05.xlsx': workbook([
      {
        name: '선석배정',
        rows: [['선석 배정 현황 · 2026년 5월 · 가상 자료'], terminalHeader, ...terminalRows],
        widths: [6, 11, 18, 10, 11, 17, 17, 17, 17, 17, 7, 7, 5, 5, 8],
        titleRow: 1,
        headerRow: 2,
      },
    ]),
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const dir = new URL('../public/samples/', import.meta.url)
  mkdirSync(dir, { recursive: true })
  for (const [name, bytes] of Object.entries(build())) {
    writeFileSync(new URL(name, dir), bytes)
    console.log('public/samples/' + name, bytes.length + 'B')
  }
}
