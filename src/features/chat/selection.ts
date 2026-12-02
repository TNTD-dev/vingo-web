import type {
  ChatMessageRequestSelection as Selection,
  ChatMessageRequestSelectionLinesItem,
} from '@/api/generated/model'
import { isRecord } from '@/blocks/payloads'

const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i

export function selectionFor(type: string, payload: Record<string, unknown>) {
  switch (type) {
    case 'eventlist.select':
      return validated('EVENT', [payload.event_id])
    case 'showtimelist.select':
      return validated('SHOWTIME', [payload.showtime_id])
    case 'zonelist.select':
      return validated('ZONE', [payload.zone_id])
    case 'seatmap.select':
      if ('lines' in payload) return validatedLines(payload.lines)
      if (
        typeof payload.quantity === 'number' &&
        Number.isInteger(payload.quantity) &&
        payload.quantity > 0 &&
        (payload.seats === undefined || (Array.isArray(payload.seats) && payload.seats.length === 0))
      )
        return validated('ZONE', [payload.zone_id])
      return payload.agent_seats === true ? validated('SEATS', payload.seats) : validated('ZONE', [payload.zone_id])
    default:
      return undefined
  }
}

function validated(type: Selection['type'], values: unknown): Selection | undefined {
  if (!Array.isArray(values) || values.length === 0) return undefined
  const ids = new Set<string>()
  for (const id of values) {
    if (typeof id !== 'string' || !UUID.test(id)) return undefined
    ids.add(id.toLowerCase())
  }
  return { type, ids: [...ids] }
}

function validatedLines(value: unknown) {
  if (!Array.isArray(value) || !value.length || value.length > 10) return undefined
  const lines: ChatMessageRequestSelectionLinesItem[] = []
  for (const item of value) {
    if (!isRecord(item) || typeof item.zone_id !== 'string' || !UUID.test(item.zone_id)) return undefined
    const zone_id = item.zone_id.toLowerCase()
    if (lines.some((line) => line.zone_id === zone_id) || 'seat_ids' in item === 'quantity' in item) return undefined
    if ('seat_ids' in item) {
      const seats = validated('SEATS', item.seat_ids)
      if (
        !seats ||
        !Array.isArray(item.seat_ids) ||
        item.seat_ids.length > 20 ||
        seats.ids.length !== item.seat_ids.length
      )
        return undefined
      lines.push({ zone_id, seat_ids: seats.ids })
    } else {
      const quantity = item.quantity
      if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) return undefined
      lines.push({ zone_id, quantity })
    }
  }
  return { selection_lines: lines }
}
