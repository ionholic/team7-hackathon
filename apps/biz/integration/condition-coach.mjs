// 외부 앱 담당자가 가져다 쓸 수 있는 순수 변환기. 네트워크, DOM, 저장소를 건드리지 않는다.
const symbols = { D: '주', N: '야', OFF: '휴' }
const dayAt = (start, n) => new Date(start + n * 86400000).toISOString().slice(0, 10)
const hhmm = (t) => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)
const requireValid = (ok, message) => {
  if (!ok) throw new Error(message)
}
export function toCoach(input) {
  requireValid(
    input?.schema === 'swimpyo.roster.v1' && input.demo === true && input.timeZone === 'Asia/Seoul',
    '지원하지 않는 근무표 형식입니다.',
  )
  const { month, assignments } = input
  requireValid(typeof month === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(month), '월을 확인하세요.')
  const [y, m] = month.split('-').map(Number),
    first = Date.UTC(y, m - 1, 1)
  requireValid(
    Array.isArray(assignments) && assignments.length === new Date(Date.UTC(y, m, 0)).getUTCDate(),
    '한 달 전체의 근무표가 필요합니다.',
  )
  const schedule = {},
    shiftTimes = {},
    shifts = [],
    details = {}
  let worker
  for (const [index, item] of assignments.entries()) {
    const date = dayAt(first, index)
    requireValid(item?.date === date, '누락되거나 중복된 날짜를 확인하세요.')
    const { type, start, end, endDate, shiftId, revision, rest } = item
    requireValid(
      typeof type === 'string' && Object.hasOwn(symbols, type) && hhmm(start) && hhmm(end),
      '근무 유형과 시각을 확인하세요.',
    )
    requireValid(
      typeof shiftId === 'string' &&
        /^demo-GM\d{3}-\d{4}-\d{2}-\d{2}$/.test(shiftId) &&
        shiftId.endsWith(date) &&
        Number.isSafeInteger(revision) &&
        revision > 0,
      '배정 식별자나 차수를 확인하세요.',
    )
    const id = shiftId.slice(5, 10)
    worker ??= id
    requireValid(id === worker, '한 사람의 근무표만 선택하세요.')
    requireValid(endDate === dayAt(first, index + Number(type === 'N')), '야간 종료일을 확인하세요.')
    let pause = null
    if (type === 'OFF') {
      requireValid(rest === null && start === '00:00' && end === '00:00', '휴무 정보 오류')
    } else {
      requireValid(type === 'D' ? start < end : start > end, '근무 구간을 확인하세요.')
      const times = shiftTimes[type]
      requireValid(
        !times || (times.start === start && times.end === end),
        '같은 유형의 시작·종료 시각이 다릅니다. 날짜별 시간 지원이 필요합니다.',
      )
      shiftTimes[type] = { start, end }
      const kg = /^20\d\d-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d:00\+09:00$/
      requireValid(
        typeof rest?.startAt === 'string' &&
          typeof rest?.endAt === 'string' &&
          kg.test(rest.startAt) &&
          kg.test(rest.endAt) &&
          Date.parse(date + 'T' + start + ':00+09:00') <= Date.parse(rest.startAt) &&
          Date.parse(rest.startAt) < Date.parse(rest.endAt) &&
          Date.parse(rest.endAt) <= Date.parse(endDate + 'T' + end + ':00+09:00'),
        '휴게 시간이 근무 구간을 벗어납니다.',
      )
      pause = { startAt: rest.startAt, endAt: rest.endAt }
    }
    schedule[date] = symbols[type]
    shifts.push({ date, type, start, end })
    details[date] = { shiftId, revision, endDate, rest: pause }
  }
  return { schedule, shiftTimes, shifts, details }
}

// 다른 근무나 이미 확인한 새 버전은 자동 덮어쓰기 금지. E(저녁)도 충돌로 돌려준다.
export function previewCoachImport(input, existing = {}) {
  const projected = toCoach(input)
  const existingShifts = new Map((existing.shifts ?? []).map((s) => [s.date, s]))
  const conflicts = []
  for (const s of projected.shifts) {
    const d = s.date,
      old = existingShifts.get(d),
      oldCode = existing.schedule?.[d]
    const prior = existing.details?.[d],
      current = projected.details[d]
    if (
      prior &&
      (prior.shiftId !== current.shiftId ||
        prior.revision > current.revision ||
        (prior.revision === current.revision &&
          (prior.rest?.startAt !== current.rest?.startAt || prior.rest?.endAt !== current.rest?.endAt)))
    ) {
      conflicts.push({ date: d, reason: '배정 식별자 또는 차수 충돌' })
    } else if (
      (oldCode && oldCode !== projected.schedule[d]) ||
      (old && (old.type !== s.type || old.start !== s.start || old.end !== s.end))
    ) {
      conflicts.push({ date: d, reason: '기존 근무와 다름' })
    }
  }
  const timeChanges = Object.keys(projected.shiftTimes).filter((type) => {
    const prior = existing.shiftTimes?.[type],
      current = projected.shiftTimes[type]
    return prior && (prior.start !== current.start || prior.end !== current.end)
  })
  return { projected, conflicts, timeChanges }
}
