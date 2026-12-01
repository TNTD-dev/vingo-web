import { isoDate, isRecord, num, parseSeatMap, recList, root, str, strList } from '@/blocks/payloads'
import type { ActionState } from '@/blocks/types'
import type { ChatBlock } from '@/features/chat/chatApi'

export type ChatSeatSelection = {
  showtimeId: string
  zoneId: string
  zoneName?: string
  kind: 'SEATED' | 'STANDING'
  seatIds: string[]
  quantity: number
  source: 'agent' | 'user' | 'proposal' | 'held'
  actionId?: string
  expiresAt?: string
  total?: number
}

export type SeatSelectionState = {
  current?: ChatSeatSelection
  proposal?: ChatSeatSelection
  previous?: ChatSeatSelection
}

export type SeatSelectionEvent =
  | { type: 'choose'; value: ChatSeatSelection }
  | { type: 'resolve'; from: ChatSeatSelection; value: ChatSeatSelection }
  | { type: 'result'; actionId: string; status: ActionState; expiresAt?: string }
  | { type: 'reset' }

function ids(value: unknown) {
  return [...new Set(strList(value).filter(Boolean))]
}

export function selectionFromBlock(block: ChatBlock): ChatSeatSelection | undefined {
  const payload = root(block)
  if (block.type === 'SeatMap') {
    const map = parseSeatMap(block)
    if (!map.showtimeId || !map.zoneId) return undefined
    const suggested =
      num(payload.available_count) === undefined
        ? recList(payload.seats)
            .filter((seat) => !str(seat.status))
            .map((seat) => str(seat.seat_id))
        : []
    const seatIds = ids(map.selected.length ? map.selected : suggested)
    const standing = !seatIds.length && (map.quantity !== undefined || payload.kind === 'STANDING')
    return {
      showtimeId: map.showtimeId,
      zoneId: map.zoneId,
      zoneName: map.zoneLabel === 'Khu ghế' ? undefined : map.zoneLabel,
      kind: standing ? 'STANDING' : 'SEATED',
      seatIds,
      quantity: standing ? Math.max(1, Math.floor(map.quantity ?? 1)) : seatIds.length,
      source: 'agent',
    }
  }
  if (block.type !== 'ConfirmAction' || (payload.kind ?? payload.operation) !== 'HOLD_SEATS') return undefined
  const display = isRecord(payload.display) ? payload.display : {}
  const showtimeId = str(display.showtime_id)
  const zoneId = str(display.zone_id)
  const actionId = str(payload.action_id)
  const seatIds = ids(display.seat_ids)
  if (!seatIds.length && (display.kind === 'SEATED' || strList(display.seats).length > 0)) return undefined
  const quantity = seatIds.length || num(display.quantity)
  if (!showtimeId || !zoneId || !actionId || !quantity || quantity < 1 || !Number.isInteger(quantity)) return undefined
  const order = isRecord(payload.order) ? payload.order : undefined
  return {
    showtimeId,
    zoneId,
    zoneName: str(display.zone),
    kind: seatIds.length ? 'SEATED' : 'STANDING',
    seatIds,
    quantity,
    source: 'proposal',
    actionId,
    expiresAt: isoDate(order?.expires_at ?? display.expires_at),
    total: num(display.total ?? display.total_amount),
  }
}

export function sameSeatChoice(a: ChatSeatSelection | undefined, b: ChatSeatSelection | undefined) {
  return (
    !!a &&
    !!b &&
    a.showtimeId === b.showtimeId &&
    a.zoneId === b.zoneId &&
    a.kind === b.kind &&
    a.quantity === b.quantity &&
    a.seatIds.length === b.seatIds.length &&
    a.seatIds.every((id) => b.seatIds.includes(id))
  )
}

export function seatSelectionReducer(state: SeatSelectionState, event: SeatSelectionEvent): SeatSelectionState {
  switch (event.type) {
    case 'reset':
      return {}
    case 'choose': {
      const value = event.value
      if (value.source === 'proposal') {
        return {
          current: value,
          proposal: value,
          previous: state.current?.source === 'proposal' ? state.previous : state.current,
        }
      }
      if (value.source === 'user') {
        if (state.current?.source === 'held') return state
        return { ...state, current: sameSeatChoice(value, state.proposal) ? state.proposal : value }
      }
      return { current: value }
    }
    case 'resolve':
      return state.current === event.from ? { ...state, current: event.value } : state
    case 'result': {
      const { proposal, current, previous } = state
      if (current?.source === 'held' && current.actionId === event.actionId) {
        if (event.status === 'confirmed' && event.expiresAt && event.expiresAt !== current.expiresAt) {
          return { current: { ...current, expiresAt: event.expiresAt } }
        }
        if (event.status === 'expired') {
          return { current: { ...current, source: 'user', actionId: undefined, expiresAt: undefined } }
        }
      }
      if (proposal?.actionId !== event.actionId || !proposal) return state
      if (event.status === 'confirmed') {
        return { current: { ...proposal, source: 'held', expiresAt: event.expiresAt ?? proposal.expiresAt } }
      }
      if (event.status === 'rejected' || event.status === 'expired') {
        return {
          current:
            current?.source === 'user'
              ? current
              : (previous ?? { ...proposal, source: 'user', actionId: undefined, expiresAt: undefined }),
        }
      }
      return state
    }
  }
}
