import { useQuery } from '@tanstack/react-query'

import { seatLayoutDisplay } from '@/blocks/venuePayloads'
import { venuePreviewQuery, venueThumbnail } from '@/blocks/venuePreviewQuery'
import type { ChatBlock } from '@/features/chat/chatApi'

function Thumbnail({ sessionId, revision }: { sessionId: string; revision: number }) {
  const { data, isPending, isError } = useQuery(venuePreviewQuery(sessionId, revision))
  const source = data?.overview_svg || data?.detail_svg
  const thumbnail = useQuery({
    queryKey: ['copilot-venue-thumbnail', sessionId, revision, source],
    queryFn: () => venueThumbnail(source ?? ''),
    enabled: !!source,
    staleTime: Infinity,
  })
  if (isPending || (source && thumbnail.isPending)) return <output>Đang tải sơ đồ…</output>
  if (isError || !thumbnail.data) return <p className="type-caption text-ink-secondary">Chưa có ảnh sơ đồ.</p>
  return <img src={thumbnail.data} alt="Sơ đồ thu nhỏ" className="h-32 w-full object-contain" />
}

export function SeatLayoutConfirmation({ block }: { block: ChatBlock }) {
  const { sessionId, revision, venueName, sellableZones, sellableSeats, totalZones } = seatLayoutDisplay(block)
  const unavailable = totalZones !== undefined && sellableZones !== undefined ? totalZones - sellableZones : 0
  return (
    <div className="mt-3 space-y-2">
      {sessionId && revision !== undefined && (
        <div className="rounded-md bg-canvas p-3">
          <Thumbnail sessionId={sessionId} revision={revision} />
        </div>
      )}
      {venueName && <p className="type-body-m-strong">{venueName}</p>}
      <div className="flex flex-wrap gap-x-3 gap-y-1 type-caption text-ink-secondary">
        {sellableZones !== undefined && (
          <span>
            {sellableZones}
            {totalZones === undefined ? '' : `/${totalZones}`} khu bán được
          </span>
        )}
        {sellableSeats !== undefined && <span>{sellableSeats.toLocaleString('vi-VN')} chỗ bán được</span>}
      </div>
      {unavailable > 0 && (
        <p className="rounded-md bg-warning/10 p-2 type-caption text-ink">{unavailable} khu chưa thể bán vé.</p>
      )}
    </div>
  )
}
