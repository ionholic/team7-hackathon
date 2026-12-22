import type { Task } from './monthOps.ts'
import type { History } from './observations.ts'
import { hr, kst, weatherFlags } from './portBoard.ts'

export type Estimate = {
  auto: true
  eta?: number
  berth?: number
  started?: number
  finished?: number
  delay?: number
  work?: number
  weatherMinutes?: number
  observed: number
  flags: string[]
  riskHours?: number[]
  rainSamples: number
}

export function estimateResult(t: Task, history: History, now: number): Estimate | undefined {
  if (t.end > now || t.end <= t.start) return
  const voyage = t.key.match(/^\d{4}-\d\d-\d\d\/[DN]\/kitl-([A-Z0-9]+)$/)?.[1]
  if (!voyage) return
  const overlap = (a: number, b: number) =>
    Math.max(0, Math.round((Math.min(t.end, b) - Math.max(t.start, a)) / 60000))
  const matches = history.calls.filter(
    (c) =>
      c.name === t.vessel &&
      c.voyage === voyage &&
      !!c.departed &&
      c.departed <= now &&
      c.berth <= now &&
      Math.abs(c.berth - (t.eta ?? t.start)) < 7 * 24 * hr,
  )
  const call = matches.length === 1 ? matches[0] : undefined
  const result: Estimate = { auto: true, observed: 0, flags: [], rainSamples: 0 }
  if (call) {
    result.berth = call.berth
    // Only compare against an ETA published before the planned and actual berth.
    if (t.eta && t.published && t.published < Math.min(t.eta, call.berth)) {
      result.eta = t.eta
    } else {
      const prior = history.plans?.filter(
        (p) =>
          p.voyage === voyage &&
          p.name === t.vessel &&
          p.published < call.berth &&
          Math.abs(p.eta - call.berth) < 7 * 24 * hr,
      )
      if (prior?.length === 1) result.eta = prior[0].eta
    }
    if (result.eta !== undefined) result.delay = overlap(result.eta, call.berth)
    if (call.finished && call.started && call.departed && call.departed <= now) {
      result.started = call.started
      result.finished = call.finished
      result.work = overlap(call.started, call.finished)
    }
  }
  const hours = new Map(history.hours.map((h) => [Date.parse(h.time), h]))
  const flags = new Set<string>()
  for (let at = Math.floor(t.start / hr) * hr; at < t.end; at += hr) {
    const h = hours.get(at)
    if (!h || at > now) continue
    const next = hours.get(at + hr)
    const rain =
      next &&
      at + hr <= now &&
      kst(at).slice(0, 10) === kst(at + hr).slice(0, 10) &&
      h.dailyRain !== undefined &&
      next.dailyRain !== undefined
        ? next.dailyRain - h.dailyRain
        : undefined
    if (rain !== undefined && rain >= 0) result.rainSamples++
    const risks = weatherFlags({
      at,
      temp: h.temp,
      rain: rain ?? NaN,
      wind: h.wind ?? NaN,
      vis: h.visibility === null ? null : h.visibility * 1000,
    })
    if (h.temp <= -10) risks.push('한파')
    if (risks.length) (result.riskHours ??= []).push(at)
    for (const f of risks) flags.add(f)
    const minutes = overlap(at, at + hr)
    result.observed += minutes
    result.weatherMinutes = (result.weatherMinutes ?? 0) + (risks.length ? minutes : 0)
  }
  result.flags = [...flags]
  if (result.observed || result.work !== undefined || result.delay !== undefined) return result
}
