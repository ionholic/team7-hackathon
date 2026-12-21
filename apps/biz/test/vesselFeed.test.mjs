import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseVesselFeed } from '../src/vesselFeed.ts'
import { fetchVesselFeed } from '../scripts/vessel-feed.mjs'

const sample = {
  source: '터미널 선석배정표',
  url: 'https://example.com/vessels?year=2026&month=12&day=20',
  fetchedAt: '2026-12-21T22:00:00+09:00',
  vessels: [{ id: 'demo-1', name: '가상 선박', berth: '가상 10', eta: '2026-12-21T22:30:30+09:00' }],
}

test('예정시각과 실제시각을 독립적으로 읽고 누락값은 채우지 않는다', () => {
  const parsed = parseVesselFeed(sample)
  assert.deepEqual(parsed, sample)
  assert.notEqual(parsed, sample)
  assert.notEqual(parsed.vessels[0], sample.vessels[0])
  assert.equal(Object.hasOwn(parsed.vessels[0], 'ata'), false)

  const actual = '2026-12-21T21:59:00+09:00'
  const withActual = parseVesselFeed({ ...sample, vessels: [{ ...sample.vessels[0], ata: actual }] })
  assert.equal(withActual.vessels[0].eta, sample.vessels[0].eta)
  assert.equal(withActual.vessels[0].ata, actual)
  assert.deepEqual(parseVesselFeed({ ...sample, vessels: [] }).vessels, [])
})

test('화이트리스트 밖 필드, 중복 식별자, 잘못된 URL과 시각을 거부한다', () => {
  const [vessel] = sample.vessels
  for (const eta of [
    '2026-02-29T10:00:00+09:00',
    '2026-12-21T24:00:00+09:00',
    '2026-12-21T10:00:00Z',
    '2026-12-21T10:00:00',
  ]) {
    assert.throws(() => parseVesselFeed({ ...sample, vessels: [{ ...vessel, eta }] }), /한국시간/)
  }
  assert.throws(() => parseVesselFeed({ ...sample, url: 'javascript:alert(1)' }), /HTTPS/)
  assert.throws(() => parseVesselFeed({ ...sample, url: 'https://a:b@example.com' }), /HTTPS/)
  assert.throws(() => parseVesselFeed({ ...sample, extra: true }), /지원하지 않는 필드/)
  assert.throws(
    () => parseVesselFeed({ ...sample, vessels: [{ ...vessel, extra: '삭제 대상' }] }),
    /필드/,
  )
  assert.throws(() => parseVesselFeed({ ...sample, vessels: [vessel, vessel] }), /중복/)
  assert.throws(
    () => parseVesselFeed({ ...sample, vessels: [{ ...vessel, ata: null }] }),
    /실제 도착시각/,
  )
  assert.throws(() => parseVesselFeed({ ...sample, vessels: [{ ...vessel, name: '선�박' }] }), /선박명/)
})

function fixturePage(page, total) {
  const firstIndex = (page - 1) * 20
  const rows = Array.from({ length: Math.min(20, total - firstIndex) }, (_, row) => {
    const voyage = `DEMO${firstIndex + row + 1}`
    const eta = `2026/12/2${page} 22:30:00`
    const etd = `2026/12/2${page + 1} 01:00:00`
    return `<tr class="departure"><td>${voyage}<td>10<td><font>${eta}</td><td>${etd}
      <td><font>2026/12/19 10:00:00</td><td>가상 &amp; 선박</tr>`
  })
  return `<input type=text name="year" value='2026'><input type=text name="month" value='12'>
    <input type=text name="day" value='20'><input type="hidden" name=currentPage value=${page}>
    Total : <b><font color=red>${total}</font></b>
    <table><tr class="list_td8"><td>터미널<BR>항차</td><td>선석</td><td>접안예정<BR>일시</td>
      <td>출항예정<BR>일시</td><td>Closing Time</td><td>모선명</td></tr>${rows.join('')}</table>`
}

test('KIT 공개 페이지의 전체 항차와 출처를 정규화한다', async ({ mock }) => {
  const visited = []
  mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input)
    visited.push(url)
    assert.equal(url.hostname, 'info.kitl.com')
    assert.equal(options.credentials, 'omit')
    const page = Number(url.searchParams.get('currentPage') ?? 1)
    return new Response(fixturePage(page, 21), {
      headers: { 'content-type': 'text/html; charset=UTF-8' },
    })
  })

  const feed = await fetchVesselFeed()
  assert.equal(feed.vessels.length, 21)
  assert.equal(visited.length, 2)
  assert.equal(visited[1].searchParams.get('currentPage'), '2')
  assert.equal(visited[1].searchParams.get('day'), '20')
  assert.equal(new URL(feed.url).searchParams.get('day'), '20')
  assert.deepEqual(feed.vessels.at(-1), {
    id: 'kitl-DEMO21',
    name: '가상 & 선박',
    berth: '10',
    eta: '2026-12-22T22:30:00+09:00',
    etd: '2026-12-23T01:00:00+09:00',
    voyage: 'DEMO21',
  })
  assert.equal(
    feed.vessels.some((vessel) => Object.hasOwn(vessel, 'ata')),
    false,
  )
})

test('조회 실패와 페이지 단절을 가상 데이터로 포장하지 않는다', async ({ mock }) => {
  const fetch = mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }))
  await assert.rejects(fetchVesselFeed, /503/)

  fetch.mock.mockImplementation(
    async () =>
      new Response(fixturePage(1, 21), {
        headers: { 'content-type': 'text/html; charset=UTF-8' },
      }),
  )
  await assert.rejects(fetchVesselFeed, /조회 중/)
})
