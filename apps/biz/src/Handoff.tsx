import { ArrowUpRight } from 'lucide-react'
import { useBiz } from './ui.tsx'
import { findTrial } from './weatherLab.ts'
import { useLink } from './link.tsx'

import { personalUrl } from './appLinks.ts'

// 이름, 사번, 일지, 피로, 수면 정보를 링크에 넣지 않는다.
export function PersonalLink({ month }: { month?: number }) {
  const { data } = useBiz()
  const { live } = useLink()
  const trial = findTrial(live.conditions)
  if (!month && !trial) return null
  const params = new URLSearchParams({ case: trial?.id ?? 'clear' })
  if (month) {
    const roster = (data.plans[month] ?? [])
      .filter((s) => s.confirmed && s.crew.includes('GM001'))
      .map((s) => [s.date, s.start.replace(':', ''), s.end.replace(':', ''), s.grade].join(','))
      .sort()
    if (!roster.length) return null
    params.set('roster', roster.join(';'))
  }
  return (
    <a
      className="openPersonal"
      href={personalUrl(location.origin, params)}
      target="_blank"
      rel="noreferrer"
    >
      {month ? '확정 일정으로 쉼표 열기' : '쉼표에서 이 조건 보기'} <ArrowUpRight size={16} />
    </a>
  )
}
