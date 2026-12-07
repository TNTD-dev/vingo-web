import { ArrowUpRight, Calendar, MapPin } from 'lucide-react'
import { Link } from 'react-router'

import type { EventSummary } from '@/api/generated/model'
import { StatusBadge } from '@/design/StatusBadge'
import { Skeleton } from '@/design/ui/skeleton'
import { formatVnd } from '@/lib/money'
import { formatEventDateTime } from '@/lib/time'

import { CATEGORY_LABEL } from './eventFilters'

/** Thẻ sự kiện chuẩn GRAINZ × AtomAI: bề mặt kính không gian góc sáng + nút phóng lượng tử. */
export function EventCard({ event }: { event: EventSummary }) {
  const meta = [event.category && CATEGORY_LABEL[event.category], event.city].filter(Boolean).join(' · ')
  return (
    <Link
      to={`/events/${event.id}`}
      className="cosmic-card cosmic-card-interactive cosmic-reticle group flex flex-col rounded-[22px] p-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="relative flex h-[220px] flex-col items-start overflow-hidden rounded-[16px] p-3">
        {event.poster_url ? (
          <img
            src={event.poster_url}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.05]"
          />
        ) : (
          <div className="absolute inset-0 bg-muted" />
        )}
        <div className="absolute inset-0 bg-linear-to-b from-black/25 via-transparent to-[#04060c]/85" />
        <StatusBadge tone={event.on_sale !== false ? 'success' : 'neutral'} className="backdrop-blur-md">
          {event.on_sale !== false ? 'On sale' : 'Sales closed'}
        </StatusBadge>
      </div>

      <div className="flex flex-col gap-3 px-3 pt-4 pb-3">
        {meta && <p className="type-mono-small tracking-[0.08em] text-agent">{meta}</p>}
        <h3 className="line-clamp-2 min-h-[2lh] type-h4 tracking-[-0.015em] text-foreground transition-colors group-hover:text-white">
          {event.title}
        </h3>
        <div className="flex flex-col gap-1.5">
          {event.first_starts_at && (
            <MetaRow
              icon={<Calendar className="size-3.5 text-ink-tertiary" aria-hidden />}
              text={formatEventDateTime(event.first_starts_at)}
            />
          )}
          {event.venue_name && (
            <MetaRow icon={<MapPin className="size-3.5 text-ink-tertiary" aria-hidden />} text={event.venue_name} />
          )}
        </div>
        <div className="h-px bg-line" />
        <div className="flex items-center justify-between">
          <div className="flex flex-col gap-0.5">
            <span className="type-mono-small text-ink-tertiary">Giá từ</span>
            <span className="type-body-m-strong text-foreground">
              {event.price_from ? formatVnd(event.price_from) : 'Miễn phí'}
            </span>
          </div>
          <span className="flex size-10 items-center justify-center rounded-pill border border-white/14 bg-white/[0.06] text-foreground transition-all duration-300 group-hover:rotate-45 group-hover:border-agent group-hover:bg-agent group-hover:text-on-ink group-hover:shadow-[0_0_20px_rgb(198_242_78/0.45)]">
            <ArrowUpRight className="size-[18px]" aria-hidden />
          </span>
        </div>
      </div>
    </Link>
  )
}

function MetaRow({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      {icon}
      <span className="truncate type-caption text-ink-secondary">{text}</span>
    </span>
  )
}

export function EventCardSkeleton() {
  return (
    <div className="cosmic-card flex flex-col rounded-[22px] p-2.5" aria-hidden>
      <Skeleton className="h-[220px] rounded-[16px]" />
      <div className="flex flex-col gap-3 px-3 pt-4 pb-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-8 w-40" />
        <div className="h-px bg-line" />
        <Skeleton className="h-10 w-full" />
      </div>
    </div>
  )
}
