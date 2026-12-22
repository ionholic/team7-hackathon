import { useState, useEffect, useRef } from 'react'
import { apikey } from './demoBridge.js'
import './requestProof.css'

type Reply = {
  key: string
  details: { date: string; field: string; value: string; reason: string }
  photo: string | null
  decision: string | null
  note: string | null
  expires: string
}
async function call(payload: Record<string, string>): Promise<Reply> {
  const r = await fetch('https://qvhaikojlfpzzmcaucke.supabase.co/rest/v1/rpc/swimpyo_request_proof', {
    method: 'POST',
    headers: { apikey, 'Content-Type': 'application/json' },
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    body: JSON.stringify({ payload }),
    signal: AbortSignal.timeout(15000),
  })
  if (!r.ok) throw Error()
  const result = await r.json()
  if (result.error) throw Error(result.error)
  return result
}
function DocumentImage({ photo }: { photo: string }) {
  const [broken, fail] = useState(false)
  if (broken) return <p role="alert">이미지를 표시할 수 없습니다. 자료를 다시 요청하세요.</p>
  return (
    <details open className="rp-photo">
      <summary>첨부 증빙 1장 · 시연용</summary>
      <img
        src={'data:image/jpeg;base64,' + photo}
        alt="근로자가 첨부한 증빙자료"
        onError={() => fail(true)}
      />
    </details>
  )
}

export function ShiftProof({ manager }: { manager: string }) {
  const [photo, set] = useState<string | null>()
  const [attempt, retry] = useState(0)
  const [error, fail] = useState(false)
  useEffect(() => {
    let active = true
    fail(false)
    call({ op: 'shift_read', key: manager })
      .then((r) => {
        if (active) set(r.photo)
      })
      .catch(() => {
        if (active) fail(true)
      })
    return () => {
      active = false
    }
  }, [manager, attempt])
  if (error)
    return (
      <p role="alert">
        첨부 조회 실패{' '}
        <button className="link" onClick={() => retry((v) => v + 1)}>
          다시 조회
        </button>
      </p>
    )
  if (photo === undefined) return <small>첨부 확인 중…</small>
  return photo ? <DocumentImage photo={photo} /> : <small>첨부된 증빙이 없습니다.</small>
}
const store = 'proof.manager.v1'
function keys(): string[] {
  return (sessionStorage.getItem(store) || '').split(',').filter(Boolean)
}
function Review({ token, remove }: { token: string; remove: () => void }) {
  const [item, set] = useState<Reply>()
  const [note, write] = useState('')
  const [checked, check] = useState(false)
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  async function load(decision = '') {
    wait(true)
    fail('')
    try {
      const data = await call({
        op: decision ? 'review' : 'read',
        key: token,
        decision,
        note: note.trim(),
      })
      set(data)
      write('')
      check(false)
    } catch (e) {
      if (e instanceof Error && e.message === 'expired') set(undefined)
      fail('연결이 만료되었거나 요청을 처리할 수 없습니다. 다시 확인하세요.')
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    void load()
  }, [token])
  useEffect(() => {
    if (!item) return
    const timer = setTimeout(
      () => {
        set(undefined)
        fail('연결이 만료되었습니다.')
      },
      Math.max(0, Date.parse(item.expires) - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [item])
  const d = item?.details
  return (
    <article className="rp-item">
      <div className="flex wrap">
        <b>
          사용자 앱 · {d?.date} {d?.field} 정정
        </b>
        <button
          className="link"
          onClick={() => {
            if (
              !item ||
              item.decision === '승인' ||
              item.decision === '반려' ||
              confirm('닫으면 일회용 코드로 다시 연결할 수 없습니다. 이 요청을 닫을까요?')
            )
              remove()
          }}
        >
          이 탭에서 닫기
        </button>
      </div>
      {error && (
        <p role="alert">
          {error}{' '}
          <button className="link" onClick={() => load()}>
            다시 조회
          </button>
        </p>
      )}
      {item && d && (
        <>
          <div className="rp-grid">
            <div>
              <small>요청값</small>
              <h3>{d.value.replace('T', ' ')}</h3>
              <p>사유 · {d.reason}</p>
              <p>
                시연 자료입니다. 가상 진단서는 참고용입니다. 근태 변경은 근무 일지와 별도로 대조하세요.
                실제 근무표나 급여에 반영되지 않습니다.
              </p>
              {item.decision && (
                <p className="rv-result">
                  {item.decision} · {item.note}
                </p>
              )}
            </div>
            {item.photo ? (
              <DocumentImage photo={item.photo} />
            ) : (
              <small>
                {item.decision && item.decision !== '보류' ? '처리 완료 · 첨부 삭제' : '첨부 없음'}
              </small>
            )}
          </div>
          {(!item.decision || item.decision === '보류') && (
            <>
              <label>
                판단 근거 또는 보류 사유
                <input
                  value={note}
                  maxLength={160}
                  onChange={(e) => write(e.target.value)}
                  placeholder="시연용 사유만 입력하세요"
                />
              </label>
              <label>
                <input type="checkbox" checked={checked} onChange={(e) => check(e.target.checked)} />{' '}
                요청과 근거를 대조했습니다.
              </label>
              <div className="row wrap">
                {['보류', '반려', '승인'].map((v) => (
                  <button
                    className={v === '승인' ? 'primary' : 'outline'}
                    key={v}
                    disabled={busy || !note.trim() || (v === '승인' && !checked)}
                    onClick={() => load(v)}
                  >
                    {v}
                  </button>
                ))}
                <small>승인·반려 시 이미지를 삭제하고 결과를 회신합니다.</small>
              </div>
            </>
          )}
        </>
      )}
    </article>
  )
}
export function RequestProof() {
  const [ids, list] = useState(keys)
  const [code, type] = useState('')
  const [error, fail] = useState('')
  const lock = useRef(false)
  const [busy, wait] = useState(false)
  function remember(next: string[]) {
    sessionStorage.setItem(store, next.join(','))
    list(next)
  }
  async function join(value: string) {
    if (lock.current) return
    lock.current = true
    wait(true)
    fail('')
    try {
      const result = await call({ op: 'join', code: value.trim().toUpperCase() })
      remember([result.key, ...keys()])
      type('')
      history.replaceState(null, '', '#inbox')
    } catch {
      fail('연결에 실패했습니다. 일회용 코드와 만료 여부를 확인하세요.')
    } finally {
      lock.current = false
      wait(false)
    }
  }
  useEffect(() => {
    function invite() {
      const code = new URLSearchParams(location.hash.split('?')[1]).get('proof')
      if (code) void join(code)
    }
    invite()
    window.addEventListener('hashchange', invite)
    return () => window.removeEventListener('hashchange', invite)
  }, [])
  return (
    <section className="card panel rp-card">
      <h2>사용자 앱 · 근태 정정 접수</h2>
      <small>
        사용자 앱에서 받은 12자리 코드를 입력하세요. 근무 교체는 아래 ‘근무 조정 시연’에서 연결합니다.
      </small>
      <form
        className="row wrap"
        onSubmit={(e) => {
          e.preventDefault()
          void join(code)
        }}
      >
        <input
          placeholder="정정 요청 코드 12자리"
          aria-label="정정 요청 코드"
          maxLength={12}
          value={code}
          onChange={(e) => type(e.target.value.toUpperCase())}
        />
        <button disabled={busy || !/^[A-F0-9]{12}$/.test(code)} className="primary">
          요청 연결
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {ids.map((id) => (
        <Review key={id} token={id} remove={() => remember(keys().filter((v) => v !== id))} />
      ))}
    </section>
  )
}
