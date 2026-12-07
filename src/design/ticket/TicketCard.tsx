import type { Ticket } from '@/api/generated/model'
import { StatusBadge, type BadgeTone } from '@/design/StatusBadge'
import { cn } from '@/lib/cn'
import { formatHm, formatWeekdayDayMonth } from '@/lib/time'

import { QrImage } from './QrImage'
import { seatLabel } from './seat'

const STATUS: Record<NonNullable<Ticket['status']>, { label: string; tone: BadgeTone }> = {
  ISSUED: { label: 'Hợp lệ', tone: 'dark' },
  USED: { label: 'Đã sử dụng', tone: 'neutral' },
  VOID: { label: 'Vô hiệu', tone: 'danger' },
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="type-mono-small text-ink-tertiary uppercase">{label}</span>
      <span className="type-body-m-strong text-foreground">{value}</span>
    </div>
  )
}

/** Thẻ vé điện tử Hologram (Cosmic VIP Pass): thân tối ánh kim + khoang QR trắng chuẩn quét cổng. */
export function TicketCard({
  ticket,
  gateNote = 'Đưa mã này cho nhân viên soát vé tại cổng.',
  sentTo,
  className,
  onClick,
}: {
  ticket: Ticket
  gateNote?: string
  sentTo?: string
  className?: string
  onClick?: () => void
}) {
  const status = STATUS[ticket.status ?? 'ISSUED']
  const start = ticket.showtime?.starts_at
  const body = (
    <>
      <div className="flex flex-col gap-3.5 p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="type-mono-small text-agent uppercase">VÉ ĐIỆN TỬ · #{ticket.code}</span>
          <StatusBadge
            tone={status.tone}
            className={ticket.status === 'ISSUED' ? '!bg-agent !text-[#04060c]' : undefined}
          >
            {status.label}
          </StatusBadge>
        </div>
        <p className="cosmic-display type-h3 font-semibold text-foreground">{ticket.event?.title ?? 'Vé sự kiện'}</p>
        <div className="flex flex-wrap gap-6">
          <Field label="Ngày" value={start ? formatWeekdayDayMonth(start) : '—'} />
          <Field label="Giờ" value={start ? formatHm(start) : '—'} />
          <Field label="Khu" value={ticket.zone ?? '—'} />
          <Field label="Ghế" value={seatLabel(ticket)} />
        </div>
      </div>
      <div className="mx-5 border-t border-dashed border-line" />
      <div className="flex items-center gap-4 bg-muted/45 p-5">
        <div className="flex size-[90px] shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-line bg-white p-1">
          <QrImage ticket={ticket} compact className="size-full" />
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className="type-caption text-ink-secondary">{gateNote}</p>
          {sentTo ? <p className="type-caption text-agent">✓ Đã gửi tới {sentTo}</p> : null}
        </div>
      </div>
    </>
  )
  const cls = cn(
    'cosmic-card flex w-full flex-col overflow-hidden rounded-[22px] text-left transition-colors hover:border-agent/40',
    className,
  )
  return onClick ? (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  )
}
