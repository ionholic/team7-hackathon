import assert from 'node:assert/strict'
import { test } from 'node:test'
import { berthStats } from '../src/focus/berthStats.ts'

test('선석별 예정 간격과 겹침을 계산하며 야간 경계는 한국시간을 따른다', () => {
  const vessels = [
    {
      id: 'a2',
      name: '가상 A2',
      berth: '10',
      eta: '2026-12-22T00:00:00+09:00',
      etd: '2026-12-22T02:00:00+09:00',
    },
    {
      id: 'a1',
      name: '가상 A1',
      berth: '10',
      eta: '2026-12-21T20:00:00+09:00',
      etd: '2026-12-22T00:30:00+09:00',
      ata: '2026-12-21T17:00:00+09:00',
    },
    {
      id: 'b1',
      name: '가상 B1',
      berth: '11',
      eta: '2026-12-22T07:59:00+09:00',
      etd: '2026-12-22T10:00:00+09:00',
    },
    {
      id: 'a3',
      name: '가상 A3',
      berth: '10',
      eta: '2026-12-22T02:00:00+09:00',
      etd: '2026-12-22T05:00:00+09:00',
    },
    {
      id: 'c1',
      name: '가상 C1',
      berth: '12',
      eta: '2026-12-22T08:00:00+09:00',
    },
    {
      id: 'b2',
      name: '가상 B2',
      berth: '11',
      eta: '2026-12-22T11:30:00+09:00',
    },
  ]
  const unchanged = structuredClone(vessels)

  assert.deepEqual(berthStats(vessels), {
    count: 6,
    stays: [120, 121, 180, 270],
    gaps: [0, 90],
    conflicts: 1,
    night: 4,
  })
  assert.deepEqual(vessels, unchanged)
})

test('출항 예정이 빠진 항차를 건너뛰어 다음 선석 간격을 연결하지 않는다', () => {
  const vessels = [
    {
      id: 'a1',
      name: '가상 A1',
      berth: '10',
      eta: '2026-12-21T11:00:00+09:00',
      etd: '2026-12-21T11:15:30+09:00',
    },
    {
      id: 'a2',
      name: '가상 A2',
      berth: '10',
      eta: '2026-12-21T11:20:00+09:00',
    },
    {
      id: 'a3',
      name: '가상 A3',
      berth: '10',
      eta: '2026-12-21T11:30:00+09:00',
      etd: '2026-12-21T11:30:00+09:00',
    },
  ]

  assert.deepEqual(berthStats(vessels), {
    count: 3,
    stays: [15.5],
    gaps: [4.5],
    conflicts: 0,
    night: 0,
  })
  assert.deepEqual(berthStats([]), { count: 0, stays: [], gaps: [], conflicts: 0, night: 0 })
})
