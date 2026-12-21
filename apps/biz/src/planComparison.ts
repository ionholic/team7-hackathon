import { sameShift, waiting } from './exchange.ts'
import { keyOf, minute, people, person, relief, teams, type Sailing, type Store } from './model.ts'

export const minimumGap = 12 * 60

const interval = (job: Sailing) => {
  const start = Date.parse(job.date) / 60000 + minute(job.start)
  const length = (minute(job.end) - minute(job.start) + 1440) % 1440
  return { start, end: start + length }
}
const ordered = (a: Sailing, b: Sailing) => interval(a).start - interval(b).start
export const assignmentKey = (job: Sailing) => job.date + '/' + keyOf(job)
const overlaps = (a: Sailing, b: Sailing) => {
  const x = interval(a)
  const y = interval(b)
  return x.start < y.end && y.start < x.end
}
const distinct = (ids: string[]) => [...new Set(ids)]
const compareCrew = (a: Sailing, b: Sailing) =>
  a.crew.length === b.crew.length && a.crew.every((id) => b.crew.includes(id))

function context(data: Store, month: number) {
  const outside = Object.entries(data.plans)
    .filter(([key]) => Number(key) !== month)
    .flatMap(([, jobs]) => jobs.filter((job) => job.confirmed))
  const supports = Object.values(data.actions)
    .flat()
    .map((action) => ({
      ...relief(action.date),
      team: person(action.cover)?.team ?? '',
      crew: [action.cover],
    }))
  return { outside, supports, locked: waiting(data).filter((item) => item.month === month) }
}

function baseline(jobs: Sailing[], fixed: Sailing[]) {
  const assigned = jobs.filter((job) => job.crew.length > 0)
  const rotations = new Map<string, number>()
  return jobs.map((job) => {
    const ordinal = rotations.get(job.team) ?? 0
    rotations.set(job.team, ordinal + 1)
    if (job.crew.length || job.confirmed) return job
    const staff = people.filter((worker) => worker.team === job.team)
    const offset = (3 * ordinal + 6) % staff.length
    const available = [...staff.slice(offset), ...staff.slice(0, offset)].filter(
      (worker) =>
        ![...assigned, ...fixed].some((other) => other.crew.includes(worker.id) && overlaps(other, job)),
    )
    const filled = { ...job, crew: available.slice(0, job.need).map((worker) => worker.id) }
    assigned.push(filled)
    return filled
  })
}

function staffWork(id: string, jobs: Sailing[], outside: Sailing[], supports: Sailing[]) {
  const inside = jobs.filter((job) => job.crew.includes(id))
  const other = outside.filter((job) => job.crew.includes(id))
  const local = new Set(inside)
  const work = [...inside, ...other].sort(ordered)
  const duties = [...work, ...supports.filter((job) => job.crew.includes(id))].sort(ordered)
  let repeats = 0
  let high = 0
  let heavyMinutes = 0
  let workMinutes = 0
  for (const job of inside) {
    const { start, end } = interval(job)
    workMinutes += end - start
    if (job.grade >= 4) {
      high++
      heavyMinutes += end - start
    }
  }
  for (let i = 1; i < work.length; i++) {
    if (work[i].grade >= 4 && work[i - 1].grade >= 4 && (local.has(work[i]) || local.has(work[i - 1])))
      repeats++
  }
  let gap: number | null = null
  let short = 0
  for (let i = 1; i < duties.length; i++) {
    const prev = duties[i - 1]
    const next = duties[i]
    if (!local.has(prev) && !local.has(next)) continue
    const minutes = interval(next).start - interval(prev).end
    gap = Math.min(gap ?? Infinity, minutes)
    if (minutes < minimumGap) short++
  }
  return { high, repeats, gap, short, workMinutes, heavyMinutes, shifts: inside.length }
}

