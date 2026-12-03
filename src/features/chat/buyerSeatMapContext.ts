import { parseEventList, root, str } from '@/blocks/payloads'
import type { ChatBlock } from './chatApi'
import type { ChatItem } from './chatReducer'

/** Agent có thể trả SeatMap chỉ có showtime_id; lấy sự kiện từ thẻ cùng lượt hoặc suất khớp chính xác. */
export function buyerSeatMapContext(block: ChatBlock, current: ChatItem, items: ChatItem[]): ChatBlock {
  const payload = root(block)
  if (block.type !== 'SeatMap' || str(payload.event_id)) return block
  const showtimeId = str(payload.showtime_id)
  if (!showtimeId) return block
  const end = items.indexOf(current)
  const prior = end < 0 ? [current] : items.slice(0, end + 1).reverse()
  for (const item of prior) {
    if (item.kind !== 'assistant') continue
    for (const candidate of item.blocks) {
      if (candidate.type !== 'EventList') continue
      const events = parseEventList(candidate).events
      const match =
        events.find((event) => event.showtimeId === showtimeId) ??
        (item === current && events.length === 1 && !events[0].showtimeId ? events[0] : undefined)
      if (match?.eventId)
        return {
          ...block,
          payload: { ...payload, event_id: match.eventId, starts_at: payload.starts_at ?? match.startsAt },
        }
    }
  }
  return block
}
