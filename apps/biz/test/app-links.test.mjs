import { test } from 'node:test'
import assert from 'node:assert/strict'
import { personalUrl } from '../src/appLinks.ts'

test('공개 개인 앱은 기존 주소에서 열리고 배정 시각은 해시에만 포함한다', () => {
  const fields = new URLSearchParams({ case: 'combined', roster: '2026-05-12,1900,0600,3' })
  const link = new URL(personalUrl('https://ionholic.github.io', fields))
  assert.equal(link.origin, 'https://swimpyo-team7-mvp.vercel.app')
  assert.equal(link.search, '')
  assert.equal(link.hash, '#worker?' + fields)
  assert.equal(personalUrl('https://ionholic.github.io'), link.origin + '/#worker')
})
test('오프라인 시연과 로컬 미리보기는 파일 사이의 기존 상대 링크를 보존한다', () => {
  const params = new URLSearchParams({ case: 'fog' })
  for (const origin of ['null', 'http://localhost:4173']) {
    assert.equal(personalUrl(origin, params), './쉼표.html?case=fog#worker')
    assert.equal(personalUrl(origin), './쉼표.html#worker')
  }
})
