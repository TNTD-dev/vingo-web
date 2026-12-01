import { formatWeekdayDayMonth } from '@/lib/time'

/** Ô ngày nhỏ ở đầu hàng danh sách (Figma date-tile): "T7" trên, "21/11" dưới. */
export function DateTile({ iso }: { iso?: string }) {
  const [weekday, dayMonth] = iso ? formatWeekdayDayMonth(iso).split(' ') : ['', '']
  return (
    <span className="flex h-[52px] w-14 shrink-0 flex-col items-center justify-center rounded-sm bg-canvas">
      <span className="type-mono-small text-ink-tertiary">{weekday || '—'}</span>
      <span className="type-body-m-strong">{dayMonth}</span>
    </span>
  )
}
