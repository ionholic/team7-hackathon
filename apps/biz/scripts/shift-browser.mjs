// Run after starting shift-server.mjs. Supply a Playwright module path if installed externally.
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--disable-gpu'] })
try {
  const { default: assert } = await import('node:assert/strict')
  const errors = []
  const remote = process.env.SHIFT_PRODUCTION === '1'
  const worker = remote ? 'https://swimpyo.github.io/' : 'http://127.0.0.1:8292/',
    admin = remote ? 'https://ionholic.github.io/team7-hackathon/' : 'http://127.0.0.1:8291/'
  const open = async (w, url) => {
    const p = await b.newPage({
      viewport: { width: w, height: w > 800 ? 900 : 844 },
      isMobile: w < 800,
      hasTouch: w < 800,
    })
    p.setDefaultTimeout(remote ? 18000 : 4500)
    p.on('pageerror', (e) => errors.push(e.message))
    await p.route('**/*', (r) =>
      (remote &&
        r.request().url() ===
          'https://qvhaikojlfpzzmcaucke.supabase.co/rest/v1/rpc/swimpyo_shift_change') ||
      r.request().url().startsWith(worker) ||
      r.request().url().startsWith(admin)
        ? r.continue()
        : r.abort(),
    )
    await p.goto(url)
    return p
  }
  const press = async (p, txt) => {
    const t = p.getByText(txt, { exact: true }).first()
    await (p.viewportSize().width < 800 ? t.tap() : t.click())
  }
  const snap = async (p, name) => {
    await p.waitForTimeout(100)
    console.log(
      name,
      await p.evaluate(() => [
        document.documentElement.scrollWidth,
        document.body.innerText.slice(0, 55),
      ]),
    )
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), p.viewportSize().width)
  }
  for (const w of [390, 1440, 320, 768]) {
    const p = await open(w, worker + '#today')
    await press(p, '동의하지 않을게요')
    await press(p, '근무 조정')
    await snap(p, 'start' + w)
    await press(p, '근무 조정 요청하기')
    assert.equal(await p.locator('[data-share]:checked').count(), 0)
    const all = p.locator('[name=allShares]')
    await all.check()
    await p.locator('textarea[aria-label="추가 의견"]').fill('시연 <확인> 휴식 요청')
    if (w !== 1440) await all.uncheck()
    const expected =
      w === 1440
        ? ['status', 'sleepMinutes', 'fatigue', 'trend', 'note']
        : w === 390
          ? ['sleepMinutes', 'fatigue']
          : w === 768
            ? ['status', 'trend']
            : []
    if (w !== 1440) for (const k of expected) await p.locator('[name=' + k + ']').check()
    await snap(p, 'preview' + w)
    assert.equal((await p.locator('.sharePreview').innerText()).includes('시연 <확인>'), w === 1440)
    const sent = p.waitForRequest((r) => r.method() === 'POST' && r.postData()?.includes('"request"'))
    await press(p, expected.length ? '관리자에게 조정 요청' : '공유 없이 요청')
    const body = (await sent).postDataJSON()
    const payload = body.payload || body
    assert.deepEqual(Object.keys(payload.shared || {}), expected)
    assert.deepEqual(
      Object.keys(payload).filter((k) => !['key', 'role', 'op', 'reason', 'shared'].includes(k)),
      [],
    )
    await press(p, '관리자 화면 열기')
    await p.locator('.changeList').first().waitFor()
    await snap(p, 'manager' + w)
    const review = await p.locator('.shiftReview').innerText()
    assert.deepEqual(
      await p.locator('[data-field]').evaluateAll((nodes) => nodes.map((n) => n.dataset.field)),
      expected,
    )
    if (w === 320) assert.match(review, /미공유/)
    if (w === 1440) assert.match(review, /시연 <확인> 휴식 요청/)
    assert.match(review, /3회/)
    assert.equal(await p.locator('.loadTrack').count(), 6)
    if (process.env.SHIFT_CAPTURE)
      await p.screenshot({ path: '/tmp/review-' + w + '.jpg', fullPage: true })
    assert.equal(await p.locator('.changeList button:disabled').count(), 3)
    await press(p, '손현우 님에게 대체 근무 제안')
    await press(p, '대기근무자 화면 열기')
    await press(p, '대체 근무 수락')
    await p.getByText('관리자 최종 확정 대기', { exact: true }).waitFor()
    await press(p, '관리자 화면으로')
    await p.locator('.changeDecision input').check()
    await press(p, '근무표 변경 확정')
    await p.getByText('배정 완료', { exact: true }).waitFor()
    await snap(p, 'final' + w)
    assert.equal(await p.locator('.sharedSnapshot').count(), 0)
    await press(p, '김민수 변경 결과 확인')
    await press(p, '변경된 근무표 확인')
    await p.locator('.changeSummary').waitFor()
    await p.reload()
    await p.locator('.changeSummary').waitFor()
    assert.equal(await p.locator('.rs-cell.sel .rs-pill').innerText(), '휴')
    await snap(p, 'worker' + w)
    await p.goto(worker + '#standby')
    await press(p, '변경된 근무표 확인')
    assert.equal(await p.locator('.rs-cell.sel .rs-pill').innerText(), '야')
    await snap(p, 'helper' + w)
    console.log(w, 'same-tab OK')
    await p.close()
  }
  const w = await open(390, worker + '#shift-change')
  const m = await open(1440, admin + '#home')
  const t = await open(360, worker + '#standby')
  const before = await w.evaluate(() => localStorage.getItem('condition-coach:v1'))
  await press(w, '근무 조정 요청하기')
  await press(w, '공유 없이 요청')
  const code = await w.locator('.changeCode code').innerText()
  await m.locator('.changeEntry').click()
  await m.locator('.changeConnect input').fill(code)
  await press(m, '요청 연결')
  const deliver = async () => {
    await t.locator('input[name=code]').fill(await m.locator('.changeDecision code').innerText())
    await press(t, '요청 확인')
    await t.getByText('대체 근무 수락', { exact: true }).waitFor()
  }
  await press(m, '손현우 님에게 대체 근무 제안')
  await deliver()
  await m.goto(admin + '#home')
  await m.locator('.changeEntry').getByText('대체 근무 수락 대기').waitFor()
  await m.locator('.changeEntry').click()
  await press(t, '이번 배정 거절')
  await m.locator('.changeList').first().waitFor()
  assert.match(await m.locator('.changeList button').first().innerText(), /강민지/)
  console.log('decline, rerank OK')
  await press(m, '강민지 님에게 대체 근무 제안')
  await t.goto(worker + '#today')
  await t.goto(worker + '#standby')
  await deliver()
  await press(t, '대체 근무 수락')
  await m.locator('.changeDecision input').waitFor()
  assert(await m.getByText('근무표 변경 확정', { exact: true }).isDisabled())
  assert.equal(await w.getByText('변경된 근무표 확인').count(), 0)
  await m.locator('.changeDecision input').check()
  await press(m, '근무표 변경 확정')
  await Promise.all([press(t, '변경된 근무표 확인'), press(w, '변경된 근무표 확인')])
  assert.equal(await w.locator('.rs-cell.sel .rs-pill').innerText(), '휴')
  assert.equal(await t.locator('.rs-cell.sel .rs-pill').innerText(), '야')
  assert.match(await t.locator('.changeSummary').innerText(), /강민지/)
  assert.equal(before, await w.evaluate(() => localStorage.getItem('condition-coach:v1')))
  console.log('3 sessions OK')
  await w.goto(worker + '#roster')
  await w.locator('[data-act=edit]').waitFor()
  await w.goto(worker + '#biz-test')
  await w.getByText('가상 배정 불러오기').waitFor()
  await press(w, '컨디션 공유 · 근무 조정 요청')
  await w.locator('.shiftRequest').waitFor()
  await m.goto(admin + '#worker-test')
  await m.locator('.wt').waitFor()
  await m.goto(admin + '#plan')
  await m.locator('.calendar').waitFor()
  console.log('old roster, break and plan entry OK')
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
