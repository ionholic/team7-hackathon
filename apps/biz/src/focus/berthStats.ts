import type { Vessel } from '../vesselFeed.ts'

const minute = 60_000
const kstOffset = 9 * 60 * minute

export function berthStats(vessels: Vessel[]) {
  const stays: number[] = []
  const gaps: number[] = []
  const arrivalsByBerth = new Map<string, { arrival: number; departure: number }[]>()
  let conflicts = 0
  let night = 0

  for (const vessel of vessels) {
    const arrival = Date.parse(vessel.eta)
    if (!Number.isFinite(arrival)) continue

    const hour = new Date(arrival + kstOffset).getUTCHours()
    if (hour >= 20 || hour < 8) night++

    const departure = vessel.etd ? Date.parse(vessel.etd) : NaN
    if (departure > arrival) stays.push((departure - arrival) / minute)

    const berth = arrivalsByBerth.get(vessel.berth) ?? []
    berth.push({ arrival, departure })
    arrivalsByBerth.set(vessel.berth, berth)
  }

  for (const berth of arrivalsByBerth.values()) {
    berth.sort((a, b) => a.arrival - b.arrival)
    for (let i = 1; i < berth.length; i++) {
      const previous = berth[i - 1]
      if (!Number.isFinite(previous.departure) || previous.departure < previous.arrival) continue

      const gap = (berth[i].arrival - previous.departure) / minute
      if (gap < 0) conflicts++
      else gaps.push(gap)
    }
  }

  return {
    count: vessels.length,
    stays: stays.sort((a, b) => a - b),
    gaps: gaps.sort((a, b) => a - b),
    conflicts,
    night,
  }
}
