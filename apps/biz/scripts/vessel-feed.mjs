import { randomUUID } from 'node:crypto'
import { rename, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseVesselFeed } from '../src/vesselFeed.ts'

const scheduleUrl = 'https://info.kitl.com/jsp/T01/sunsuk.jsp?mainType=T01&subType=01'
const source = '허치슨포트광양(KIT) 선석배정현황'
const pageSize = 20
const entities = { amp: '&', nbsp: ' ', quot: '"', apos: "'", lt: '<', gt: '>' }

function cellText(html) {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|nbsp|quot|apos|lt|gt);/g, (_, entity) => entities[entity])
    .replace(/\s+/g, ' ')
    .trim()
}

function cells(markup) {
  // The original leaves some </td> tags open. The next opening tag still marks each column.
  return markup
    .split(/<td\b[^>]*>/gi)
    .slice(1)
    .map(cellText)
}

function inputNumber(html, name) {
  return html.match(
    new RegExp(`<input\\b[^>]*\\bname=["']?${name}["']?\\s+[^>]*\\bvalue=["']?(\\d+)`, 'i'),
  )?.[1]
}

function plannedTime(value) {
  const match = /^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(value)
  if (!match) throw new Error('공개 선석배정표의 예정시각 형식이 바뀌었습니다.')
  return `${match[1]}-${match[2]}-${match[3]}T${match[4]}+09:00`
}

function readPage(document) {
  const html = document.replace(/<!--[\s\S]*?-->/g, '')
  const year = inputNumber(html, 'year')
  const month = inputNumber(html, 'month')?.padStart(2, '0')
  const day = inputNumber(html, 'day')?.padStart(2, '0')
  const page = Number(inputNumber(html, 'currentPage'))
  const total = Number(html.match(/Total\s*:\s*<b>\s*<font\b[^>]*>\s*(\d+)/i)?.[1])
  if (!year || !month || !day || !Number.isSafeInteger(page) || !Number.isSafeInteger(total)) {
    throw new Error('공개 선석배정표의 조회일과 페이지 정보를 확인할 수 없습니다.')
  }
  const header = /<tr\b[^>]*\bclass=["']list_td8["'][^>]*>([\s\S]*?)<\/tr\s*>/i.exec(html)
  if (!header) throw new Error('공개 선석배정표의 항차 목록을 찾을 수 없습니다.')
  const columns = cells(header[1])
  const [voyageIndex, berthIndex, etaIndex, etdIndex, nameIndex] = [
    '터미널항차',
    '선석',
    '접안예정일시',
    '출항예정일시',
    '모선명',
  ].map((label) => columns.indexOf(label))
  if ([voyageIndex, berthIndex, etaIndex, etdIndex, nameIndex].includes(-1)) {
    throw new Error('공개 선석배정표의 항차 항목이 바뀌었습니다.')
  }
  const afterHeader = html.slice(header.index + header[0].length)
  const tableEnd = afterHeader.search(/<\/table\s*>/i)
  if (tableEnd < 0) throw new Error('공개 선석배정표의 끝을 확인할 수 없습니다.')
  const rows = [...afterHeader.slice(0, tableEnd).matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi)]
  const vessels = rows.map(([, row]) => {
    const fields = cells(row)
    if (fields.length !== columns.length || !/^[0-9A-Z]+$/.test(fields[voyageIndex])) {
      throw new Error('공개 선석배정표의 항차번호 또는 항목 수를 확인할 수 없습니다.')
    }
    const voyage = fields[voyageIndex]
    const departure = fields[etdIndex]
    return {
      id: `kitl-${voyage}`,
      name: fields[nameIndex],
      berth: fields[berthIndex],
      eta: plannedTime(fields[etaIndex]),
      ...(departure ? { etd: plannedTime(departure) } : {}),
      voyage,
    }
  })
  return { year, month, day, total, page, vessels }
}

async function fetchPage(url, signal) {
  const response = await fetch(url, {
    credentials: 'omit',
    redirect: 'error',
    headers: { Accept: 'text/html' },
    signal,
  })
  if (!response.ok) throw new Error(`광양항 공개 선석배정표 응답 오류 (${response.status})`)
  const contentType = response.headers.get('content-type') ?? ''
  if (!/^text\/html\b/i.test(contentType))
    throw new Error('공개 선석배정표가 HTML로 응답하지 않았습니다.')
  const encoding = contentType.match(/charset\s*=\s*["']?([\w-]+)/i)?.[1] ?? 'euc-kr'
  const html = new TextDecoder(encoding).decode(await response.arrayBuffer())
  return readPage(html)
}

export async function fetchVesselFeed() {
  const signal = AbortSignal.timeout(8_000)
  const first = await fetchPage(scheduleUrl, signal)
  const { year, month, day, total } = first
  if (
    total < 1 ||
    total > 500 ||
    first.page !== 1 ||
    first.vessels.length !== Math.min(total, pageSize)
  ) {
    throw new Error('공개 선석배정표의 첫 페이지에서 항차 수를 확인할 수 없습니다.')
  }
  const url = new URL(scheduleUrl)
  url.searchParams.set('year', year)
  url.searchParams.set('month', month)
  url.searchParams.set('day', day)

  const vessels = [...first.vessels]
  for (let page = 2; page <= Math.ceil(total / pageSize); page++) {
    const nextUrl = new URL(url)
    nextUrl.searchParams.set('currentPage', String(page))
    nextUrl.searchParams.set('startPage', '1')
    const next = await fetchPage(nextUrl, signal)
    const expectedRows = Math.min(pageSize, total - vessels.length)
    if (
      next.page !== page ||
      next.total !== total ||
      next.vessels.length !== expectedRows ||
      next.year !== year ||
      next.month !== month ||
      next.day !== day
    ) {
      throw new Error('조회 중 공개 선석배정표가 바뀌었습니다. 다시 조회해 주세요.')
    }
    vessels.push(...next.vessels)
  }

  const kstOffsetMs = 9 * 60 * 60 * 1000
  const fetchedAt = new Date(Date.now() + kstOffsetMs).toISOString().slice(0, 19) + '+09:00'
  return parseVesselFeed({
    source,
    url: url.href,
    fetchedAt,
    vessels: vessels.sort((a, b) => a.eta.localeCompare(b.eta)),
  })
}

async function run(output) {
  const feed = await fetchVesselFeed()
  const json = `${JSON.stringify(feed, null, 2)}\n`
  if (!output) {
    process.stdout.write(json)
    return
  }
  const path = resolve(output)
  const temporary = `${path}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, json, { flag: 'wx' })
    await rename(temporary, path)
  } finally {
    await rm(temporary, { force: true })
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (process.argv.length > 3)
      throw new Error('사용법: node scripts/vessel-feed.mjs [저장할 JSON 경로]')
    await run(process.argv[2])
  } catch (error) {
    console.error(`광양항 선석배정 동기화 실패: ${error.message}`)
    process.exitCode = 1
  }
}
