import type { EventLayout, readPricingForm, readShowtimeForm, ShowtimeDraft } from '@/blocks/eventPayloads'
import type { ChatBlock } from '@/features/chat/chatApi'

type PricingForm = NonNullable<ReturnType<typeof readPricingForm>>
export type Pricing = Omit<PricingForm, 'layout' | 'eventStatus'> & {
  layout: Pick<EventLayout, 'id'>
  eventStatus?: PricingForm['eventStatus']
}
export type Showtime = NonNullable<ReturnType<typeof readShowtimeForm>>
export type EventPreview =
  | { step: 1; title: string; poster: string; layout?: EventLayout; category?: string }
  | { step: 2; form: Showtime; draft: Partial<ShowtimeDraft> }
  | {
      step: 3
      pricing: Pricing
      unsentEdits?: { assignments: readonly (number | null)[] }
      selectZone?: (code: string) => void
      selectedZone?: string
      activeTier?: number
      setActiveTier: (tier: number | undefined) => void
      toggleZone: (code: string) => void
      assign: (code: string, tierIndex: number | null) => void
      locked: boolean
      proposal?: { changed: number; discard: () => void; update: () => void; valid: boolean }
    }

export type EventPanelTarget = {
  mode: 'event'
  step: 1 | 2 | 3 | 4
  block: ChatBlock
  previewId?: string
  eventId?: string
  title?: string
  layout?: EventLayout
}
