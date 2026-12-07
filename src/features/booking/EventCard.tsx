import { ArrowUpRight, Calendar, MapPin } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Link } from 'react-router'

import type { EventSummary } from '@/api/generated/model'
import { QuantumBlueprintRail, QuantumClamps, trackQuantumSpotlight } from '@/design/QuantumAssembly'
import { StatusBadge } from '@/design/StatusBadge'
import { Skeleton } from '@/design/ui/skeleton'
import { formatVnd } from '@/lib/money'
import { formatEventDateTime } from '@/lib/time'

import { CATEGORY_LABEL } from './eventFilters'

/** Thẻ sự kiện Lắp Ráp Cơ Khí Lượng Tử 2126: 4 ngàm quang học khóa góc, tia quét Hologram & đường ray Photon. */
export function EventCard({ event, index = 0 }: { event: EventSummary; index?: number }) {
  const meta = [event.category && CATEGORY_LABEL[event.category], event.city].filter(Boolean).join(' · ')
  const staggerStyle = { '--qm-delay': `${Math.min(index, 11) * 55}ms` } as CSSProperties

  return (
    <Link
      to={`/events/${event.id}`}
      style={staggerStyle}
      onPointerMove={trackQuantumSpotlight}
      className="cosmic-card cosmic-card-interactive qm-assemble qm-spotlight group relative flex flex-col rounded-[22px] p-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <QuantumClamps />

      <div className="qm-laser-bay relative flex h-[220px] flex-col justify-between overflow-hidden rounded-[16px] p-3">
        {event.poster_url ? (
          <img
            src={event.poster_url}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.06]"
          />
        ) : (
          <div className="absolute inset-0 bg-muted" />
        )}
        <div className="absolute inset-0 bg-linear-to-b from-black/35 via-transparent to-[#030611]/92" />

        <div className="relative z-10 flex w-full items-center justify-between gap-2">
          <StatusBadge tone={event.on_sale !== false ? 'success' : 'neutral'} className="backdrop-blur-md">
            {event.on_sale !== false ? 'On sale' : 'Sales closed'}
          </StatusBadge>
          <span
            aria-hidden="true"
            className="rounded-pill border border-cyan-300/30 bg-[#040a1a]/75 px-2.5 py-1 font-mono text-[9px] tracking-[0.16em] text-cyan-200/90 backdrop-blur-md"
          >
            {`NODE // ${String(index + 1).padStart(2, '0')}`}
          </span>
        </div>

        <div
          aria-hidden="true"
          className="relative z-10 flex items-center justify-between font-mono text-[9px] tracking-[0.16em] text-cyan-200/70 opacity-80 transition-opacity group-hover:opacity-100"
        >
          <span>HOLO_MESH // READY</span>
          <span className="text-lime-300/90">LOCK ▸▸</span>
        </div>
      </div>

      <div className="relative z-10 flex flex-col gap-3 px-3 pt-4 pb-3">
        {meta && <p className="type-mono-small tracking-[0.08em] text-agent">{meta}</p>}
        <h3 className="line-clamp-2 min-h-[2lh] type-h4 tracking-[-0.015em] text-foreground transition-colors group-hover:text-white">
          {event.title}
        </h3>
        <div className="flex flex-col gap-1.5">
          {event.first_starts_at && (
            <MetaRow
              icon={<Calendar className="size-3.5 text-cyan-300/75" aria-hidden />}
              text={formatEventDateTime(event.first_starts_at)}
            />
          )}
          {event.venue_name && (
            <MetaRow icon={<MapPin className="size-3.5 text-cyan-300/75" aria-hidden />} text={event.venue_name} />
          )}
        </div>

        <QuantumBlueprintRail />

        <div className="flex items-center justify-between">
          <div className="flex flex-col gap-0.5">
            <span className="type-mono-small text-ink-tertiary">Giá từ</span>
            <span className="cosmic-display type-body-m-strong text-foreground">
              {event.price_from ? formatVnd(event.price_from) : 'Miễn phí'}
            </span>
          </div>
          <span className="relative flex size-10 items-center justify-center rounded-pill border border-cyan-300/25 bg-cyan-400/[0.08] text-foreground transition-all duration-300 group-hover:rotate-45 group-hover:border-agent group-hover:bg-agent group-hover:text-on-ink group-hover:shadow-[0_0_24px_rgb(34_211_238/0.55)]">
            <span
              aria-hidden="true"
              className="cosmic-spin-reverse pointer-events-none absolute -inset-1 rounded-full border border-dashed border-cyan-300/0 transition-colors duration-300 group-hover:border-cyan-300/55"
            />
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
