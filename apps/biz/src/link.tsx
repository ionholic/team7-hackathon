import { createContext, useContext, useEffect, useState } from 'react'
import { initialDispatch, type Dispatch } from './operations.ts'

const linkKey = 'swimpyo.port.dispatch.v1'
function read(): Dispatch {
  try {
    const value = JSON.parse(localStorage.getItem(linkKey) || 'null')
    if (value?.conditions && value.version) return value
  } catch {
    /* 로컬 저장을 차단한 경우 현재 탭만 사용한다. */
  }
  return initialDispatch()
}
export function useDispatchState(notify: (s: string) => void) {
  const [live, setLive] = useState(read)
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === linkKey) setLive(read())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  function send(value: Dispatch, message: string) {
    setLive(value)
    try {
      localStorage.setItem(linkKey, JSON.stringify(value))
      notify(message)
    } catch {
      notify('저장이 제한되어 이 탭에서만 연결됩니다.')
    }
  }
  return { live, send }
}
export const LinkState = createContext<ReturnType<typeof useDispatchState>>(null!)
export const useLink = () => useContext(LinkState)
