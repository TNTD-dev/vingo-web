import { StatusPill, type PillTone } from '@/design/StatusPill'
import { formatHm, formatWeekdayDayMonth } from '@/lib/time'

import { DateTile } from './DateTile'
import { parseShowtimeList, type ShowtimeRow } from './listPayloads'
import type { BlockProps } from './types'

function badge(row: ShowtimeRow): { label: string; tone: PillTone } {
  if (row.soldOut) return { label: 'HẾT CHỖ', tone: 'neutral' }
  if (row.status === 'ON_SALE') return { label: 'ĐANG MỞ BÁN', tone: 'success' }
  return { label: 'CHƯA MỞ BÁN', tone: 'info' }
}

/** Block `ShowtimeList` (Figma Block/ShowtimeList): các suất của một sự kiện agent vừa liệt kê. */
export function ShowtimeList({ block, onBlockEvent, readOnly }: BlockProps) {
  const { items } = parseShowtimeList(block)
  if (items.length === 0) return null
  return (
    <ul className="w-full max-w-[750px] space-y-1 rounded-lg bg-muted/60 p-1.5" aria-label="Các suất diễn">
      {items.map((row, i) => {
        const pill = badge(row)
        const canSelect = row.status === 'ON_SALE' && !row.soldOut && !!row.showtimeId
        const time = row.startsAt ? formatHm(row.startsAt) : ''
        const day = row.startsAt ? formatWeekdayDayMonth(row.startsAt).split(' ')[1] : ''
        return (
          <li
            key={row.showtimeId ?? i}
            className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-md bg-surface p-1.5 pr-3"
          >
            <DateTile iso={row.startsAt} />
            <div className="min-w-[160px] flex-1">
              <p className="text-[15px] leading-snug font-normal">
                {[time, row.venueName].filter(Boolean).join(' · ') || 'Suất diễn'}
              </p>
            </div>
            <StatusPill label={pill.label} tone={pill.tone} />
            {canSelect && (
              <button
                type="button"
                disabled={!onBlockEvent || readOnly}
                onClick={() =>
                  onBlockEvent?.(
                    'showtimelist.select',
                    { showtime_id: row.showtimeId },
                    `Chọn suất ${time} ${day}`.trim(),
                  )
                }
                className="rounded-pill bg-ink px-4 py-2.5 type-body-m-strong text-on-ink disabled:opacity-60"
              >
                Chọn suất
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
