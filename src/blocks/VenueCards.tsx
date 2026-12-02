import { useQueryClient } from '@tanstack/react-query'
import { ChevronRight, MapPin } from 'lucide-react'

import type { AdminTablePayload } from '@/blocks/listPayloads'
import { num, str } from '@/blocks/payloads'
import { useVenuePanel } from '@/blocks/venuePanelContext'
import { StatusPill } from '@/design/StatusPill'
import { prefetchVenue } from '@/features/copilot/venueMapSource'
import { cn } from '@/lib/cn'

export function VenueCards({ columns, rows }: Pick<AdminTablePayload, 'columns' | 'rows'>) {
  const panel = useVenuePanel()
  const client = useQueryClient()
  const venues = rows.flatMap((row) => {
    const field = (key: string) => row[columns.indexOf(key)]
    const venueId = str(field('venue_id'))
    if (!venueId) return []
    return [
      {
        venueId,
        name: str(field('name')),
        city: str(field('city_name'))?.trim() || str(field('city')),
        count: num(field('layout_count')),
        published: num(field('published_layout_count')),
        draft: num(field('draft_layout_count')),
      },
    ]
  })
  if (!venues.length) return null
  return (
    <ul aria-label="Danh sách sân" className="grid w-full max-w-[640px] gap-2">
      {venues.map(({ venueId, name, city, count, published, draft }) => {
        const active = panel?.target?.mode === 'venue' && panel.target.venueId === venueId
        const stats = [
          count !== undefined && `${count} sơ đồ`,
          published !== undefined && `${published} đang bán`,
          draft !== undefined && `${draft} nháp`,
        ]
        return (
          <li key={venueId}>
            <button
              type="button"
              disabled={!panel}
              aria-pressed={active}
              onClick={() => panel?.open({ mode: 'venue', venueId, name })}
              // Tải trước cây sơ đồ khi admin sắp bấm vào thẻ.
              onPointerEnter={() => panel && prefetchVenue(client, venueId)}
              onFocus={() => panel && prefetchVenue(client, venueId)}
              className={cn(
                'flex w-full items-center gap-3 rounded-lg border bg-surface p-4 text-left hover:bg-canvas',
                active ? 'border-agent' : 'border-line',
              )}
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-md bg-canvas">
                <MapPin size={18} aria-hidden />
              </span>
              <span className="min-w-0 flex-1 space-y-1">
                <span className="block type-body-m-strong wrap-anywhere">{name ?? 'Sân'}</span>
                {city && <span className="block type-caption text-ink-secondary">{city}</span>}
                <span className="block type-caption text-ink-secondary">{stats.filter(Boolean).join(' · ')}</span>
                {active && <StatusPill label="ĐANG XEM" tone="success" />}
              </span>
              <ChevronRight size={16} className="shrink-0" aria-hidden />
            </button>
          </li>
        )
      })}
    </ul>
  )
}
