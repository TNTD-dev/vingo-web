import { ArrowUpRight, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { cn } from '@/lib/cn'

import type { SeatCell, SeatMapPayload } from '@/blocks/payloads'
import { seatSelectionMessage } from '@/blocks/seatMapSelection'
import type { BlockProps } from '@/blocks/types'
import { DEFAULT_MAX_TICKETS } from '@/features/booking/seatSelection'

type Props = {
  payload: SeatMapPayload
  onBlockEvent?: BlockProps['onBlockEvent']
  readOnly?: boolean
  legacy?: boolean
  maxTickets?: number
  selection?: string[]
  onSelection?: (ids: string[]) => void
}

export function SeatMapGrid({
  payload: p,
  onBlockEvent,
  readOnly,
  legacy,
  selection,
  onSelection,
  maxTickets = DEFAULT_MAX_TICKETS,
}: Props) {
  const [local, setLocal] = useState(p.selected)
  const selected = selection ?? local
  const [notice, setNotice] = useState('')
  const changed = selected.length !== p.selected.length || selected.some((s) => !p.selected.includes(s))
  const labelOf = new Map(p.rows.flat().map((s) => [s.id, s.label]))
  const header = [p.zoneLabel, p.rowLabel, p.priceLabel].filter(Boolean).join(' · ')

  const toggle = (seat: SeatCell) => {
    if (seat.state !== 'available' || readOnly) return
    const next = selected.includes(seat.id) ? selected.filter((s) => s !== seat.id) : [...selected, seat.id]
    if (!legacy && next.length > maxTickets) {
      setNotice(`Chọn tối đa ${maxTickets} vé.`)
      return
    }
    setNotice('')
    if (onSelection) onSelection(next)
    else setLocal(next)
  }

  return (
    <section aria-label={legacy ? 'Sơ đồ ghế' : 'Lưới ghế'} className="w-full max-w-[750px] rounded-lg bg-muted/60 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="type-mono-label text-ink-secondary">{header}</h3>
        {!readOnly && <span className="type-caption text-ink-tertiary">Chạm ghế để đổi</span>}
      </div>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row">
        {(p.venueName || p.remainingLabel || p.fullMapUrl) && (
          <div className="flex shrink-0 flex-col justify-between gap-3 rounded-md bg-surface p-4 sm:w-[196px]">
            <div>
              {p.venueName && <p className="text-[15px] font-medium">{p.venueName}</p>}
              {p.remainingLabel && <p className="type-caption text-ink-secondary">{p.remainingLabel}</p>}
            </div>
            {p.fullMapUrl?.startsWith('/') && (
              <Link
                to={p.fullMapUrl}
                className="inline-flex items-center justify-center gap-1.5 rounded-pill bg-ink px-4 py-2 type-body-m-strong text-on-ink"
              >
                Mở sơ đồ đầy đủ <ArrowUpRight className="size-3.5" aria-hidden />
              </Link>
            )}
          </div>
        )}
        <div className="min-w-0 flex-1 overflow-x-auto rounded-md bg-surface p-3">
          <div className="flex w-max min-w-full flex-col items-center gap-1.5">
            {p.rows.map((row, r) => (
              <div key={r} className="flex gap-1.5">
                {row.map((seat) => {
                  const on = selected.includes(seat.id)
                  return (
                    <button
                      key={seat.id}
                      type="button"
                      onClick={() => toggle(seat)}
                      disabled={seat.state !== 'available' || readOnly}
                      aria-label={`Ghế ${seat.label}${seat.state === 'sold' ? ', đã bán' : seat.state === 'held' ? ', đang giữ' : ''}`}
                      aria-pressed={on}
                      className={cn(
                        'size-[22px] shrink-0 rounded-full border text-[0px] transition-colors sm:size-[18px]',
                        seat.state === 'sold' && 'border-transparent bg-seat-sold',
                        seat.state === 'held' && 'border-transparent bg-seat-held',
                        seat.state === 'available' && !on && 'border-line bg-seat-available hover:border-ink',
                        on && 'border-ink bg-agent shadow-agent-glow',
                      )}
                    >
                      {seat.label}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
          {selected.length > 0 && (
            <p className="mt-3 flex items-center justify-center gap-1.5 type-caption text-ink">
              <Sparkles className="size-3.5" aria-hidden />
              {changed ? 'Bạn chọn' : 'Vingo đề xuất'} · {selected.map((s) => labelOf.get(s) ?? s).join(', ')}
            </p>
          )}
        </div>
      </div>
      {notice && <p role="alert">{notice}</p>}
      {(legacy ? changed : selected.length > 0) && !readOnly && (
        <button
          type="button"
          disabled={!legacy && (!onBlockEvent || selected.length > maxTickets)}
          onClick={() =>
            onBlockEvent?.(
              'seatmap.select',
              {
                seats: selected,
                ...(p.showtimeId && { showtime_id: p.showtimeId }),
                ...(p.zoneId && { zone_id: p.zoneId }),
              },
              seatSelectionMessage(
                selected.map((s) => labelOf.get(s) ?? s),
                legacy ? undefined : p.zoneLabel,
              ),
            )
          }
          className="mt-3 rounded-pill bg-ink px-4 py-2 type-body-m-strong text-on-ink disabled:opacity-50"
        >
          Dùng ghế này
        </button>
      )}
    </section>
  )
}
