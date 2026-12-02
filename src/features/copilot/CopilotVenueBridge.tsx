import { getGetAdminEventQueryKey } from '@/api/generated/endpoints/admin-catalog/admin-catalog'
import { targetForEvent } from '@/features/copilot/eventPanelTarget'
import type { EventPanelTarget } from '@/blocks/eventPanelState'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef } from 'react'

import type { VenuePanelTarget } from '@/blocks/venuePanelContext'
import { completedVenueQuery } from '@/blocks/venuePreviewQuery'
import { seatLayoutResultContext } from '@/features/chat/seatLayoutResult'
import { previewIssues, readPreview, savedVenue } from '@/blocks/venuePayloads'
import type { ChatBlock } from '@/features/chat/chatApi'
import type { ChatState } from '@/features/chat/chatReducer'

export type FormPreview = { formId?: string; block: ChatBlock; preview: ReturnType<typeof readPreview> }

export function CopilotVenueBridge({
  state,
  open,
  reset,
  setFormPreview,
  consumeSubmittedForm,
}: {
  state: ChatState
  open: (target: VenuePanelTarget) => void
  reset: () => void
  setFormPreview: (preview: FormPreview) => void
  consumeSubmittedForm: () => string | undefined
}) {
  const client = useQueryClient()
  const latest = useMemo(() => {
    let preview: FormPreview | undefined
    let event: ChatBlock | undefined
    let eventTarget: EventPanelTarget | undefined
    let lastEvent: EventPanelTarget | undefined
    let result: EventPanelTarget | undefined
    for (const item of state.items) {
      if (item.kind !== 'assistant') continue
      for (const block of item.blocks) {
        const target = targetForEvent(block, state.items)
        if (target) {
          const previous =
            lastEvent && (!target.eventId || !lastEvent.eventId || target.eventId === lastEvent.eventId)
              ? lastEvent
              : undefined
          const newEvent =
            block.type === 'EventForm' ||
            (block.type === 'ConfirmAction' && !target.eventId && target.step === 1) ||
            (block.type === 'ActionResult' && block.payload?.operation === 'CREATE_EVENT')
          eventTarget =
            target.block.type === 'EventForm'
              ? target
              : {
                  ...target,
                  eventId: target.eventId ?? (newEvent ? undefined : previous?.eventId),
                  title: target.title ?? previous?.title,
                  layout: target.layout ?? previous?.layout,
                  previewId: previous?.step === target.step ? (previous.previewId ?? previous.block.id) : undefined,
                }
          if (item.live && block.type === 'ActionResult' && eventTarget.eventId) result = eventTarget
          lastEvent = eventTarget
          event = block
          continue
        }
        if (!item.live) continue
        if (block.type === 'VenueImportPreview') {
          preview = { block, preview: readPreview(block) }
          event = block
          eventTarget = undefined
        } else if (
          block.type === 'ActionResult' &&
          (savedVenue(block) || seatLayoutResultContext(block, state.items)?.sessionId)
        ) {
          event = block
          eventTarget = undefined
        }
      }
    }
    return { event, preview, eventTarget, result }
  }, [state.items])
  const resultContext =
    latest.event?.type === 'ActionResult' ? seatLayoutResultContext(latest.event, state.items) : undefined
  const projectedResult = latest.event?.type === 'ActionResult' ? savedVenue(latest.event) : undefined
  const completed = useQuery({
    ...completedVenueQuery(resultContext?.sessionId ?? ''),
    enabled: !!resultContext?.sessionId && !projectedResult,
  })
  const seen = useRef<ChatBlock | undefined>(undefined)
  const lastConversation = useRef(state.conversationId)
  const empty = state.items.length === 0
  useEffect(() => {
    if (empty || (lastConversation.current && lastConversation.current !== state.conversationId)) {
      seen.current = undefined
      reset()
    }
    lastConversation.current = state.conversationId
  }, [empty, reset, state.conversationId])
  const resultId = latest.result?.eventId
  const resultBlock = latest.result?.block
  useEffect(() => {
    if (resultBlock && resultId) void client.invalidateQueries({ queryKey: getGetAdminEventQueryKey(resultId) })
  }, [client, resultBlock, resultId])
  useEffect(() => {
    if (!latest.event || latest.event === seen.current) return
    if (latest.eventTarget) {
      seen.current = latest.event
      open(latest.eventTarget)
    } else if (latest.event.type === 'VenueImportPreview' && latest.preview) {
      seen.current = latest.event
      const preview = latest.preview.preview
      const formId = consumeSubmittedForm()
      if (formId) setFormPreview({ ...latest.preview, formId })
      open({ mode: 'preview', preview, issue: previewIssues(preview)[0] })
    } else {
      const result = completed.data?.result
      const saved =
        projectedResult ??
        (result
          ? {
              venueId: result.venue_id,
              layoutId: result.layout_id,
              name: resultContext?.name,
              layoutType: completed.data?.draft_data?.layout_type,
            }
          : undefined)
      if (saved) {
        seen.current = latest.event
        open({
          mode: 'venue',
          ...saved,
          saved: { ...saved, layoutType: saved.layoutType ?? resultContext?.layoutType },
        })
      }
    }
  }, [latest, open, setFormPreview, consumeSubmittedForm, completed.data, projectedResult, resultContext])
  return null
}
