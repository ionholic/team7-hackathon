import { randomBytes } from 'node:crypto'

// 가상 야간조 1건. 최근 7일 실제 작업 시간 × 강도, 연속 고강도 횟수, 휴식 간격.
const pool = [
  [
    '손현우',
    [
      [4, 2],
      [5, 2],
    ],
    0,
    32,
    '대기',
    true,
  ],
  [
    '강민지',
    [
      [6, 2],
      [4, 3],
    ],
    0,
    24,
    '대기',
    true,
  ],
  [
    '이도현',
    [
      [8, 3],
      [6, 3],
      [5, 2],
    ],
    1,
    18,
    '대기',
    true,
  ],
  [
    '박서윤',
    [
      [10, 5],
      [9, 4],
      [8, 4],
    ],
    3,
    10,
    '대기',
    true,
  ],
  ['최준혁', [[4, 2]], 0, 20, '근무 중', true],
  ['장윤호', [[5, 2]], 0, 26, '대기', false],
]
export function rank(declined) {
  return pool
    .map(([name, work, heavy, rest, status, qualified]) => {
      const load = work.reduce((sum, [hours, grade]) => sum + hours * grade, 0)
      const blocked = declined.includes(name)
        ? '거절'
        : status !== '대기'
          ? status
          : !qualified
            ? '자격 미충족'
            : rest < 12
              ? '휴식 부족'
              : load >= 80 || heavy >= 3
                ? '업무 과중'
                : ''
      return { name, load, heavy, rest, status, qualified, blocked }
    })
    .sort(
      (a, b) =>
        Number(!!a.blocked) - Number(!!b.blocked) ||
        a.load - b.load ||
        a.heavy - b.heavy ||
        b.rest - a.rest,
    )
}
const token = () => randomBytes(18).toString('hex')
const invitation = () => randomBytes(6).toString('hex').toUpperCase()
export function createDesk(now = Date.now) {
  const sessions = new Map()
  return (app, { op, key, code, version, name, reason, shared }) => {
    for (const [id, s] of sessions) if (s.expiry <= now()) sessions.delete(id)
    let s, role
    if (op === 'request' && app === 'worker') {
      if (!['누적 업무 피로', '휴식 필요', '개인 사정'].includes(reason) || sessions.size >= 500)
        return { error: 'invalid' }
      const allowed = { status: 'poor', sleepMinutes: 260, fatigue: 8, trend: [3, 3, 2, 3, 2, 2, 1] }
      if (
        shared !== undefined &&
        (!shared ||
          typeof shared !== 'object' ||
          Array.isArray(shared) ||
          Object.entries(shared).some(([k, v]) =>
            k === 'note'
              ? typeof v !== 'string' || !v || v.trim() !== v || v.length > 200
              : !Object.hasOwn(allowed, k) || JSON.stringify(v) !== JSON.stringify(allowed[k]),
          ))
      )
        return { error: 'invalid' }
      s = {
        worker: token(),
        manager: token(),
        pair: invitation(),
        version: 1,
        stage: 'requested',
        reason,
        shared: shared && Object.keys(shared).length ? structuredClone(shared) : undefined,
        declined: [],
        expiry: now() + 3600000,
      }
      sessions.set(s.worker, s)
      role = 'worker'
    } else if (op === 'join') {
      role = app === 'manager' ? 'manager' : 'standby'
      const field = role === 'manager' ? 'pair' : 'offer'
      s = [...sessions.values()].find((item) => item[field] && item[field] === code)
      if (!s) return { error: 'code' }
      delete s[field]
    } else {
      if (!key) return { error: 'expired' }
      for (const item of sessions.values()) {
        role = (app === 'manager' ? ['manager'] : ['worker', 'standby']).find((r) => item[r] === key)
        if (role) {
          s = item
          break
        }
      }
      if (!s) return { error: 'expired' }
      if (op !== 'read') {
        if (version !== s.version) return { error: 'stale' }
        if (role === 'manager' && s.stage === 'requested' && op === 'offer') {
          if (!rank(s.declined).some((c) => c.name === name && !c.blocked)) return { error: 'invalid' }
          s.name = name
          s.standby = token()
          s.offer = invitation()
          s.stage = 'offered'
        } else if (role === 'standby' && s.stage === 'offered' && op === 'accept') {
          s.stage = 'accepted'
        } else if (
          ((role === 'standby' && op === 'decline') || (role === 'manager' && op === 'withdraw')) &&
          s.stage === 'offered'
        ) {
          if (op === 'decline') s.declined.push(s.name)
          delete s.name
          delete s.standby
          delete s.offer
          s.stage = 'requested'
        } else if (role === 'manager' && op === 'finalize' && s.stage === 'accepted') {
          s.stage = 'final'
        } else if (role === 'worker' && op === 'cancel' && s.stage === 'requested') {
          s.stage = 'cancelled'
          delete s.pair
        } else return { error: 'invalid' }
        if (['final', 'cancelled'].includes(s.stage)) delete s.shared
        s.version++
      }
    }
    const final = s.stage === 'final'
    const slot = { date: '2026-12-22', start: '20:00', end: '08:00', grade: 4, job: 'A선 컨테이너 검수' }
    const assigned = final ? s.name : '김민수'
    return {
      key: s[role],
      stage: s.stage,
      version: s.version,
      name: s.name,
      slot,
      ...(role !== 'standby' && s.shared ? { shared: structuredClone(s.shared) } : {}),
      ...(role === 'manager' ? { consecutiveHigh: 3 } : {}),
      assigned,
      ...(role === 'manager'
        ? { reason: s.reason, candidates: rank(s.declined), offer: s.offer, declined: s.declined }
        : role === 'worker'
          ? { pair: s.pair, reason: s.reason }
          : {}),
      roster: [
        { name: '김민수', duty: final ? '휴무' : slot.job },
        ...(s.name ? [{ name: s.name, duty: final ? slot.job : '대기' }] : []),
        { name: '한태경', duty: 'B선 검수' },
        { name: '유은수', duty: '서류 대조' },
      ],
    }
  }
}