function staffing(jobs: Sailing[], fixed: Sailing[]) {
  let missingMinutes = 0
  let openMinutes = 0
  let valid = true
  for (const job of jobs) {
    const own = distinct(job.crew).filter((id) => person(id)?.team === job.team)
    const { start, end } = interval(job)
    if (job.crew.length !== own.length || own.length > job.need || end <= start) valid = false
    const conflicts = [...jobs, ...fixed]
      .filter(
        (other) => other !== job && own.some((id) => other.crew.includes(id)) && overlaps(other, job),
      )
      .map((other) => ({ ...interval(other), crew: other.crew }))
    const points = [
      ...new Set([
        start,
        end,
        ...conflicts.flatMap((other) => [Math.max(start, other.start), Math.min(end, other.end)]),
      ]),
    ].sort((a, b) => a - b)
    for (let i = 1; i < points.length; i++) {
      const time = points[i - 1]
      const available = own.filter(
        (id) =>
          !conflicts.some((other) => other.start <= time && time < other.end && other.crew.includes(id)),
      ).length
      const missing = Math.max(0, job.need - available)
      if (missing > 0) {
        openMinutes += points[i] - time
        missingMinutes += (points[i] - time) * missing
      }
    }
  }
  return { missingMinutes, openMinutes, valid }
}

function metrics(jobs: Sailing[], outside: Sailing[], supports: Sailing[]) {
  const workers = people.map((worker) => ({
    ...worker,
    ...staffWork(worker.id, jobs, outside, supports),
  }))
  const gaps = workers.flatMap(({ gap }) => (gap === null ? [] : [gap]))
  return {
    workers,
    slots: jobs.reduce((sum, job) => sum + job.need, 0),
    headcount: workers.filter((w) => w.shifts).length,
    repeats: workers.reduce((sum, w) => sum + w.repeats, 0),
    gap: gaps.length ? Math.min(...gaps) : null,
    short: workers.reduce((sum, w) => sum + w.short, 0),
    ...staffing(jobs, [...outside, ...supports]),
  }
}

function improveTeam(
  initial: Sailing[],
  other: Sailing[],
  supports: Sailing[],
  locked: Sailing[],
  staff: string[],
) {
  const work = (id: string, jobs: Sailing[]) => staffWork(id, jobs, other, supports)
  const score = (w: ReturnType<typeof staffWork>) => [
    w.repeats,
    w.high ** 2,
    w.heavyMinutes ** 2,
    w.workMinutes ** 2,
  ]
  let jobs = initial
  for (let pass = 0; pass < staff.length; pass++) {
    let best: { jobs: Sailing[]; delta: number[] } | undefined
    const current = new Map(staff.map((id) => [id, work(id, jobs)]))
    for (let i = 0; i < jobs.length; i++) {
      const a = jobs[i]
      if (locked.includes(initial[i])) continue
      for (let j = i + 1; j < jobs.length; j++) {
        const b = jobs[j]
        if (locked.includes(initial[j]) || a.grade >= 4 === b.grade >= 4) continue
        for (const from of a.crew.filter((id) => !b.crew.includes(id))) {
          for (const to of b.crew.filter((id) => !a.crew.includes(id))) {
            const oldFrom = current.get(from)
            const oldTo = current.get(to)
            if (!oldFrom || !oldTo) continue
            const next = jobs.slice()
            next[i] = { ...a, crew: a.crew.map((id) => (id === from ? to : id)) }
            next[j] = { ...b, crew: b.crew.map((id) => (id === to ? from : id)) }
            const newFrom = work(from, next)
            const newTo = work(to, next)
            if (
              newFrom.short > oldFrom.short ||
              newTo.short > oldTo.short ||
              (newFrom.gap ?? Infinity) < Math.min(minimumGap, oldFrom.gap ?? Infinity) ||
              (newTo.gap ?? Infinity) < Math.min(minimumGap, oldTo.gap ?? Infinity) ||
              newFrom.repeats + newTo.repeats > oldFrom.repeats + oldTo.repeats
            )
              continue
            const delta = score(newFrom).map(
              (value, k) => value + score(newTo)[k] - score(oldFrom)[k] - score(oldTo)[k],
            )
            if ((delta.find((value) => value !== 0) ?? 0) >= 0) continue
            if (
              !best ||
              (delta.map((value, k) => value - best!.delta[k]).find((value) => value !== 0) ?? 0) < 0
            ) {
              best = { jobs: next, delta }
            }
          }
        }
      }
    }
    if (!best) break
    jobs = best.jobs
  }
  return jobs
}

