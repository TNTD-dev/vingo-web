import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import type { LayoutType } from '@/api/generated/model'
import { eventOperation } from '@/blocks/eventPayloads'
import { completedVenueQuery } from '@/blocks/venuePreviewQuery'
import { savedVenue } from '@/blocks/venuePayloads'
import { Button } from '@/design/ui/button'
import { StatusPill, type PillTone } from '@/design/StatusPill'

import { parseActionResult } from './listPayloads'
import type { BlockProps } from './types'

const VIEW: Record<string, { label: string; tone: PillTone }> = {
  SUCCEEDED: { label: 'THÀNH CÔNG', tone: 'success' },
  FAILED: { label: 'KHÔNG THÀNH CÔNG', tone: 'danger' },
  UNKNOWN: { label: 'CHƯA RÕ KẾT QUẢ', tone: 'warning' },
}

/** Block `ActionResult`: kết quả sau khi người dùng bấm Đồng ý trên một ConfirmAction. Chỉ hiển thị. */
export function ActionResult({ block, seatLayoutResultContext, eventResultId }: BlockProps) {
  const r = parseActionResult(block)
  const saved = savedVenue(block)
  const event = eventOperation(block)
  const published = r.status === 'SUCCEEDED' && event.operation === 'PUBLISH_EVENT'
  const eventId = event.eventId ?? eventResultId
  const eventPath = eventId ? `/events/${encodeURIComponent(eventId)}` : undefined
  if (!r.message && !saved && !published) return null
  const view = VIEW[r.status] ?? { label: r.status || '—', tone: 'neutral' as const }
  return (
    <section
      aria-label="Kết quả thao tác"
      className="w-full max-w-[420px] rounded-lg border border-line bg-surface p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="type-mono-small text-ink-tertiary">KẾT QUẢ THAO TÁC</span>
        <StatusPill label={view.label} tone={view.tone} />
      </div>
      <p className="mt-2 type-body-m text-ink">
        {r.message ?? (published ? 'Đã công bố sự kiện.' : 'Đã lưu sơ đồ nháp.')}
      </p>
      {published && eventPath && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link to={eventPath}>Mở trang sự kiện</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to={`/admin${eventPath}`}>Mở trong Quản trị</Link>
          </Button>
        </div>
      )}
      {saved ? (
        <VenueLink {...saved} layoutType={saved.layoutType ?? seatLayoutResultContext?.layoutType} />
      ) : seatLayoutResultContext?.sessionId ? (
        <CompletedVenueLink
          sessionId={seatLayoutResultContext.sessionId}
          layoutType={seatLayoutResultContext.layoutType}
        />
      ) : null}
    </section>
  )
}

function VenueLink({ venueId, layoutId, layoutType }: { venueId: string; layoutId?: string; layoutType?: LayoutType }) {
  const query = new URLSearchParams({ tab: 'layout' })
  if (layoutId) query.set('layout', layoutId)
  if (layoutType) query.set('type', layoutType)
  return (
    <Button asChild variant="outline" className="mt-3">
      <Link to={`/admin/venues/${encodeURIComponent(venueId)}?${query}`}>Mở trong Quản trị</Link>
    </Button>
  )
}

function CompletedVenueLink({ sessionId, layoutType }: { sessionId: string; layoutType?: LayoutType }) {
  const { data } = useQuery(completedVenueQuery(sessionId))
  return (
    data?.result && (
      <VenueLink
        venueId={data.result.venue_id}
        layoutId={data.result.layout_id}
        layoutType={data.draft_data?.layout_type ?? layoutType}
      />
    )
  )
}
