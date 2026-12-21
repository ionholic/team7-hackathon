// 브라우저에서 실제 XLSX를 열고 미리보기, 다운로드, 편성과 중복 검사를 대조한다.
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolve, join } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
const base = fileURLToPath(new URL('..', import.meta.url))
const req = createRequire(import.meta.url)
const { chromium } = req(
  req.resolve('playwright', {
    paths: [base, join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node')],
  }),
)
const html = process.argv[2] || join(base, 'dist/index.html')
const docs = ['plan', 'berths', 'check'].map(
  (k, i) => process.argv[3 + i] || join(base, 'fixtures', 'ship-' + k + '.xlsx'),
)
const url = pathToFileURL(resolve(html)).href
const expected = JSON.parse(readFileSync(join(base, 'fixtures/boundaries.json'), 'utf8'))
const csv = (month) =>
  Papa.parse(readFileSync(join(base, 'fixtures/sailing-' + month + '.csv'), 'utf8'), {
    skipEmptyLines: true,
  }).data.slice(1)
const browser = await chromium.launch({
  headless: true,
  ...(existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' }),
})
try {
  const errors = []
  const p = await browser.newPage({
    viewport: { width: 1380, height: 950 },
    locale: 'ko-KR',
    timezoneId: 'America/New_York',
    reducedMotion: 'reduce',
  })
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route(/^https?:/i, (r) => {
    errors.push(r.request().url())
    return r.abort()
  })
  p.setDefaultTimeout(4000)
  const btn = (n) => p.getByRole('button', { name: n, exact: true }).first()
  const click = (n) => btn(n).click()
  const text = async (q) => (await p.locator(q).first().innerText()).replace(/\s+/g, '')
  const capture = async (name) => {
    if (process.env.BIZ_CAPTURE)
      await p.screenshot({ path: join(process.env.BIZ_CAPTURE, 'ship-' + name + '.png') })
  }
  const drop = p.getByLabel('가상 엑셀 선택')
  const tabs = p.getByLabel('등록할 시트')
  const file = (n) => p.getByLabel('선박 일정 파일').setInputFiles(docs[n])
  const rows = () =>
    p
      .locator('.importRow')
      .evaluateAll((items) =>
        items.map((li) => Array.from(li.querySelectorAll('input'), (c) => c.value)),
      )
  const loaded = async (n) => {
    await p.waitForFunction(
      (n) =>
        document.querySelectorAll('.importRow').length === n ||
        document.querySelector('dialog [role=alert]'),
      n,
    )
    assert.equal(await p.locator('.importRow').count(), n, (await text('dialog')).slice(0, 420))
    return rows()
  }
  const open = () => click('선박 일정 등록')
  const count = async (n) => assert(await btn('유효 일정 ' + n + '건 등록').isEnabled())
  const fit = async () =>
    assert.equal(await p.locator('dialog .body').evaluate((el) => el.scrollWidth - el.clientWidth), 0)
  await p.goto(url + '#plan')
  await open()
  for (let i = 0; i < 3; i++) {
    await drop.selectOption(String(i))
    const event = p.waitForEvent('download')
    await p.getByRole('link', { name: '엑셀 받기' }).click()
    const download = await event
    assert.deepEqual(readFileSync(await download.path()), readFileSync(docs[i]))
  }
  await file(2)
  assert.deepEqual(await loaded(13), csv('may'))
  const status = await p.locator('.importRow b').allInnerTexts()
  assert.deepEqual(
    status.map((t) => t.split(' · ').at(-1).trim()),
    expected.importMay,
  )
  await tabs.selectOption('1')
  assert.deepEqual(await loaded(2), csv('june'))
  await drop.selectOption('0')
  await click('엑셀 미리보기')
  const may = await loaded(16)
  await count(16)
  assert.deepEqual(may[1], [
    'AR12',
    '0507',
    '가상해운12호',
    '철재',
    '4선석',
    '2026-05-07',
    '19:30',
    '03:30',
    'A',
    '4',
  ])
  assert.equal(may[3][7], '00:00')
  assert.equal(await tabs.locator('option').count(), 2)
  assert.match(await text('.shipTotal'), /4~5점8건/)
  await capture('import')
  await fit()
  for (const width of [320, 390, 768]) {
    await p.setViewportSize({ width, height: 840 })
    await fit()
    if (width === 390) await capture('mobile')
  }
  await p.setViewportSize({ width: 1380, height: 950 })
  await tabs.selectOption('1')
  assert(await btn('유효 일정 0건 등록').isDisabled())
  await tabs.selectOption('0')
  await click('닫기')
  assert.match(await text('.planGrid'), /선박31건/)
  await open()
  await file(0)
  assert.deepEqual(await loaded(16), may)
  await click('유효 일정 16건 등록')
  assert.match(await text('.planGrid'), /선박47건/)
  await click('5월 7일')
  assert.match(await text('.planDay'), /19:30A조1명부족.*11명.*가상해운12호/)
  await capture('gap')
  await p.reload()
  await open()
  await file(0)
  await loaded(16)
  assert(await btn('유효 일정 0건 등록').isDisabled())
  await click('닫기')
  await p.getByLabel('편성 월').selectOption('5')
  await open()
  await file(0)
  const june = await loaded(16)
  assert.equal(await tabs.inputValue(), '1')
  assert.equal(june[0][5], '2026-06-01')
  assert.match(await text('.shipTotal'), /4~5점9건/)
  await click('유효 일정 16건 등록')
  assert.match(await text('.planGrid'), /선박46건/)
  await p.goto(url + '#data')
  assert.match(await text('.dataKpi'), /50명.*366건.*10척.*182건/)
  console.log(
    '선박 일정 5·6월 각 16건, 항차 0507, 시트 전환, 동시 수요 11명, 다운로드 3종과 표본 유지 통과',
  )
  await p.goto(url + '#plan')
  await p.getByLabel('편성 월').selectOption('4')
  await open()
  await file(1)
  const berth = await loaded(8)
  assert.match(await text('.shipSheet'), /야간검수8건.*제외한3건.*물량이비어있는1척/)
  assert.deepEqual(berth[0], [
    'VORI',
    '012',
    'VIRTUAL ORION',
    '컨테이너',
    '2선석',
    '2026-05-12',
    '19:00',
    '05:30',
    'A',
    '4',
  ])
  assert.deepEqual(berth[1].slice(5), ['2026-05-16', '01:00', '06:00', 'D', '3'])
  assert.deepEqual(
    berth.slice(2, 4).map((v) => v[1]),
    ['015-1', '015-2'],
  )
  await count(7)
  await capture('terminal')
  const row = p.locator('.importRow').nth(6)
  await click('제외 1건 보기')
  assert(await row.evaluate((el) => document.activeElement === el))
  await row.getByLabel('선석').fill('6선석')
  assert.match(await row.innerText(), /선석 시간 중복/)
  await row.getByLabel('선석').fill('2선석')
  await count(8)
  await click('유효 일정 8건 등록')
  assert.match(await text('.planGrid'), /선박55건/)
  console.log('터미널 10행 → 8구간, 최초 7건 등록 가능, 선석 중복 제외와 보완 후 8건 등록 통과')
  await open()
  await file(2)
  assert.deepEqual(await loaded(13), csv('may'))
  await count(2)
  assert.equal(await p.locator('.importRow b').filter({ hasText: '선석 시간 중복' }).count(), 3)
  await p.getByLabel('선박 일정 파일').setInputFiles({
    name: '잘못된파일.xlsx',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from('empty'),
  })
  await p.locator('dialog [role=alert]').waitFor()
  assert.equal(await p.locator('.importRow').count(), 0)
  assert(await btn('유효 일정 0건 등록').isDisabled())
  assert.deepEqual(errors, [])
  console.log('검증 XLSX 15행 전 셀 CSV 일치, 5월 정상 4건·오류 9건, 파일 오류·외부 요청 차단 통과')
} finally {
  await browser.close()
}
