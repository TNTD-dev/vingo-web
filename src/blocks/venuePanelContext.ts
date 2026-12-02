import type { EventPanelTarget, EventPreview } from '@/blocks/eventPanelState'
import { createContext, useContext } from 'react'
import type { LocationSuggestion } from '@/api/generated/model'
import type { ChatBlock } from '@/features/chat/chatApi'
import type { savedVenue, VenueIssue, VenuePreview } from '@/blocks/venuePayloads'

export type VenuePanelTarget =
  | EventPanelTarget
  | { mode: 'venue'; venueId: string; name?: string; saved?: NonNullable<ReturnType<typeof savedVenue>> }
  | { mode: 'location'; value?: LocationSuggestion; onChange: (location: LocationSuggestion) => void }
  | { mode: 'preview'; preview: VenuePreview; issue?: VenueIssue }

export const VenuePanelContext = createContext<{
  target?: VenuePanelTarget
  open: (target: VenuePanelTarget) => void
  close: () => void
  formPreview?: { formId?: string; block: ChatBlock; preview: VenuePreview }
  eventPreviews?: ReadonlyMap<string, EventPreview>
  setEventPreview?: (id: string | undefined, preview: EventPreview) => void
  submitForm: (id: string | undefined) => void
} | null>(null)

export const useVenuePanel = () => useContext(VenuePanelContext)
