export const apikey: string
export type BridgeView = {
  data: null | {
    status: 'ready' | 'requested' | 'assigned' | 'confirmed' | 'done'
    version: number
    support: string | null
    start: string | null
    end: string | null
    minutes: number | null
    expiresAt: string
  }
  busy: boolean
  error: string
  pair: string
  connected: boolean
}
export function createBridge(role: 'worker' | 'manager'): {
  watch: (callback: (value: BridgeView) => void) => () => void
  start: () => Promise<void>
  request: () => Promise<void>
  confirm: () => Promise<void>
  join: (code: string) => Promise<void>
  assign: (name: '손현우' | '강민지') => Promise<void>
  record: (start: string, end: string) => Promise<void>
  refresh: () => Promise<void>
  leave: () => Promise<void>
}
