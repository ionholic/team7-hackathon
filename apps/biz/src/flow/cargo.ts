import type { Block, Options, Vessel } from './night.ts'

// Independent, fictional job tickets. A port call does not imply an order or a member of staff.
export const scopes = [
  '날짜별 의뢰',
  '선적 · 통상 마감',
  '선적 · 출항 뒤 정정 문의',
  '양하 · 검수표 마감',
  '양하 · 장치장 대조 포함',
]
export const decisions = [
  '역할·시간 확인 후 인수',
  '요청만 보냄',
  '다른 업무와 겹침',
  '보조 인력만 가능',
]
export const scopeOn = (n: number) =>
  [3, 4, 8, 15, 21, 25, 31, 36, 39, 42, 50, 57, 59].includes(n)
    ? 2
    : [6, 18, 23, 38, 47, 54].includes(n)
      ? 4
      : [5, 26, 49].includes(n)
        ? 3
        : 1
export const noPrior = (n: number) => [3, 11, 16, 19, 25, 32, 37, 39, 40, 43, 48, 56, 57].includes(n)
export const outside = (n: number, i: number) =>
  (i === 0 && [21, 29, 36, 47, 52, 59].includes(n)) || (n === 20 && i === 1)
export const orderId = (n: number, code: string) => 'G' + String(n).padStart(2, '0') + '-' + code

export type OrderStep = {
  name: string
  where: string
  owner: string
  due: number
  start?: number
  end?: number
  note: string
}
export const fieldWorker = '야간 담당'
export const reliefWorker = '당직 검수사'
export const leftOpen = '반장 확인 필요'

// Occupy a contiguous window without interrupting another task or a radio assignment.
// The optional last window can overrun the planned handover only when already started.
function occupy(
  blocks: Block[],
  from: number,
  len: number,
  why: string,
  cutoff: number,
  extend: boolean,
) {
  for (let i = 0; i < blocks.length; i++) {
    const x = blocks[i]
    if (x.kind !== 'free' && x.kind !== 'idle') continue
    const a = Math.max(from, x.a),
      b = a + len
    if (a >= x.b || a >= cutoff || (b > x.b && !(extend && i === blocks.length - 1))) continue
    blocks.splice(
      i,
      1,
      ...(x.a < a ? [{ ...x, b: a }] : []),
      { a, b, kind: 'desk', why },
      ...(b < x.b ? [{ ...x, a: b }] : []),
    )
    return a
  }
  return undefined
}
export function reserve(blocks: Block[], a: number, b: number, why: string) {
  if (b <= a) return
  const pieces = blocks.flatMap<Block>((x) => {
    if (x.kind !== 'free' || x.b <= a || x.a >= b) return [x]
    return [
      ...(x.a < a ? [{ ...x, b: a }] : []),
      { a: Math.max(a, x.a), b: Math.min(b, x.b), kind: 'idle', why },
      ...(x.b > b ? [{ ...x, a: b }] : []),
    ]
  })
  blocks.splice(0, blocks.length, ...pieces)
}

export function planFollowup(
  n: number,
  o: Options,
  ship: Vessel | undefined,
  blocks: Block[],
  cutoff: number,
  scope: number,
  canHelp: boolean,
) {
  const log: OrderStep[] = []
  const yard = scope === 4
  const review = scope === 2 || yard
  const work = yard ? '장치장 이동·표식 대조·복귀' : '검수표·선적지시서 대조'
  let handed = false
  let pending = false
  let replyAt: number | undefined
  let requested: number | undefined
  const item = yard ? '화물 24묶음 중 1묶음의 장치 위치 불일치' : '코일 24개 중 1개의 표식 번호 불일치'
  const ref = ship?.code ?? ''
  const note = '대조 대상 ' + ref + '-24 · 목록 2판과 기록 08번 확인'
  if (ship && review) {
    // The discrepancy concerns a stored parcel or an office record, never re-boarding a departed vessel.
    requested = ship.carry ? 26 : yard ? ship.cargoEnd + 45 : ship.depart + 19
    const ownerJob = (name: string, where: string, due: number, len: number, info: string) => {
      const start = occupy(blocks, due, len, ref + '선 ' + name, cutoff, true)
      if (start === undefined) pending = true
      const end = start === undefined ? undefined : start + len
      log.push({
        name,
        where,
        owner: start === undefined ? leftOpen : fieldWorker,
        due,
        start,
        end,
        note: info,
      })
      return end
    }
    const firstEnd = ownerJob(work, yard ? '장치장' : '사무실', requested, yard ? 42 : 24, note)
    if (firstEnd !== undefined) {
      // Acceptance by a designated on-duty reviewer includes a real handover. An unanswered request is not cover.
      let transferredAt: number | undefined
      if (o.pass && canHelp) {
        const a = occupy(blocks, firstEnd, 8, ref + '선 미결 자료 전달·인수 확인', cutoff, false)
        if (a !== undefined) {
          handed = true
          transferredAt = a + 8
          log.push({
            name: '자료 전달·인수 확인',
            where: '사무실',
            due: firstEnd,
            start: a,
            end: a + 8,
            owner: fieldWorker,
            note: '당직 검수사와 미결 1건·기록 번호 공유',
          })
        }
      }
      const delay = o.reply || (n === 4 ? 124 : 45 + ((n * 37) % 115))
      const waitingFrom = firstEnd
      if (delay < 0) {
        pending = true
        if (!handed) reserve(blocks, firstEnd, cutoff, '회신 시각 미정 · 이탈 승인 미확인')
        log.push({
          name: '회신 대기',
          owner: handed ? reliefWorker : leftOpen,
          where: '사무실',
          due: firstEnd + 30,
          note: '30분 뒤 반장이 다시 확인 · 해소 전까지 정정 보류',
        })
      } else {
        replyAt = waitingFrom + delay
        const next = yard ? '위치 내역 대조·결과 전달' : '정정 근거 정리·검토 요청'
        const len = yard ? 21 : 36
        if (handed && transferredAt !== undefined) {
          const start = Math.max(transferredAt, replyAt)
          if (start + len <= 780) {
            log.push({
              name: next,
              where: '사무실',
              owner: reliefWorker,
              due: replyAt,
              start,
              end: start + len,
              note: '인수한 당직자 처리 · 원담당 업무에서 제외',
            })
          } else {
            pending = true
            log.push({
              name: next,
              where: '사무실',
              owner: leftOpen,
              due: replyAt,
              note: '당직 지원 종료 08시 초과 · 후속 담당 지정 필요',
            })
          }
        } else {
          reserve(blocks, firstEnd, Math.min(cutoff, replyAt), '회신 대기 · 이탈 승인 미확인')
          ownerJob(next, '사무실', replyAt, len, '회신 근거 첨부 · 최종 승인권자 검토 별도')
        }
      }
    }
  }
  const end = blocks.at(-1)?.b || 0
  // A worker cannot go back on duty automatically after leaving. The reviewer remains a different role.
  const last = log.at(-1)
  const nextOwner = pending
    ? last?.owner === reliefWorker
      ? reliefWorker
      : '현장 반장'
    : '서류 검토 담당'
  const nextAt = last ? (last.end ?? last.due) : undefined
  return {
    ship,
    log,
    item,
    requested,
    replyAt,
    handed,
    pending,
    nextOwner,
    nextAt,
    review: review && !!ship,
    end,
  }
}
