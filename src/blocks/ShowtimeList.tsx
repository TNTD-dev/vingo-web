import { Calendar, ChevronRight, Clock } from 'lucide-react'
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

const GRID_COLS: Record<number, string> = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-4' }

const dayOf = (row: ShowtimeRow) => (row.startsAt ? formatDayMonth(row.startsAt) : '—')
const timeOf = (row: ShowtimeRow) => (row.startsAt ? formatHm(row.startsAt) : '')
const isOnSale = (row: ShowtimeRow) => row.status === 'ON_SALE' && !row.soldOut

function tileTone(row: ShowtimeRow, selected: boolean) {
  if (selected) return 'bg-ink text-on-ink'
  return isOnSale(row) ? 'bg-surface enabled:hover:border-ink' : 'bg-canvas text-ink-secondary'
}

/** Sự kiện chỉ có một suất: một hàng ngang đủ bề rộng thay vì một ô lẻ trong lưới 4 cột. */
function SingleShowtime({
  row,
  selected,
  disabled,
  onPick,
}: {
  row: ShowtimeRow
  selected: boolean
  disabled: boolean
  onPick: (row: ShowtimeRow) => void
}) {
  const status = saleStatus(row, selected)
  const box = row.startsAt ? showtimeDayBox(row.startsAt) : undefined
  const year = row.startsAt ? vnDate(new Date(row.startsAt)).year : undefined
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      className={cn(
        'flex w-full items-center gap-4 rounded-md border border-line p-3 text-left',
        tileTone(row, selected),
      )}
      onClick={() => onPick(row)}
    >
      <span
        className={cn(
          'flex w-14 shrink-0 flex-col items-center rounded-sm py-1.5',
          selected ? 'bg-on-ink/10' : 'bg-canvas',
        )}
      >
        <span className="type-mono-label">{box?.weekday ?? '—'}</span>
        <span className={cn('type-h4', row.soldOut && 'line-through')}>{box?.day ?? '—'}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block type-body-m-strong">
          {[timeOf(row), dayOf(row) + (year ? `/${year}` : '')].filter(Boolean).join(' · ')}
        </span>
        <span className="mt-1 flex items-center gap-1.5 type-mono-small">
          <span className={cn('size-1.5 shrink-0 rounded-full', status.dot)} aria-hidden />
          {status.label}
        </span>
      </span>
      {!disabled && !selected && (
        <span className="flex shrink-0 items-center gap-1 type-body-m-strong">
          Chọn suất
          <ChevronRight className="size-4" aria-hidden />
        </span>
      )}
    </button>
  )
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
  const single = sorted.length === 1
  const locked = (row: ShowtimeRow) => !isOnSale(row) || !row.showtimeId || !onBlockEvent || !!readOnly || !!selectedId
  const pick = (row: ShowtimeRow) => {
    setSelectedId(row.showtimeId)
    const time = timeOf(row)
    onBlockEvent?.(
      'showtimelist.select',
      { showtime_id: row.showtimeId },
      `Chọn suất ${row.startsAt ? `${time} ${dayOf(row)}` : ''}`.trim(),
    )
  }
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
      {single ? (
        <SingleShowtime
          row={sorted[0]!}
          selected={selectedId === sorted[0]!.showtimeId}
          disabled={locked(sorted[0]!)}
          onPick={pick}
        />
      ) : (
        <div className="space-y-4">
          {[...byMonth].map(([month, rows]) => (
            <div key={month}>
              {month && <h3 className="mb-2 type-mono-label text-ink-tertiary">{month}</h3>}
              <div className={cn('grid grid-cols-2 gap-2', GRID_COLS[Math.min(sorted.length, 4)])}>
                {rows.map((row, index) => {
                  const selected = !!selectedId && selectedId === row.showtimeId
                  const status = saleStatus(row, selected)
                  return (
                    <button
                      key={index}
                      type="button"
                      aria-pressed={selected}
                      disabled={locked(row)}
                      className={cn('min-w-0 rounded-md border border-line p-3 text-left', tileTone(row, selected))}
                      onClick={() => pick(row)}
                    >
                      <span className="flex items-center justify-between type-mono-label">
                        {row.startsAt ? showtimeDayBox(row.startsAt).weekday : '—'}
                        <span className={cn('size-1.5 rounded-full', status.dot)} aria-hidden />
                      </span>
                      <span className={cn('mt-1 block type-h4', row.soldOut && 'line-through')}>{dayOf(row)}</span>
                      <span className={cn('block type-body-m-strong', !selected && 'text-ink-secondary')}>
                        {timeOf(row) || '—'}
                      </span>
                      <span className="mt-1 block type-mono-small">{status.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="mt-4 flex items-center gap-1.5 type-caption text-ink-tertiary">
        <Clock className="size-3.5 shrink-0" aria-hidden />
        Giờ Việt Nam · {single ? 'Bấm suất để xem giá từng khu' : 'Bấm một suất để xem giá từng khu'}
      </p>
    </section>
  )
}