export function comparePlans(data: Store, month: number) {
  const source = (data.plans[month] ?? []).slice().sort(ordered)
  const { outside, supports, locked } = context(data, month)
  const original = baseline(source, [...outside, ...supports])
  const candidate = teams.flatMap((team) => {
    const local = original.filter((job) => job.team === team)
    const pinned = local.filter((job) => locked.some((item) => sameShift(item, job)))
    return improveTeam(
      local,
      outside,
      supports,
      pinned,
      people.filter((p) => p.team === team).map((p) => p.id),
    )
  })
  const improved = original.map(
    (job) => candidate.find((item) => assignmentKey(item) === assignmentKey(job)) ?? job,
  )
  const before = metrics(original, outside, supports)
  const after = metrics(improved, outside, supports)
  const changes = improved.filter((job, i) => !compareCrew(job, original[i]))
  return {
    original,
    improved,
    before,
    after,
    changes,
    locked: locked.length,
    seeded: source.filter((job, i) => !job.crew.length && original[i].crew.length).length,
    canApply: changes.length > 0 && after.valid && after.missingMinutes === 0 && after.short === 0,
  }
}

export type AppliedComparison = {
  original: Sailing[]
  improved: Sailing[]
  acknowledged?: boolean
}

export function appliedMatches(data: Store, month: number, applied: AppliedComparison) {
  const plans = data.plans[month] ?? []
  return (
    plans.length === applied.improved.length &&
    applied.improved.every((job) =>
      plans.some(
        (item) =>
          assignmentKey(item) === assignmentKey(job) &&
          compareCrew(item, job) &&
          item.confirmed &&
          item.start === job.start &&
          item.end === job.end &&
          item.need === job.need &&
          item.grade === job.grade &&
          item.team === job.team &&
          item.berth === job.berth &&
          item.cargo === job.cargo &&
          item.vessel === job.vessel,
      ),
    )
  )
}

export function applyComparison(
  data: Store,
  month: number,
  preview: ReturnType<typeof comparePlans>,
): Store {
  const current = comparePlans(data, month)
  if (
    !current.canApply ||
    JSON.stringify(current.original) !== JSON.stringify(preview.original) ||
    JSON.stringify(current.improved) !== JSON.stringify(preview.improved)
  )
    return data

  const improved = current.improved.map((job) => ({ ...job, confirmed: true }))
  return {
    ...data,
    plans: { ...data.plans, [month]: improved },
    appliedComparisons: {
      ...data.appliedComparisons,
      [month]: { original: current.original, improved },
    },
  }
}

export function readComparison(data: Store, month: number, staff: string) {
  const applied = data.appliedComparisons?.[month]
  if (!applied) return null
  const current = data.plans[month] ?? []
  const currentByKey = new Map(current.map((job) => [assignmentKey(job), job]))
  const originalByKey = new Map(applied.original.map((job) => [assignmentKey(job), job]))
  const added = applied.improved.flatMap((job) => {
    const active = currentByKey.get(assignmentKey(job))
    const original = originalByKey.get(assignmentKey(job))
    return job.crew.includes(staff) &&
      (!original?.confirmed || !original.crew.includes(staff)) &&
      active?.confirmed &&
      active.crew.includes(staff)
      ? [active]
      : []
  })
  const removed = applied.original.filter(
    (job) =>
      job.confirmed &&
      job.crew.includes(staff) &&
      !applied.improved
        .find((item) => assignmentKey(item) === assignmentKey(job))
        ?.crew.includes(staff) &&
      !currentByKey.get(assignmentKey(job))?.crew.includes(staff),
  )
  return { added, removed, acknowledged: Boolean(applied.acknowledged) }
}

export function summarizePlan(data: Store, month: number, jobs: Sailing[]) {
  const { outside, supports } = context(data, month)
  return metrics(jobs, outside, supports)
}
