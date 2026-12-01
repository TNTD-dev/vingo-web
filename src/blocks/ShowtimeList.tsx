import { Calendar, Clock } from 'lucide-react'
import { useState } from 'react'

import { parseShowtimeList, type ShowtimeRow } from '@/blocks/listPayloads'
import type { BlockProps } from '@/blocks/types'
import { cn } from '@/lib/cn'
import { formatDayMonth, formatHm, showtimeDayBox, vnDate } from '@/lib/time'

function saleStatus(row: ShowtimeRow, selected: boolean) {
  if (selected) return { label: 'ĐÃ CHỌN', dot: 'bg-agent' }
  if (row.soldOut) return { label: 'HẾT CHỖ', dot: 'bg-ink-tertiary' }
  if (row.status === 'ON_SALE') return { label: 'ĐANG MỞ BÁN', dot: 'bg-success' }
  return {
    label: row.saleOpensAt ? `MỞ BÁN ${formatDayMonth(row.saleOpensAt)}` : 'CHƯA MỞ BÁN',
    dot: 'bg-info',
  }
}

/**
 * Block `ShowtimeList` (Figma "Block Buyer v3 · Chọn suất"): mỗi suất là một ô ngày giờ, bấm ô là chọn.
 * Nhóm theo tháng; ô chưa mở bán / hết chỗ không bấm được; sau khi chọn các ô khác khoá.
 */
export function ShowtimeList({ block, onBlockEvent, readOnly }: BlockProps) {
  const { items, eventTitle, imageUrl, venueName } = parseShowtimeList(block)
  const [selectedId, setSelectedId] = useState<string>()
  if (items.length === 0) return null

  const byMonth = new Map<string, ShowtimeRow[]>()
  const startTime = (row: ShowtimeRow) => (row.startsAt ? Date.parse(row.startsAt) : Number.MAX_SAFE_INTEGER)
  const sorted = [...items].sort((a, b) => startTime(a) - startTime(b))
  for (const row of sorted) {
    const date = row.startsAt && vnDate(new Date(row.startsAt))
    const month = date ? `THÁNG ${date.month} / ${date.year}` : ''
    const group = byMonth.get(month) ?? []
    group.push(row)
    byMonth.set(month, group)
  }

  return (
    <section className="w-full max-w-[750px] rounded-lg border border-line bg-surface p-4" aria-label="Các suất diễn">
      {eventTitle && (
        <header className="mb-4 flex items-center gap-3 border-b border-line pb-3">
          {imageUrl ? (
            <img src={imageUrl} alt="" className="size-11 shrink-0 rounded-sm object-cover" />
          ) : (
            <span className="grid size-11 shrink-0 place-items-center rounded-sm bg-canvas">
              <Calendar className="size-4 text-ink-tertiary" aria-hidden />
            </span>
          )}
          <div className="min-w-0 wrap-anywhere">
            <p className="type-body-m-strong">{eventTitle}</p>
            <p className="type-caption text-ink-secondary">
              {[venueName, `${items.length} suất`].filter(Boolean).join(' · ')}
            </p>
          </div>
        </header>
      )}
      <div className="space-y-4">
        {[...byMonth].map(([month, rows]) => (
          <div key={month}>
            {month && <h3 className="mb-2 type-mono-label text-ink-tertiary">{month}</h3>}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {rows.map((row, index) => {
                const selected = !!selectedId && selectedId === row.showtimeId
                const onSale = row.status === 'ON_SALE' && !row.soldOut
                const status = saleStatus(row, selected)
                const day = row.startsAt ? formatDayMonth(row.startsAt) : '—'
                const time = row.startsAt ? formatHm(row.startsAt) : ''
                return (
                  <button
                    key={index}
                    type="button"
                    aria-pressed={selected}
                    disabled={!onSale || !row.showtimeId || !onBlockEvent || readOnly || !!selectedId}
                    className={cn(
                      'min-w-0 rounded-md border border-line p-3 text-left',
                      selected
                        ? 'bg-ink text-on-ink'
                        : onSale
                          ? 'bg-surface enabled:hover:border-ink'
                          : 'bg-canvas text-ink-secondary',
                    )}
                    onClick={() => {
                      setSelectedId(row.showtimeId)
                      onBlockEvent?.(
                        'showtimelist.select',
                        { showtime_id: row.showtimeId },
                        `Chọn suất ${row.startsAt ? `${time} ${day}` : ''}`.trim(),
                      )
                    }}
                  >
                    <span className="flex items-center justify-between type-mono-label">
                      {row.startsAt ? showtimeDayBox(row.startsAt).weekday : '—'}
                      <span className={cn('size-1.5 rounded-full', status.dot)} aria-hidden />
                    </span>
                    <span className={cn('mt-1 block type-h4', row.soldOut && 'line-through')}>{day}</span>
                    <span className={cn('block type-body-m-strong', !selected && 'text-ink-secondary')}>
                      {time || '—'}
                    </span>
                    <span className="mt-1 block type-mono-small">{status.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 flex items-center gap-1.5 type-caption text-ink-tertiary">
        <Clock className="size-3.5 shrink-0" aria-hidden />
        Giờ Việt Nam · Bấm một suất để xem giá từng khu
      </p>
    </section>
  )
}
