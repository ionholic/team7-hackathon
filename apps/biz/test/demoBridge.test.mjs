import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createBridge } from '../src/demoBridge.js'

function setup(t, role, responses) {
  const keys = new Map()
  const calls = []
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: {
      getItem: (key) => keys.get(key),
      setItem: (key, value) => keys.set(key, value),
      removeItem: (key) => keys.delete(key),
    },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'sessionStorage', original)
    else delete globalThis.sessionStorage
  })
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push(JSON.parse(options.body))
    return { ok: true, json: async () => responses.shift() }
  })
  return { bridge: createBridge(role), calls, keys }
}

test('근로자 명령은 가상 세션과 배정 차수만 담고 종료하면 탭 키도 지운다', async (t) => {
  const { bridge, calls, keys } = setup(t, 'worker', [
    { status: 'ready', version: 1 },
    { status: 'requested', version: 2 },
    { left: true },
  ])
  await bridge.start()
  await bridge.request()
  await bridge.leave()
  const ticket = calls[0].ticket
  assert.ok(ticket)
  assert.deepEqual(calls, [
    { op: 'start', ticket },
    { op: 'request', ticket, expected: 1 },
    { op: 'leave', ticket },
  ])
  assert.equal(keys.size, 0)
})

test('관리자는 코드로 연결하고 02:15부터 03:00까지를 근무 구간의 15~60분으로 기록한다', async (t) => {
  const { bridge, calls } = setup(t, 'manager', [
    { status: 'confirmed', version: 4 },
    { status: 'done', version: 5, minutes: 45 },
  ])
  await bridge.join('abcde-12345')
  await bridge.record('02:15', '03:00')
  assert.equal(calls[0].code, 'ABCDE12345')
  assert.deepEqual(calls[1], {
    op: 'record',
    ticket: calls[0].ticket,
    expected: 4,
    from_min: 15,
    to_min: 60,
  })
})

test('다른 코드가 거절돼도 먼저 연결한 관리자 세션을 다시 읽는다', async (t) => {
  const { bridge, calls } = setup(t, 'manager', [
    { status: 'assigned', version: 3 },
    { error: 'pair' },
    { status: 'assigned', version: 3 },
  ])
  await bridge.join('ABCDE12345')
  await bridge.join('0000000000')
  assert.notEqual(calls[0].ticket, calls[1].ticket)
  assert.equal(calls[2].op, 'read')
  assert.equal(calls[2].ticket, calls[0].ticket)
})
