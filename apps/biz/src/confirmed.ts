import type { Store } from './model.ts'
import { member, packageForCoach } from './roster.ts'

export type Target = { id: string; month: string; source: 'plan' | 'rotation' }
export const keyFor = (t: Target) => t.month + '/' + t.id
export function confirmed(data: Store, t: Target) {
  const { id, month, source } = t
  const grades = data.released?.[keyFor(t)]
  const assignments =
    source === 'plan'
      ? (data.plans[Number(month.slice(-2))] ?? [])
          .filter((s) => s.confirmed && s.date.startsWith(month + '-') && s.crew.includes(id))
          .map(({ date, start, end, grade }) => ({
            date,
            start,
            end,
            grade,
            type: end < start ? 'N' : 'D',
          }))
      : grades
        ? packageForCoach(data.roster ?? {}, month, member(id)).assignments.map((s) => ({
            date: s.date,
            start: s.start,
            end: s.end,
            type: s.type,
            grade: s.type === 'OFF' ? 0 : grades[s.date],
            pause: s.rest?.startAt.slice(11, 16),
          }))
        : []
  return { schema: 'swimpyo.confirmed.v1', source, month, assignments }
}

const destination =
  location.origin === 'http://127.0.0.1:8291' ? 'http://127.0.0.1:8292' : 'https://swimpyo.github.io'
let channel: { target: Target; child: Window; token: string; ready: boolean; last: string } | undefined
let current: Store
export function syncConfirmed(data: Store) {
  current = data
  if (!channel?.ready || channel.child.closed) return
  const packet = confirmed(data, channel.target)
  const value = JSON.stringify(packet)
  if (value === channel.last) return
  channel.child.postMessage({ kind: 'duty', token: channel.token, packet }, destination)
  channel.last = value
}
window.addEventListener('message', (e) => {
  if (
    !channel ||
    e.origin !== destination ||
    e.source !== channel.child ||
    e.data?.token !== channel.token
  )
    return
  if (e.data.kind === 'disconnect') channel = undefined
  else if (e.data.kind === 'ready') {
    channel.ready = true
    channel.last = ''
    syncConfirmed(current)
  }
})
export function openWorker(target: Target, data: Store) {
  const token = crypto.randomUUID()
  const child = window.open(destination + '/#week?receive=' + token, '_blank')
  if (!child) return false
  current = data
  channel = { target, child, token, ready: false, last: '' }
  return true
}
export function downloadConfirmed(data: Store, target: Target) {
  const a = document.createElement('a')
  a.download = 'swimpyo-' + target.month + '.json'
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(confirmed(data, target))], { type: 'application/json' }),
  )
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
