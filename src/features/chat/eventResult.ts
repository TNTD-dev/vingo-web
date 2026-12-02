import { eventOperation } from '@/blocks/eventPayloads'
import { root, str } from '@/blocks/payloads'
import type { ChatBlock } from '@/features/chat/chatApi'
import type { ChatItem } from '@/features/chat/chatReducer'

export function keepsEventResult(block: ChatBlock) {
  const { operation } = eventOperation(block)
  return (
    root(block).status === 'SUCCEEDED' &&
    (operation === 'CREATE_EVENT' ||
      operation === 'PUBLISH_EVENT' ||
      operation === 'CREATE_SHOWTIME' ||
      operation === 'UPDATE_EVENT_PRICING')
  )
}

export function eventResultId(block: ChatBlock, items: ChatItem[]) {
  const direct = eventOperation(block).eventId
  if (direct) return direct
  const actionId = str(root(block).action_id)
  if (!actionId) return
  for (const item of items) {
    if (item.kind !== 'assistant') continue
    const proposal = item.blocks.find((entry) => entry.type === 'ConfirmAction' && root(entry).action_id === actionId)
    if (proposal) return eventOperation(proposal).eventId
  }
}
