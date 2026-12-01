import { useEffect, useRef } from 'react'

import { isoDate, isRecord, root, str } from '@/blocks/payloads'
import type { ChatBlock } from '@/features/chat/chatApi'
import type { ChatState } from '@/features/chat/chatReducer'
import { selectionFromBlock } from '@/features/chat/seatSelectionSync'
import { useChatSidePanel } from '@/features/chat/sidePanel'

export function SeatSelectionBridge({ state }: { state: ChatState }) {
  const dispatch = useChatSidePanel()?.dispatchSelection
  const processed = useRef(new WeakSet<ChatBlock>())
  const seen = useRef(new Map<string, string>())
  const conversation = useRef(state.conversationId)

  useEffect(() => {
    if (!dispatch) return
    if (conversation.current !== state.conversationId) {
      if (conversation.current !== undefined) dispatch({ type: 'reset' })
      seen.current.clear()
      processed.current = new WeakSet<ChatBlock>()
      conversation.current = state.conversationId
    }
    for (const item of state.items) {
      if (item.kind !== 'assistant' || (state.awaiting && !item.done)) continue
      for (const [index, block] of item.blocks.entries()) {
        if (processed.current.has(block)) continue
        processed.current.add(block)
        const selection = selectionFromBlock(block)
        const key = `${item.id}/${block.id ?? index}`
        if (selection) {
          const fingerprint = JSON.stringify(selection)
          if (seen.current.get(key) === fingerprint) continue
          seen.current.set(key, fingerprint)
          dispatch({ type: 'choose', value: selection })
          const actionId = selection.actionId
          const status = actionId ? state.actions[actionId] : undefined
          if (actionId && status) {
            dispatch({ type: 'result', actionId, status, expiresAt: state.actionHoldExpires?.[actionId] })
          }
        } else if (block.type === 'SeatMap' && str(root(block).showtime_id)) {
          const fingerprint = `overview:${str(root(block).showtime_id)}`
          if (seen.current.get(key) !== fingerprint) {
            seen.current.set(key, fingerprint)
            dispatch({ type: 'reset' })
          }
        } else if (block.type === 'ActionResult') {
          const raw = root(block)
          const actionId = str(raw.action_id)
          const status =
            raw.status === 'SUCCEEDED'
              ? 'confirmed'
              : raw.status === 'REJECTED'
                ? 'rejected'
                : raw.status === 'EXPIRED'
                  ? 'expired'
                  : undefined
          const data = isRecord(raw.result) ? raw.result : {}
          if (!actionId || !status || seen.current.get(key) === status) continue
          seen.current.set(key, status)
          dispatch({ type: 'result', actionId, status, expiresAt: isoDate(raw.expires_at ?? data.expires_at) })
        }
      }
    }
    for (const [actionId, status] of Object.entries(state.actions)) {
      dispatch({ type: 'result', actionId, status, expiresAt: state.actionHoldExpires?.[actionId] })
    }
  }, [dispatch, state])

  return null
}
