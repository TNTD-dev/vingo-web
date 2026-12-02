import { root, str } from '@/blocks/payloads'
import { seatLayoutDisplay, layoutType, readPreview } from '@/blocks/venuePayloads'
import type { ChatBlock } from '@/features/chat/chatApi'
import type { ChatItem } from '@/features/chat/chatReducer'

export function seatLayoutResultContext(result: ChatBlock, items: ChatItem[]) {
  const data = root(result)
  if (data.operation !== 'SEAT_LAYOUT' || data.status !== 'SUCCEEDED') return undefined
  const actionId = str(data.action_id)
  let sessionId = str(data.session_id)
  let type = layoutType(data.layout_type)
  let name: string | undefined
  const previews: ChatBlock[] = []
  for (const item of items) {
    if (item.kind !== 'assistant') continue
    for (const block of item.blocks) {
      if (block === result) break
      if (block.type === 'VenueImportPreview') previews.push(block)
      if (actionId && block.type === 'ConfirmAction' && root(block).action_id === actionId) {
        const display = seatLayoutDisplay(block)
        sessionId ??= display.sessionId
        name ??= display.venueName
      }
    }
    if (item.blocks.includes(result)) break
  }
  if (sessionId) {
    const preview = previews.findLast((block) => root(block).session_id === sessionId)
    if (preview) {
      type ??= readPreview(preview).layoutType
      name ??= readPreview(preview).name
    }
  }
  return { sessionId, layoutType: type, name }
}
