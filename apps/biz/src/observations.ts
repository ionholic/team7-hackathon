import type { Station } from './portBoard.ts'

export type CallRecord = {
  voyage: string
  name: string
  berth: number
  departed?: number
  started?: number
  finished?: number
}
export type PublishedPlan = { voyage: string; name: string; eta: number; published: number }
export type History = { plans?: PublishedPlan[]; calls: CallRecord[]; hours: Station[] }

// A snapshot can come from an earlier deployment or a browser cache.
export function historyOf(input?: History, now = Date.now()): History {
  const recent = (time: number) =>
    Number.isSafeInteger(time) && time <= now && time >= now - 93 * 86400000
  const plans = new Map<string, PublishedPlan>()
  for (const p of Array.isArray(input?.plans) ? input.plans : []) {
    if (
      !p ||
      !recent(p.published) ||
      !Number.isSafeInteger(p.eta) ||
      p.published >= p.eta ||
      p.eta - p.published > 60 * 86400000 ||
      typeof p.name !== 'string' ||
      !p.name ||
      typeof p.voyage !== 'string' ||
      !/^[A-Z0-9]{1,24}$/.test(p.voyage)
    )
      continue
    const key = p.voyage + '/' + p.name + '/' + new Date(p.eta).getUTCFullYear()
    if ((plans.get(key)?.published ?? Infinity) > p.published) plans.set(key, p)
  }
  const calls = new Map<string, CallRecord>()
  const hours = new Map<string, Station>()
  for (const c of Array.isArray(input?.calls) ? input.calls : []) {
    if (
      !c ||
      typeof c.voyage !== 'string' ||
      !/^[A-Z0-9]{1,24}$/.test(c.voyage) ||
      typeof c.name !== 'string' ||
      !c.name ||
      !recent(c.berth)
    )
      continue
    if (c.departed !== undefined && (!recent(c.departed) || c.departed <= c.berth)) continue
    if (
      (c.started !== undefined || c.finished !== undefined) &&
      !(
        c.departed &&
        c.started &&
        c.finished &&
        recent(c.started) &&
        recent(c.finished) &&
        c.started >= c.berth &&
        c.finished > c.started &&
        c.finished <= c.departed
      )
    )
      continue
    const key = c.voyage + '/' + c.name + '/' + c.berth
    const old = calls.get(key)
    if (!old || c.finished || (!old.finished && (c.departed || !old.departed))) calls.set(key, c)
  }
  const optional = (n: number | null, max: number) =>
    n === null || (Number.isFinite(n) && n >= 0 && n <= max)
  for (const h of Array.isArray(input?.hours) ? input.hours : []) {
    if (
      h &&
      /^\d{4}-\d\d-\d\dT\d\d:00\+09:00$/.test(h.time) &&
      recent(Date.parse(h.time)) &&
      Number.isFinite(h.temp) &&
      Math.abs(h.temp) <= 60 &&
      optional(h.wind, 150) &&
      optional(h.visibility, 200) &&
      optional(h.dailyRain ?? null, 2000)
    )
      hours.set(h.time, h)
  }
  return {
    plans: [...plans.values()],
    calls: [...calls.values()].sort((a, b) => a.berth - b.berth),
    hours: [...hours.values()].sort((a, b) => a.time.localeCompare(b.time)),
  }
}
