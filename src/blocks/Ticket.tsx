import { QrCode } from '@/design/QrCode'
import { StatusPill } from '@/design/StatusPill'

import { parseTicket } from './payloads'
import type { BlockProps } from './types'

/** Block `Ticket` trong khung chat: vé điện tử Hologram + mã QR trắng chuẩn quét cổng. */
export function Ticket({ block }: BlockProps) {
  const t = parseTicket(block)
  const fields: [string, string | undefined][] = [
    ['Ngày', t.dateLabel],
    ['Giờ', t.timeLabel],
    ['Khu', t.zone],
    ['Ghế', t.seat],
  ]
  const code = [t.orderCode, t.ticketCode].filter(Boolean)[0]
  return (
    <article
      aria-label={`Vé ${t.eventTitle}`}
      className="cosmic-card w-full min-w-[280px] flex-1 overflow-hidden rounded-[22px]"
    >
      <div className="p-5 text-foreground">
        <div className="flex items-center justify-between gap-2">
          <span className="type-mono-small text-agent">Vé điện tử{code ? ` · #${code}` : ''}</span>
          <StatusPill label={t.status} tone={t.status === 'ISSUED' ? 'agent' : 'neutral'} className="text-ink" />
        </div>
        <h3 className="cosmic-display mt-3 text-[24px] leading-tight font-semibold tracking-tight">{t.eventTitle}</h3>
        <dl className="mt-4 flex flex-wrap gap-5">
          {fields
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <dt className="type-mono-small text-ink-tertiary">{k}</dt>
                <dd className="type-body-m-strong text-base text-foreground">{v}</dd>
              </div>
            ))}
        </dl>
      </div>
      <div className="mx-5 border-t border-dashed border-line" />
      <div className="flex items-center gap-4 bg-muted/45 p-5">
        <QrCode image={t.qrImage} label="Mã QR soát vé" className="size-[90px] shrink-0 border border-line p-1.5" />
        <div className="type-caption">
          <p className="text-ink-secondary">Đưa mã này cho nhân viên soát vé tại cổng.</p>
          {t.emailMasked && <p className="mt-1 text-agent">✓ Đã gửi tới {t.emailMasked}</p>}
        </div>
      </div>
    </article>
  )
}
