// 별도 브라우저 문맥으로 실행해 발표에 쓰는 저장소를 건드리지 않는다.
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolve, join } from 'node:path'
import { readFileSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
const root = fileURLToPath(new URL('..', import.meta.url))
const require = createRequire(import.meta.url)
const { chromium } = require(
  require.resolve('playwright', {
    paths: [
      root,
      process.cwd(),
      join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node'),
    ],
  }),
)
const url = pathToFileURL(resolve(process.argv[2] || join(root, 'dist/index.html'))).href
const csvDir = resolve(process.argv[3] || join(root, 'fixtures'))
const csv = join(csvDir, 'sailing-may.csv')
const expected = JSON.parse(readFileSync(join(root, 'fixtures/boundaries.json'), 'utf8'))
const browser = await chromium.launch({
  headless: true,
  ...(existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' }),
})
try {
  const p = await browser.newPage({
    viewport: { width: 1380, height: 930 },
    timezoneId: 'Asia/Seoul',
    locale: 'ko-KR',
    reducedMotion: 'reduce',
  })
  const errors = [],
    requests = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route(/^https?:/i, (r) => {
    requests.push(r.request().method())
    return r.abort()
  })
  p.setDefaultTimeout(4500)
  const el = (s) => p.locator(s).first()
  const button = (name) => p.getByRole('button', { name, exact: true }).first()
  const text = async (s = 'body') => (await el(s).innerText()).replace(/\s/g, '')
  const snap = async (name) => {
    if (process.env.BIZ_CAPTURE)
      await p.screenshot({ path: join(process.env.BIZ_CAPTURE, name + '.png') })
  }
  async function loadSheet(file = csv) {
    await button('선박 일정 등록').click()
    await p.getByLabel('선박 일정 파일').setInputFiles(file)
    await p.locator('.importRow').last().waitFor()
  }
  await p.goto(url + '#plan')
  await loadSheet()
  assert.deepEqual(
    (await p.locator('.importRow b').allInnerTexts()).map((t) => t.split(' · ').at(-1).trim()),
    expected.importMay,
  )
  await snap('biz-import')
  await button('유효 일정 4건 등록').click()
  await p.getByText('가상빛결71호', { exact: true }).first().waitFor()
  assert.match(await text(), /선박35건/)
  await button('5월 31일').click()
  assert.match(await text('.planDay'), /가상달결31호.*22:00–익일06:00/)
  await p.reload()
  await loadSheet()
  assert(await button('유효 일정 0건 등록').isDisabled())
  assert.equal(await p.locator('.importRow b').filter({ hasText: '중복 항차' }).count(), 6)
  console.log('5월 CSV 4건 등록, 9건 제외, 익일 표시 및 재등록 0건 확인')
  await p.goto('about:blank')
  await p.goto(url + '#data')
  assert.match(await text('.dataKpi'), /50명.*366건.*10척.*182건/)
  for (const [m, count] of [
    ['4', 180],
    ['5', 186],
  ]) {
    await p.getByLabel('표본 기간').selectOption(m)
    assert((await text('.dataKpi')).includes(count + '건'))
  }
  await p.getByLabel('표본 기간').selectOption('4')
  await button('근무·날씨').click()
  await p.getByLabel('예시 검색').fill('2026-04-02_GM001')
  assert.equal(await p.locator('.historyTable tbody tr').count(), 1)
  assert.match(await text('.historyTable'), /GM001.*8시간.*2시간.*1시간.*34점/)
  assert.doesNotMatch(await text('.historyTable'), /수면|피로|졸림/)
  await p.goto(url + '#port')
  await p.locator('[data-case="clear"]').click()
  const slide = p.getByRole('slider')
  await slide.press('Home')
  for (let i = 0; i < 2; i++) await slide.press('ArrowRight')
  assert.match(await text('.nightBoard .isNow'), /06:00퇴근/)
  await slide.press('ArrowRight')
  assert.match(await text('.nightBoard .isNow'), /06:15퇴근/)
  await p.locator('[data-case="shortage"]').click()
  assert.match(await text('.nightBoard .isNow'), /휴게없음/)
  assert.match(await text('.factorTiles'), /확보못함/)
  await button('변경 배정 전달').click()
  await button('근로자 화면 보기').click()
  await button('배정 확인 보내기').click()
  await button('02시 휴게 지원 요청').click()
  await button('관리자 화면').click()
  await button('투입 가능').click()
  await p.getByLabel('자격과 02시 도착 가능 여부를 확인했습니다.').check()
  await button('지원 확정').click()
  assert.match(await text('.nightBoard .isNow'), /휴게1시간/)
  assert.match(await text('.factorTiles'), /1시간확보/)
  assert.doesNotMatch(await text(), /내가느낀피로|근무전수면|나만보기/)
  await snap('biz-cover')
  await button('근로자 화면 보기').click()
  assert.match(await text(), /02:00에호출을맡을/)
  await p.goto(url + '#data')
  assert.match(await text('.dataKpi'), /366건/)
  await p.goto(url + '#plan')
  const jobButton = (vessel, name) =>
    p.locator('.job').filter({ hasText: vessel }).getByRole('button', { name })
  await button('5월 31일').click()
  await jobButton('가상달결31호', '휴게 지원 편성').click()
  await button('배정 및 조치 저장').click()
  await p.waitForURL('**#record')
  await p.goto(url + '#plan')
  await p.getByLabel('편성 월').selectOption('5')
  await loadSheet(join(csvDir, 'sailing-june.csv'))
  await button('유효 일정 2건 등록').click()
  await button('6월 1일').click()
  await jobButton('가상새벽01호', '검수 인원 편성').click()
  assert.equal(await p.locator('.picker input:disabled').count(), 7, '전월 검수 6명과 휴게 지원 1명')
  assert.equal(await p.locator('.picker label').filter({ hasText: '다른 선박 배정' }).count(), 6)
  assert.equal(await p.locator('.picker label').filter({ hasText: '휴게 지원 배정' }).count(), 1)
  assert(await button('배정 확정').isDisabled())
  await button('닫기').click()
  await jobButton('가상아침02호', '검수 인원 편성').click()
  assert.equal(await p.locator('.picker input:disabled').count(), 0)
  assert(await button('배정 확정').isEnabled())
  assert.equal(await p.locator('.picker label').filter({ hasText: '편성 0회' }).count(), 4)
  assert.equal(await p.locator('.picker label').filter({ hasText: '편성 1회' }).count(), 6)
  console.log('6월 CSV 2건 등록, 02시 전월 검수 6명·지원 1명 제외, 06시 10명 재선택 가능')
  await button('닫기').click()
  await p.goto(url + '#data')
  assert.match(await text('.dataKpi'), /50명.*366건.*10척.*182건/)
  assert.deepEqual(errors, [])
  assert.deepEqual(requests, [])
  console.log(
    '월별 표본, 지연 30분과 45분, 지원 요청·확정, 개인 화면 분리, 확정 이력 유지 통과 · 페이지 오류와 외부 요청 없음',
  )
} finally {
  await browser.close()
}
