// Shared demo transport. Only a publishable key and fictional shift commands are sent.
const rpc = 'https://qvhaikojlfpzzmcaucke.supabase.co/rest/v1/rpc/swimpyo_demo'
export const apikey = 'sb_publishable_KQigfDyn3-yYCzYk8lq0Yw_vmy2oL5L'

// The two origins have separate sessionStorage. No personal app store or roster is read.
const messages = {
  pair: '이미 사용했거나 만료된 코드예요. 근로자 화면의 새 코드를 확인해 주세요.',
  expired: '테스트 연결이 끝났어요. 근로자 화면에서 새로 시작해 주세요.',
  stale: '배정이 변경됐어요. 최신 상태를 확인해 주세요.',
  invalid: '현재 단계와 입력한 내용을 확인해 주세요.',
  busy: '테스트가 많아요. 잠시 후 다시 시도해 주세요.',
}
const offline = '연결이 지연되고 있어요. 네트워크를 확인하고 새로고침해 주세요.'
const blank = () => ({ data: null, pair: '', connected: false, busy: false, error: '' })
const slot = (v) => (v === '03:00' ? 60 : /^02:[0-5]\d$/.test(v) ? Number(v.slice(3)) : -1)

export function createBridge(role) {
  const key = 'swimpyo.transfer.v1.' + role
  let view = blank(),
    ticket = '',
    listener,
    serial = 0,
    reading = false,
    pendingJoin
  try {
    ticket = sessionStorage.getItem(key) || ''
  } catch {
    /* handled before an action */
  }
  function publish(patch) {
    view = { ...view, ...patch }
    listener?.(view)
  }
  function keep(value) {
    if (value) sessionStorage.setItem(key, value)
    else sessionStorage.removeItem(key)
    ticket = value
  }
  async function run(op, args = {}, silent = false) {
    if (op === 'read' && (!ticket || view.busy || reading)) return
    if (op !== 'join' && view.busy) return
    const id = ++serial
    reading = op === 'read'
    if (!silent) publish({ busy: true, error: '' })
    let active = ticket
    try {
      if (op === 'start' || op === 'join') {
        // Verify tab storage before consuming a one-time invitation.
        sessionStorage.setItem(key + '.check', 'ok')
        sessionStorage.removeItem(key + '.check')
        if (op === 'join') {
          if (pendingJoin?.code !== args.code)
            pendingJoin = { code: args.code, value: crypto.randomUUID() }
          active = pendingJoin.value
        } else {
          active = crypto.randomUUID()
          keep(active)
        }
      }
      if (!active) {
        publish(blank())
        return
      }
      const abort = new AbortController()
      const timer = setTimeout(() => abort.abort(), 8500)
      let data
      try {
        const response = await fetch(rpc, {
          method: 'POST',
          cache: 'no-store',
          credentials: 'omit',
          referrerPolicy: 'no-referrer',
          headers: { apikey, 'Content-Type': 'application/json' },
          signal: abort.signal,
          body: JSON.stringify({ op, ticket: active, ...args }),
        })
        if (!response.ok) throw new Error('rpc')
        data = await response.json()
      } finally {
        clearTimeout(timer)
      }
      if (id !== serial) return
      if (data.left || data.error === 'expired') {
        keep('')
        publish({ ...blank(), error: data.left ? '' : messages.expired })
        return
      }
      if (data.error) {
        if (op === 'join') {
          pendingJoin = null
          // A mistyped or already used code must not erase a working manager tab.
          if (ticket) {
            publish({ busy: false, error: messages.pair })
            void run('read', {}, true)
            return
          }
        }
        if (op === 'start') keep('')
        publish({
          ...(op === 'join' ? blank() : view),
          busy: false,
          error: messages[data.error] || messages.invalid,
        })
        if (data.error === 'stale') void run('read', {}, true)
        return
      }
      if (!['ready', 'requested', 'assigned', 'confirmed', 'done'].includes(data.status))
        throw new Error('rpc')
      if (op === 'join') {
        keep(active)
        pendingJoin = null
      }
      const { connected, pair, ...state } = data
      publish({ data: state, pair: pair || '', connected, error: '', busy: false })
    } catch (e) {
      if (id !== serial) return
      if (op === 'join' && pendingJoin && !ticket) {
        try {
          keep(active)
        } catch {
          /* tab storage disabled */
        }
      }
      publish({
        busy: false,
        error: ['SecurityError', 'QuotaExceededError'].includes(e.name)
          ? '이 탭에서 저장 공간을 사용할 수 없어요. 일반 브라우저 창에서 다시 열어 주세요.'
          : offline,
      })
    } finally {
      if (id === serial) reading = false
    }
  }
  const action = (op, fields) => run(op, { expected: view.data?.version, ...fields })
  const refresh = () => run('read')
  return {
    watch(callback) {
      listener = callback
      callback(ticket && !view.data ? { ...view, busy: true } : view)
      // Let an incoming one-time link take priority over a previous tab session.
      const poll = () => {
        if (!document.hidden && listener === callback) void run('read', {}, true)
      }
      const timer = setInterval(poll, 2000)
      const open = setTimeout(() => {
        if (listener === callback && ticket && !view.data) void refresh()
      }, 0)
      document.addEventListener('visibilitychange', poll)
      window.addEventListener('pageshow', poll)
      return () => {
        if (listener === callback) listener = undefined
        clearInterval(timer)
        clearTimeout(open)
        document.removeEventListener('visibilitychange', poll)
        window.removeEventListener('pageshow', poll)
      }
    },
    start: async () => {
      if (ticket && view.data) {
        await run('leave')
        if (ticket) return
      }
      await run('start')
    },
    request: () => action('request'),
    confirm: () => action('confirm'),
    join: (code) => run('join', { code: code.replace(/[\s-]/g, '').toUpperCase() }),
    assign: (name) => action('assign', { helper_name: name }),
    record: (from, to) => action('record', { from_min: slot(from), to_min: slot(to) }),
    refresh,
    leave: () => run('leave'),
  }
}
