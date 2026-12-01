import { Link } from 'react-router'

import { StatusPill, type PillTone } from '@/design/StatusPill'
import { useNow } from '@/lib/useNow'

import { DateTile } from './DateTile'
import { parseTicketList, type TicketRow } from './listPayloads'
import type { BlockProps } from './types'

function badge(status: string): { label: string; tone: PillTone } {
  switch (status) {
    case 'ISSUED':
      return { label: 'ISSUED', tone: 'success' }
    case 'USED':
      return { label: 'ĐÃ SỬ DỤNG', tone: 'neutral' }
    case 'CANCELLED':
      return { label: 'CANCELLED', tone: 'danger' }
    default:
      return { label: status || '—', tone: 'neutral' }
  }
}

function subtitle(t: TicketRow): string {
  const seat = t.row && t.number ? `Ghế ${t.row}-${t.number}` : t.number ? `Ghế ${t.number}` : undefined
  return [t.zone && `Khu ${t.zone}`, seat, t.code && `#${t.code}`].filter(Boolean).join(' · ')
}

function Section({ label, tickets }: { label: string; tickets: TicketRow[] }) {
  if (tickets.length === 0) return null
  return (
    <>
      <li className="px-2 pt-1 type-mono-small text-ink-tertiary" aria-hidden>
        {label} · {tickets.length} VÉ
      </li>
      {tickets.map((t, i) => {
        const pill = badge(t.status)
        return (
          <li
            key={t.ticketId ?? `${t.code}-${i}`}
            className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-md bg-surface p-1.5 pr-3"
          >
            <DateTile iso={t.startsAt} />
            <div className="min-w-[160px] flex-1">
              <p className="text-[15px] leading-snug font-normal">{t.eventTitle}</p>
              {subtitle(t) && <p className="type-caption text-ink-tertiary">{subtitle(t)}</p>}
            </div>
            <StatusPill label={pill.label} tone={pill.tone} />
            {t.ticketId && (
              <Link
                to={`/tickets/${t.ticketId}`}
                className="rounded-pill border border-line px-5 py-2 type-body-m-strong"
              >
                Xem vé
              </Link>
            )}
          </li>
        )
      })}
    </>
  )
}

/** Block `TicketList` (Figma Block/TicketList): vé của chính người dùng, tách sắp diễn ra / đã qua. */
export function TicketList({ block }: BlockProps) {
  const { items } = parseTicketList(block)
  const now = useNow(60_000)
  if (items.length === 0) return null
  const isUpcoming = (t: TicketRow) => !t.startsAt || new Date(t.startsAt).getTime() >= now
  return (
    <ul className="w-full max-w-[750px] space-y-1 rounded-lg bg-muted/60 p-1.5" aria-label="Vé của bạn">
      <Section label="SẮP DIỄN RA" tickets={items.filter(isUpcoming)} />
      <Section label="ĐÃ QUA" tickets={items.filter((t) => !isUpcoming(t))} />
    </ul>
  )
}
