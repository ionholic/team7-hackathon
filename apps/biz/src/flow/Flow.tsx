import { createElement } from 'react'
import { useBiz } from '../ui.tsx'
import { ArrowRight } from 'lucide-react'
import './panel.ts'
import './entry.css'
export function Flow() {
  return createElement('shift-flow')
}
export function FlowEntry({ note }: { note: string }) {
  const { go } = useBiz()
  return (
    <button className="flowEntry" onClick={() => go('flow')}>
      <span>
        <b>입항 변동과 근무 · 선적부터 서류 인계까지</b>
        <small>광양항 입항 표본 61일　·　{note}</small>
      </span>
      <strong>
        시뮬레이션 열기 <ArrowRight size={17} />
      </strong>
    </button>
  )
}
