import { strFromU8, unzipSync } from 'fflate'

// 첫 시트의 물리 파일명이나 XML 접두사에 의존하지 않는다. 셀 수식을 실행하지 않는다.
function parse(bytes: Uint8Array) {
  const doc = new DOMParser().parseFromString(strFromU8(bytes), 'application/xml')
  if (doc.getElementsByTagNameNS('*', 'parsererror').length || doc.doctype)
    throw Error('엑셀 문서 형식을 확인하세요.')
  return doc
}
function elements(parent: Document | Element, tag: string) {
  return Array.from(parent.getElementsByTagNameNS('*', tag))
}
export type WorkbookTab = { name: string; rows: string[][] }
export function workbookTabs(bytes: Uint8Array): WorkbookTab[] {
  if (bytes.length > 2_000_000) throw Error('2MB 이하 파일을 사용하세요.')
  let total = 0
  const files = unzipSync(bytes, {
    filter(file) {
      if (
        !/^xl\/(_rels\/workbook\.xml\.rels|(workbook|sharedStrings|worksheets\/sheet\d+)\.xml)$/.test(
          file.name,
        )
      )
        return false
      total += file.originalSize
      if (total > 4_000_000) throw Error('시트 용량이 큽니다. 필요한 표만 다른 파일로 저장하세요.')
      return true
    },
  })
  const src = files['xl/workbook.xml'],
    refs = files['xl/_rels/workbook.xml.rels']
  if (!src || !refs) throw Error('엑셀 시트 정보를 찾지 못했습니다.')
  const workbook = parse(src)
  if (['true', '1'].includes(elements(workbook, 'workbookPr')[0]?.getAttribute('date1904') || ''))
    throw Error('1900 날짜 체계로 저장한 엑셀을 사용하세요.')
  const paths = new Map(
    elements(parse(refs), 'Relationship').map((rel) => {
      const target = (rel.getAttribute('Target') || '').replace(/^\/?xl\//, '').replace(/^\.\//, '')
      return [rel.getAttribute('Id'), 'xl/' + target]
    }),
  )
  const strs = files['xl/sharedStrings.xml']
  const strings = strs
    ? elements(parse(strs), 'si').map((si) =>
        elements(si, 't')
          .map((t) => t.textContent)
          .join(''),
      )
    : []
  const tabs: WorkbookTab[] = []
  for (const sheet of elements(workbook, 'sheet')) {
    if (['hidden', 'veryHidden'].includes(sheet.getAttribute('state') || '')) continue
    const id =
      sheet.getAttributeNS(
        'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
        'id',
      ) ?? sheet.getAttribute('r:id')
    const path = paths.get(id)
    if (!path || !/^xl\/worksheets\/sheet\d+\.xml$/.test(path) || !files[path]) continue
    const rows: string[][] = []
    for (const row of elements(parse(files[path]), 'row')) {
      const fields: string[] = Array(26).fill('')
      for (const cell of elements(row, 'c')) {
        const key = cell.getAttribute('r')?.match(/^([A-Z])\d+$/)?.[1]
        if (!key) continue
        const type = cell.getAttribute('t')
        let text = elements(cell, 'v')[0]?.textContent ?? ''
        if (type === 'inlineStr')
          text = elements(cell, 't')
            .map((t) => t.textContent)
            .join('')
        if (type === 's') text = text === '' ? '' : (strings[+text] ?? '')
        if (type === 'e') text = ''
        fields[key.charCodeAt(0) - 65] = text.trim()
      }
      if (fields.some(Boolean)) rows.push(fields)
    }
    if (rows.length) tabs.push({ name: sheet.getAttribute('name') || '일정', rows })
  }
  if (!tabs.length) throw Error('값이 있는 시트를 확인하세요.')
  return tabs
}

export function dayCell(value: string) {
  return /^\d{5}(?:\.0+)?$/.test(value)
    ? new Date((+value - 25569) * 86400000).toISOString().slice(0, 10)
    : value
}
export function timeCell(value: string) {
  if (!/^(?:0|0?\.\d+)(?:[eE]-?\d+)?$/.test(value) || +value >= 1) return value
  const minutes = Math.round(+value * 1440)
  if (minutes >= 1440) return value
  return [Math.floor(minutes / 60), minutes % 60].map((n) => String(n).padStart(2, '0')).join(':')
}
