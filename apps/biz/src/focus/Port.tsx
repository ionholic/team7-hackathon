import boardExample from './samples/berths.json'
import weatherExample from './samples/weather.json'
import { useEffect, useState } from 'react'
import { CloudSun, ExternalLink, RefreshCw, Ship, Upload } from 'lucide-react'
import { shipDays, relief, recount, actual, hm, arrivalNote, type Ops } from './field.ts'
import { berthStats } from './berthStats.ts'
import {
  forecastAt,
  display,
  freshBoard,
  parseWeather,
  site,
  weatherEndpoint,
  assignment,
  berthOverlap,
  type Conditions,
} from '../portFeed.ts'
import type { VesselFeed } from '../vesselFeed.ts'
function embedded<T>(key: string, fn: (x: unknown) => T): T | null {
  try {
    return fn(JSON.parse(document.getElementById(key)?.textContent || 'null'))
  } catch {
    return null
  }
}
const saved = embedded('kit-data', freshBoard) ?? freshBoard(boardExample)
const savedWeather = embedded('meteo-data', parseWeather) ?? parseWeather(weatherExample)
let feed = saved
let meteo: Conditions | null = null
let mode = '저장본'
const server = location.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(location.hostname)
export function Port({ s }: { s: Ops }) {
  const [type, choose] = useState('현장 일지'),
    [selected, pick] = useState(2),
    [rows, set] = useState<VesselFeed | null>(feed),
    [conditions, setConditions] = useState<Conditions | null>(meteo)
  const [error, note] = useState(''),
    [index, change] = useState(0),
    [busy, wait] = useState(false),
    [revision, refresh] = useState(0)
  useEffect(() => {
    const control = new AbortController()
    const run = async () => {
      wait(true)
      const issues: string[] = []
      const get = (url: string) =>
        fetch(url, {
          signal: AbortSignal.any([control.signal, AbortSignal.timeout(10000)]),
          referrerPolicy: 'no-referrer',
        }).then((v) => {
          if (!v.ok) throw Error()
          return v.json()
        })
      await Promise.all([
        server && (mode !== '파일' || revision > 0)
          ? get('/api/vessels')
              .then((v) => {
                if (!control.signal.aborted) {
                  feed = freshBoard(v)
                  mode = '공개표 조회'
                  set(feed)
                  change(0)
                }
              })
              .catch(() => issues.push('선석표'))
          : null,
        get(weatherEndpoint)
          .then((v) => {
            if (!control.signal.aborted) {
              meteo = parseWeather(v)
              setConditions(meteo)
            }
          })
          .catch(() => issues.push('기상')),
      ])
      if (!control.signal.aborted) {
        wait(false)
        note(issues.length ? issues.join('·') + ' 갱신 실패 · 기존 자료를 유지합니다.' : '')
      }
    }
    run()
    return () => control.abort()
  }, [revision])
  const ship = shipDays[selected],
    v = rows?.vessels[index] ?? rows?.vessels[0],
    stats = rows && berthStats(rows.vessels)
  const when =
    type === '현장 일지' ? '2026-' + ship.etb.replace('/', '-').replace(' ', 'T') : (v?.eta ?? '')
  const live = forecastAt(conditions, when)
  const w = live ?? forecastAt(savedWeather, when)
  const cached = live ? 'API 모델값' : '저장 모델값'
  return (
    <>
      <div className="fx-row">
        <h1>선박과 날씨</h1>
        <button className="fx-plain" disabled={busy} onClick={() => refresh(revision + 1)}>
          <RefreshCw size={15} />
          {busy ? '조회 중' : server ? '자료 갱신' : '날씨 갱신'}
        </button>
      </div>
      <div className="fx-switch fx-port-switch">
        {['현장 일지', '공개 선석표'].map((label) => (
          <button aria-pressed={type === label} onClick={() => choose(label)} key={label}>
            {label}
          </button>
        ))}
      </div>
      <div className="fx-columns">
        <section className="fx-card">
          {type === '현장 일지' ? (
            <>
              <div className="fx-row">
                <h2>야간조 전후 항차</h2>
                <span className="fx-tag">가상 6항차</span>
              </div>
              <p className="fx-help">
                12월 22일 01:40 기준 · 이미 지난 시각만 현장 기록으로 표시합니다.
              </p>
              {shipDays.map((x, i) => (
                <button
                  key={x.ship}
                  className="fx-ship fx-select"
                  aria-pressed={i === selected}
                  onClick={() => pick(i)}
                >
                  <span className="fx-square">{x.berth}</span>
                  <div>
                    <b>
                      {x.ship} · {x.cargo}
                    </b>
                    <small>{x.ata ? '입항 기록 ' + x.ata : '입항 예정 ' + x.eta}</small>
                  </div>
                  <span className="fx-tag">{x.atd ? '출항 완료' : x.start ? '검수 중' : '도착 전'}</span>
                </button>
              ))}
            </>
          ) : (
            <>
              <div className="fx-row">
                <h2>광양항 공개 일정</h2>
                <span className="fx-tag">{rows ? mode : '자료 없음'}</span>
              </div>
              {rows && v && stats ? (
                <>
                  <p className="fx-help">
                    {rows.source} · {display(rows.fetchedAt)} KST
                  </p>
                  <div className="fx-pair">
                    <div>
                      <small>접안 예정</small>
                      <b>
                        {stats.count}항차 · 야간 {stats.night}건
                      </b>
                    </div>
                    <div>
                      <small>접안부터 출항까지 예정</small>
                      <b>
                        {stats.stays.length
                          ? stats.stays[0] / 60 + '~' + stats.stays.at(-1)! / 60 + '시간'
                          : '자료 없음'}
                      </b>
                    </div>
                  </div>
                  <select
                    className="fx-selectbox"
                    aria-label="공개 항차"
                    value={index}
                    onChange={(e) => change(+e.target.value)}
                  >
                    {rows.vessels.map((x, i) => (
                      <option key={x.id} value={i}>
                        {display(x.eta)} · {x.name}
                      </option>
                    ))}
                  </select>
                  <h3>
                    {v.name} · {v.berth}선석
                  </h3>
                  <div className="fx-pair">
                    <div>
                      <small>접안 예정</small>
                      <b>{display(v.eta)}</b>
                    </div>
                    <div>
                      <small>출항 예정</small>
                      <b>{display(v.etd)}</b>
                    </div>
                  </div>
                  <p>
                    접안 시점에 사용 예정인 선석 {berthOverlap(rows, v).berths}곳 ·{' '}
                    {assignment(v).group
                      ? assignment(v).group + '조 근무 시간대'
                      : '기본 근무표 범위 밖'}
                  </p>
                  <small>
                    선석은 배가 부두에 머무는 자리입니다. 이 자료에는 실제 입항·출항 기록과 검수 실적이
                    없습니다. 예정 시간이 서로 겹쳐도 실제 충돌을 뜻하지 않습니다.
                  </small>
                </>
              ) : (
                <p>공개표를 가져올 수 없습니다. 현장 일지에서 가상 항차를 확인하세요.</p>
              )}
              <div className="fx-row">
                <a className="fx-link" href={site} target="_blank" rel="noreferrer">
                  터미널 원문 <ExternalLink />
                </a>
                <label className="fx-file fx-link">
                  <Upload size={15} />
                  선석표 JSON
                  <input
                    type="file"
                    accept=".json"
                    disabled={busy}
                    onChange={async (e) => {
                      const f = e.target.files?.[0]
                      e.target.value = ''
                      if (f)
                        try {
                          if (f.size > 1000000) throw Error()
                          feed = freshBoard(JSON.parse(await f.text()))
                          mode = '파일'
                          set(feed)
                          change(0)
                          note('파일을 불러왔습니다.')
                        } catch {
                          note('형식을 확인하세요. 기존 자료를 유지합니다.')
                        }
                    }}
                  />
                </label>
              </div>
            </>
          )}
        </section>
        <div className="fx-stack">
          {type === '현장 일지' ? (
            <section className="fx-card">
              <h2>
                <Ship size={19} /> {ship.ship} · {ship.berth}선석
              </h2>
              <div className="fx-events">
                <div>
                  <b>구분</b>
                  <small>예정</small>
                  <small>현장 기록</small>
                </div>
                {[
                  ['입항', ship.eta, ship.ata],
                  ['접안', ship.etb, ship.atb],
                  ['검수 시작', '', ship.start],
                  ['검수 종료', '', ship.finish],
                  ['출항', ship.etd, ship.atd],
                ].map(([label, a, b]) => (
                  <div key={label}>
                    <b>{label}</b>
                    <span>{a || '—'}</span>
                    <span>{b || '—'}</span>
                  </div>
                ))}
              </div>
              <small>
                입항은 항구에 들어오는 시점, 접안은 부두에 배를 대는 시점입니다. 검수 시작은 현장
                일지에서 따로 기록합니다.
              </small>
              {ship === shipDays[2] && (
                <details className="fx-fold">
                  <summary>입항 지연과 근무 대기가 다른 이유</summary>
                  <p>
                    {arrivalNote(ship)} · 김민수 대기 {hm(actual[0][1])}
                  </p>
                  <p>
                    앞선 검수를 21:26에 마치고 23:00에 새 검수를 시작했습니다. 선박이 늦은 시간과
                    검수원이 기다린 시간을 따로 셉니다.
                  </p>
                  <a className="fx-link" href="#manager">
                    오늘 실작업 보기 →
                  </a>
                </details>
              )}
              {ship === recount.vessel && (
                <div className="fx-info">
                  <b>02시 재계수 · 지원 2명</b>
                  <p>
                    {s.backup
                      ? '김민수의 교대를 02:30으로 옮겼습니다. 인계 가능 여부를 현장에서 다시 확인하세요.'
                      : '수량이 맞지 않아 현장과 장부를 대조합니다. 02시 교대에 ' +
                        relief(s).short +
                        '명이 부족합니다.'}
                  </p>
                  <a className="fx-link" href="#manager/roster">
                    근무표에서 인계 확인 →
                  </a>
                </div>
              )}
            </section>
          ) : (
            <section className="fx-card">
              <h2>같은 항차의 일정 수정 사례</h2>
              <p>12/21 10선석 · JWON12</p>
              <div className="fx-events">
                <div>
                  <b>조회</b>
                  <small>접안 예정</small>
                  <small>출항 예정</small>
                </div>
                <div>
                  <b>22:16</b>
                  <span>21일 18:00</span>
                  <span>22일 00:00</span>
                </div>
                <div>
                  <b>23:37</b>
                  <span>21일 19:02</span>
                  <span>21일 22:55</span>
                </div>
              </div>
              <small>
                2026년 12월 21일 같은 공개표의 두 저장 시점을 대조했습니다. 예정 시각의 수정 내역입니다.
              </small>
            </section>
          )}
          <section className="fx-card">
            <div className="fx-row">
              <h3>
                <CloudSun size={20} /> 광양항 인근 기상
              </h3>
              <span className="fx-tag">{w ? cached : '미제공'}</span>
            </div>
            {w ? (
              <>
                <small>접안 예정 시간대 · {display(w.time)} KST</small>
                <h2>
                  {w.temp}°C　{w.wind} m/s　{w.rain} mm
                </h2>
                <small>
                  기온 · 풍속 · 강수량 순서입니다. 현장 실측 및 개인 피로도 판정에 쓰지 않습니다.
                </small>
              </>
            ) : (
              <p className="fx-help">
                해당 시간대의 모델값이 없습니다. 다른 날의 현재 날씨를 대입하지 않습니다.
              </p>
            )}
            <a className="fx-link" href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Open-Meteo · CC BY 4.0 <ExternalLink />
            </a>
          </section>
          {error && <small role="status">{error}</small>}
        </div>
      </div>
    </>
  )
}
