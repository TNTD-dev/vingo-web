import type { EventPanelTarget } from '@/blocks/eventPanelState'
import {
  eventOperation,
  readChecks,
  readEventForm,
  readPricingForm,
  readPricingProposal,
  readShowtimeForm,
} from '@/blocks/eventPayloads'
import { root, str } from '@/blocks/payloads'
import type { ChatBlock } from '@/features/chat/chatApi'
import type { ChatItem } from '@/features/chat/chatReducer'
import { eventResultId, keepsEventResult } from '@/features/chat/eventResult'

const eventSteps: Record<string, EventPanelTarget['step']> = {
  CREATE_EVENT: 1,
  UPDATE_EVENT: 1,
  CREATE_SHOWTIME: 2,
  UPDATE_SHOWTIME: 2,
  CANCEL_SHOWTIME: 2,
  UPDATE_EVENT_PRICING: 3,
  UPDATE_PRICE_TIERS: 3,
  UPDATE_ZONE_PRICES: 3,
  UPDATE_ZONE_SALES: 3,
  ADD_TIER_PRICE: 3,
  UPDATE_EVENT_VISIBILITY: 4,
  CANCEL_EVENT: 4,
  PUBLISH_EVENT: 4,
}

export function targetForEvent(block: ChatBlock, items: ChatItem[]): EventPanelTarget | undefined {
  switch (block.type) {
    case 'EventForm': {
      const { prefill, layout } = readEventForm(block)
      return { mode: 'event', step: 1, block, title: prefill.title, layout }
    }
    case 'ShowtimeDraftForm': {
      const form = readShowtimeForm(block)
      if (form) return { mode: 'event', step: 2, block, eventId: form.eventId, title: form.title, layout: form.layout }
      return
    }
    case 'EventPricingForm': {
      const form = readPricingForm(block)
      if (form) return { mode: 'event', step: 3, block, eventId: form.eventId, layout: form.layout }
      return
    }
    case 'PublishCheck': {
      const { event_id, title, checks } = root(block)
      if (str(event_id) && str(title) && readChecks(checks).length)
        return { mode: 'event', step: 4, block, eventId: str(event_id), title: str(title) }
      return
    }
    case 'ConfirmAction':
    case 'ActionResult': {
      const { operation, title, eventId } = eventOperation(block)
      if (
        !operation ||
        !Object.hasOwn(eventSteps, operation) ||
        (block.type === 'ActionResult' && !keepsEventResult(block))
      )
        return
      return {
        mode: 'event',
        step: eventSteps[operation],
        block,
        title,
        eventId:
          block.type === 'ActionResult'
            ? eventResultId(block, items)
            : (readPricingProposal(block)?.eventId ?? eventId),
      }
    }
  }
}
