import { StatusPill, type PillTone } from '@/design/StatusPill'
import { cn } from '@/lib/cn'
import { formatVnd } from '@/lib/money'

import { parseZoneAvailability, type ZoneRow } from './listPayloads'
import type { BlockProps } from './types'

const LOW_STOCK = 20

function stock(z: ZoneRow): { label: string; tone: PillTone; bar: string } {
  if (z.seatsLeft === 0) return { label: 'HẾT CHỖ', tone: 'neutral', bar: 'bg-ink-tertiary' }
  if (z.seatsLeft <= LOW_STOCK) return { label: 'SẮP HẾT', tone: 'warning', bar: 'bg-warning' }
  return { label: 'CÒN CHỖ', tone: 'success', bar: 'bg-agent' }
}

/** Block `ZoneAvailability` (Figma Block/ZoneAvailability): giá và chỗ trống theo khu của một suất. */
export function ZoneAvailability({ block, onBlockEvent, readOnly }: BlockProps) {
  const { showtimeId, zones } = parseZoneAvailability(block)
  if (zones.length === 0) return null
  // Payload không có sức chứa: thanh chỉ so sánh tương đối giữa các khu.
  const max = Math.max(1, ...zones.map((z) => z.seatsLeft))
  return (
    <ul className="w-full max-w-[750px] space-y-1 rounded-lg bg-muted/60 p-1.5" aria-label="Chỗ trống theo khu">
      {zones.map((z, i) => {
        const s = stock(z)
        const unit = z.seating === 'SEATED' ? 'ghế' : 'chỗ'
        return (
          <li key={z.zoneId ?? i} className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-md bg-surface p-3">
            <div className="min-w-[100px] flex-1">
              <p className="type-body-m-strong">{z.name}</p>
              {z.seating && (
                <p className="type-caption text-ink-tertiary">{z.seating === 'SEATED' ? 'Ngồi' : 'Đứng'}</p>
              )}
            </div>
            {/* Màn hẹp: thanh chỗ trống xuống dòng riêng, giá + nút luôn đi cùng nhau ở mép phải. */}
            <div className="order-last w-full space-y-1.5 sm:order-none sm:w-[140px]">
              <div className="h-1.5 w-full overflow-hidden rounded-pill bg-canvas">
                <div
                  className={cn('h-full rounded-pill', s.bar)}
                  style={{ width: `${Math.round((z.seatsLeft / max) * 100)}%` }}
                />
              </div>
              <p className="type-mono-small text-ink-secondary">
                {z.seatsLeft === 0 ? 'Hết chỗ' : `${z.seatsLeft} ${unit}`}
              </p>
            </div>
            {/* Giá ở trên; badge trạng thái và nút chọn khu cùng một hàng ngang bên dưới. */}
            <div className="ml-auto flex shrink-0 flex-col items-end gap-1.5">
              {z.price !== undefined && <span className="type-body-m-strong">{formatVnd(z.price)}</span>}
              <div className="flex items-center gap-2">
                <StatusPill label={s.label} tone={s.tone} />
                {z.seatsLeft > 0 && z.zoneId ? (
                  <button
                    type="button"
                    disabled={!onBlockEvent || readOnly}
                    onClick={() =>
                      onBlockEvent?.(
                        'zonelist.select',
                        { showtime_id: showtimeId, zone_id: z.zoneId },
                        `Chọn khu ${z.name}`,
                      )
                    }
                    className="w-[100px] rounded-pill border border-line py-1.5 type-body-m-strong disabled:opacity-60"
                  >
                    Chọn khu
                  </button>
                ) : (
                  <span aria-hidden className="hidden w-[100px] sm:block" />
                )}
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
