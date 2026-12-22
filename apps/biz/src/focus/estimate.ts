import type { Dawn } from './forecast.ts'
import bundle from './nightModels.json' with { type: 'json' }
export const models = bundle.models
export const tasks = bundle.tasks
export const dates = Object.keys(bundle.weather) as Array<keyof typeof bundle.weather>
export const labels = [
  '광양항 예보 저장본',
  '온화한 새벽',
  '더운 새벽',
  '비 오는 새벽',
  '바람 부는 새벽',
  '추운 새벽',
]
export type AssignmentInput = {
  task: number
  hours: number
  pace: number
  work: number
  focus: number
  wait: number
  second: number
  delay: number
  forecast?: Dawn
  weather: number
}
export type Sleep = { sleep: number; wakes: number; awake: number; onset: number }
export type Health = Sleep & { rating: number; signals: number; reaction: number | null }
export const original: AssignmentInput = {
  task: 1,
  hours: 2,
  pace: 60,
  work: 216,
  focus: 160,
  wait: 94,
  second: 0,
  delay: 72,
  weather: 0,
}
export const sample: Health = {
  sleep: 330,
  wakes: 2,
  awake: 25,
  onset: 20,
  rating: 2,
  signals: 2,
  reaction: 380,
}
type W = Record<string, number>
const within = (n: number, range: number[]) => Number.isFinite(n) && n >= range[0] && n <= range[1]
export const validReaction = (n: number | null) => n !== null && within(n, bundle.ranges.reaction)
export const weatherAt = (a: AssignmentInput) =>
  a.forecast ? a.forecast.windows[a.hours - 1] : bundle.weather[dates[a.weather]][a.hours - 1]
export function counts(a: AssignmentInput) {
  const tag = (a.task + '_' + a.hours) as keyof typeof bundle.support
  return {
    task: bundle.support[tag] ?? 0,
    weather: a.forecast
      ? (a.forecast.windows[a.hours - 1]?.support ?? 0)
      : (bundle.weatherSupport[dates[a.weather]]?.[a.hours - 1] ?? 0),
  }
}
function known(a: AssignmentInput) {
  const n = counts(a)
  return (
    n.task >= 10 &&
    n.weather >= 10 &&
    [1, 2, 3, 4].includes(a.hours) &&
    [0, 1, 2, 3].includes(a.task) &&
    (a.task === 3 || [30, 45, 60].includes(a.pace)) &&
    within(a.work, bundle.ranges.work) &&
    within(a.wait, bundle.ranges.wait) &&
    within(a.focus, bundle.ranges.focus) &&
    a.focus <= a.work &&
    a.work + a.wait <= 330 &&
    [0, 1].includes(a.second) &&
    within(a.delay, bundle.ranges.delay)
  )
}
function workTerms(a: AssignmentInput): W {
  const { temp, wind, rain } = weatherAt(a),
    hours = a.hours,
    exposure = [0.6, 1, 1, 0.16][a.task]
  const cold = Math.max(0, 8 - temp) * exposure,
    heat = Math.max(0, temp - 23) * exposure,
    r = Math.log1p(rain) * exposure
  return {
    intercept: 1,
    number: +(a.task === 0),
    mark: +(a.task === 1),
    bulk: +(a.task === 2),
    hours,
    active: a.task === 3 ? 0 : (hours * a.pace) / 60,
    work: a.work / 60,
    focus: a.focus / 60,
    wait: a.wait / 60,
    second: a.second,
    late: Math.max(0, a.delay) / 60,
    cold,
    heat,
    wind: wind * exposure,
    rain: r,
    thermalHours: (cold + heat) * (hours - 2),
    rainHours: r * (hours - 2),
  }
}
function diaryTerms(p: Sleep): W | null {
  if (
    !within(p.sleep, bundle.ranges.sleep) ||
    !within(p.wakes, bundle.ranges.wakes) ||
    !within(p.awake, bundle.ranges.awake) ||
    !within(p.onset, bundle.ranges.onset) ||
    (p.wakes === 0) !== (p.awake === 0)
  )
    return null
  return {
    intercept: 1,
    short: Math.max(0, 7 - p.sleep / 60),
    long: Math.max(0, p.sleep / 60 - 8),
    wakes: p.wakes,
    awake: p.awake / 10,
    onset: p.onset / 10,
  }
}
const dot = (a: number[], b: number[]) => a.reduce((s, n, i) => s + n * b[i], 0)
export type Score = { mean: number; lo: number; hi: number; mae: number }
function predict(name: keyof typeof models, x: W): Score {
  const m = models[name],
    v = m.keys.map((k) => x[k])
  const y = dot(m.beta, v)
  if (!Number.isFinite(y)) throw new Error('모형에 필요한 입력값이 없습니다.')
  const bound =
    bundle.crit *
    Math.sqrt(
      Math.max(
        0,
        dot(
          v,
          m.cov.map((row) => dot(row, v)),
        ),
      ),
    )
  const score = (n: number) => Math.max(0, Math.min(100, n))
  return { mean: score(y), lo: score(y - bound), hi: score(y + bound), mae: m.metric.new_late.mae }
}
export function population(a: AssignmentInput) {
  if (!known(a)) return null
  const x = workTerms(a)
  return { load: predict('load', x), fatigue: predict('group', x) }
}
export function sleepQuality(p: Sleep) {
  const diary = diaryTerms(p)
  return diary ? predict('quality', diary) : null
}
export function mine(a: AssignmentInput, p: Health) {
  const diary = diaryTerms(p)
  if (!known(a) || !diary || !within(p.signals, [0, 7]) || ![0, 1, 2].includes(p.rating)) return null
  const joined = { ...workTerms(a), ...diary, signals: p.signals, rating: p.rating }
  return validReaction(p.reaction)
    ? predict('tapped', { ...joined, reaction: (Number(p.reaction) - 330) / 50 })
    : predict('private', joined)
}
