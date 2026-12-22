export type Vessel = {
  id: string
  name: string
  berth: string
  eta: string
  etd?: string
  status?: '접안 중' | '출항 완료' | '예정'
  boxes?: number
  inBoxes?: number
  outBoxes?: number
  voyage?: string
}

export type VesselFeed = {
  source: string
  url: string
  fetchedAt: string
  vessels: Vessel[]
}

function record(value: unknown, allowed: readonly string[], label: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label}은 객체여야 합니다.`)
  }
  if (Object.keys(value).some((key) => !allowed.includes(key))) {
    throw new Error(`${label}에 지원하지 않는 필드가 있습니다.`)
  }
  return value as Record<string, unknown>
}

function text(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim() || /[\u0000-\u001f\u007f\ufffd]/u.test(value)) {
    throw new Error(`${label}에 유효한 문자열이 필요합니다.`)
  }
  return value.trim()
}

function kst(value: unknown, label: string): string {
  const timestamp = text(value, label)
  const parts = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?\+09:00$/.exec(
    timestamp,
  )
  if (parts) {
    const day = new Date(`${parts[1]}T00:00:00Z`)
    if (Number.isFinite(day.valueOf()) && day.toISOString().slice(0, 10) === parts[1]) return timestamp
  }
  throw new Error(`${label}은 +09:00 오프셋을 포함한 유효한 한국시간이어야 합니다.`)
}

function sourceUrl(value: unknown): string {
  const address = text(value, '출처 URL')
  try {
    const url = new URL(address)
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href
  } catch {
    // Report the same validation message for malformed URLs.
  }
  throw new Error('출처 URL은 인증 정보가 없는 HTTPS 주소여야 합니다.')
}

export function parseVesselFeed(raw: unknown): VesselFeed {
  const feed = record(raw, ['source', 'url', 'fetchedAt', 'vessels'], '선석배정 자료')
  const source = text(feed.source, '출처')
  const url = sourceUrl(feed.url)
  const fetchedAt = kst(feed.fetchedAt, '조회시각')
  if (!Array.isArray(feed.vessels)) throw new Error('항차 목록은 배열이어야 합니다.')

  const vessels: Vessel[] = []
  const ids = new Set<string>()
  for (const item of feed.vessels) {
    const label = `항차 ${vessels.length + 1}`
    const row = record(
      item,
      ['id', 'name', 'berth', 'eta', 'etd', 'status', 'boxes', 'inBoxes', 'outBoxes', 'voyage'],
      label,
    )
    const vessel: Vessel = {
      id: text(row.id, `${label} 식별자`),
      name: text(row.name, `${label} 선박명`),
      berth: text(row.berth, `${label} 선석`),
      eta: kst(row.eta, `${label} 예정시각`),
    }
    if (ids.has(vessel.id)) throw new Error(`${label} 식별자가 중복되었습니다.`)
    if (row.etd !== undefined) vessel.etd = kst(row.etd, `${label} 출항 예정시각`)
    if (vessel.etd && Date.parse(vessel.etd) <= Date.parse(vessel.eta)) throw Error('출항 시각 오류')
    if (row.status !== undefined) {
      if (row.status !== '접안 중' && row.status !== '출항 완료' && row.status !== '예정')
        throw Error('상태 오류')
      vessel.status = row.status
    }
    if (row.boxes !== undefined) {
      if (
        typeof row.boxes !== 'number' ||
        !Number.isSafeInteger(row.boxes) ||
        row.boxes < 0 ||
        row.boxes > 999999
      )
        throw Error('물량 오류')
      vessel.boxes = row.boxes
    }
    if (row.inBoxes !== undefined || row.outBoxes !== undefined) {
      const { inBoxes, outBoxes } = row
      if (
        typeof inBoxes !== 'number' ||
        typeof outBoxes !== 'number' ||
        !Number.isSafeInteger(inBoxes) ||
        !Number.isSafeInteger(outBoxes) ||
        inBoxes < 0 ||
        outBoxes < 0 ||
        inBoxes + outBoxes !== vessel.boxes
      )
        throw Error('IN/OUT 물량 오류')
      vessel.inBoxes = inBoxes
      vessel.outBoxes = outBoxes
    }
    if (row.voyage !== undefined) vessel.voyage = text(row.voyage, `${label} 항차번호`)
    ids.add(vessel.id)
    vessels.push(vessel)
  }

  return { source, url, fetchedAt, vessels }
}
