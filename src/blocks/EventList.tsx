import { Calendar, ChevronDown, MapPin } from 'lucide-react'
import { useState } from 'react'

import { parseEventList, type EventRow } from '@/blocks/payloads'
import type { BlockProps } from '@/blocks/types'
import { cn } from '@/lib/cn'
import { formatVnd } from '@/lib/money'
import { formatChatEventDateTime, formatDayMonth } from '@/lib/time'

/**
 * Block `EventList` (Figma "Block Buyer v3 · Thẻ sự kiện"): thẻ rich card, tối đa 3 thẻ rồi "Xem thêm".
 * Mỗi thẻ chỉ một nút "Xem chi tiết" gửi `eventlist.select` cho agent.
 */
export function EventList({ block, onBlockEvent, readOnly }: BlockProps) {
  const { events } = parseEventList(block)
  const [expanded, setExpanded] = useState(false)
  if (events.length === 0) return null
  return (
    <div className="w-full max-w-[750px] space-y-2">
      <ul className="space-y-2" aria-label="Sự kiện tìm được">
        {(expanded ? events : events.slice(0, 3)).map((row, index) => (
          <EventCard key={row.eventId ?? index} row={row} onSelect={readOnly ? undefined : onBlockEvent} />
        ))}
      </ul>
      {!expanded && events.length > 3 && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-line p-3 type-body-m-strong"
        >
          Xem thêm {events.length - 3} sự kiện <ChevronDown className="size-4" aria-hidden />
        </button>
      )}
    </div>
  )
}

function EventCard({ row, onSelect }: { row: EventRow; onSelect?: BlockProps['onBlockEvent'] }) {
  const [now] = useState(Date.now)
  const onSale = row.onSale !== false
  const upcoming = !onSale && row.saleOpensAt && Date.parse(row.saleOpensAt) > now ? row.saleOpensAt : undefined
  const closed = !onSale && !upcoming
  const status = onSale
    ? 'ĐANG MỞ BÁN'
    : upcoming
      ? `MỞ BÁN ${formatDayMonth(upcoming)}`
      : row.saleOpensAt
        ? 'HẾT VÉ'
        : 'KHÔNG MỞ BÁN'

  return (
    <li
      className={cn(
        'grid grid-cols-[84px_minmax(0,1fr)] gap-3 rounded-lg border p-3 sm:grid-cols-[104px_minmax(0,1fr)]',
        row.recommended ? 'border-2 border-ink bg-agent-soft' : 'border-line bg-surface',
      )}
    >
      <div className="relative row-span-2 h-28 overflow-hidden rounded-md sm:h-[140px]">
        {row.imageUrl ? (
          <img src={row.imageUrl} alt="" className={cn('size-full object-cover', closed && 'opacity-45')} />
        ) : (
          <span className={cn('flex size-full items-center justify-center bg-canvas', closed && 'opacity-45')}>
            <Calendar className="size-5 text-ink-tertiary" aria-hidden />
          </span>
        )}
        {(row.recommended || row.category) && (
          <span
            className={cn(
              'absolute top-1 left-1 max-w-[calc(100%-0.5rem)] truncate rounded-pill px-1.5 py-0.5 type-mono-small uppercase',
              row.recommended ? 'bg-agent' : 'bg-surface/90',
            )}
          >
            {row.recommended ? '✦ GỢI Ý' : row.category === 'FOOTBALL' ? 'BÓNG ĐÁ' : row.category}
          </span>
        )}
      </div>
      <div className={cn('min-w-0 space-y-1', closed && 'text-ink-secondary')}>
        {row.startsAt && (
          <p className="flex items-center gap-1 type-mono-label text-ink-secondary">
            <Calendar className="size-3 shrink-0 text-ink-tertiary" aria-hidden />
            {formatChatEventDateTime(row.startsAt)}
          </p>
        )}
        <h3 className="line-clamp-2 type-h4 wrap-anywhere">{row.title}</h3>
        {row.venue && (
          <p className="flex items-center gap-1 type-caption text-ink-secondary">
            <MapPin className="size-3 shrink-0" aria-hidden /> {row.venue}
          </p>
        )}
        {!row.startsAt && !row.venue && row.subtitle && (
          <p className="type-caption text-ink-secondary">{row.subtitle}</p>
        )}
      </div>
      <div className="contents sm:flex sm:flex-wrap sm:items-end sm:justify-between sm:gap-2">
        <div className="self-end">
          {row.priceFrom !== undefined ? (
            <p className={cn('type-body-m-strong', closed && 'text-ink-secondary')}>
              <span className="type-caption text-ink-secondary">Từ</span> {formatVnd(row.priceFrom)}
            </p>
          ) : (
            row.priceLine && <p className="type-caption text-ink-secondary">{row.priceLine}</p>
          )}
          <p className="flex items-center gap-1.5 type-mono-small text-ink-secondary">
            <span
              className={cn(
                'size-1.5 shrink-0 rounded-full',
                onSale ? 'bg-success' : upcoming ? 'bg-info' : 'bg-ink-tertiary',
              )}
              aria-hidden
            />
            {status}
          </p>
        </div>
        <button
          type="button"
          disabled={!onSelect || !row.eventId}
          onClick={() =>
            onSelect?.(
              'eventlist.select',
              { event_id: row.eventId, showtime_id: row.showtimeId },
              `Xem chi tiết ${row.title}`,
            )
          }
          className={cn(
            'col-span-2 rounded-pill px-4 py-2 type-body-m-strong disabled:opacity-60',
            onSale ? 'bg-ink text-on-ink' : 'border border-line',
          )}
        >
          Xem chi tiết
        </button>
      </div>
    </li>
  )
}
