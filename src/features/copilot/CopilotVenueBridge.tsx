import { useQuery } from '@tanstack/react-query'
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
  const latest = useMemo(() => {
    let preview: FormPreview | undefined
    let event: ChatBlock | undefined
    for (const item of state.items) {
      if (item.kind !== 'assistant' || !item.live) continue
      for (const block of item.blocks) {
        if (block.type === 'VenueImportPreview') {
          preview = { block, preview: readPreview(block) }
          event = block
        } else if (
          block.type === 'ActionResult' &&
          (savedVenue(block) || seatLayoutResultContext(block, state.items)?.sessionId)
        ) {
          event = block
        }
      }
    }
    return { event, preview }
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
  useEffect(() => {
    if (!latest.event || latest.event === seen.current) return
    if (latest.event.type === 'VenueImportPreview' && latest.preview) {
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
