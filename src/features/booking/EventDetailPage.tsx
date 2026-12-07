import { ArrowRight, Calendar, ChevronRight, ChevronsRight, Heart, MapPin, Share2, Sparkles } from 'lucide-react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import { useGetAvailability, useGetEvent } from '@/api/generated/endpoints/search/search'
import type { EventDetail, Showtime } from '@/api/generated/model'
import { isApiError } from '@/api/problem'
import { ArrowButton } from '@/design/ArrowButton'
import { Mascot } from '@/design/Mascot'
import {
  QuantumBlueprintRail,
  QuantumClamps,
  QuantumGyroCompass,
  QuantumTelemetryStrip,
  trackQuantumSpotlight,
} from '@/design/QuantumAssembly'
import { StatusBadge } from '@/design/StatusBadge'
import { Skeleton } from '@/design/ui/skeleton'
import { cn } from '@/lib/cn'
import { formatVnd } from '@/lib/money'
import { formatDayMonthTime, formatShortDateTime, formatTimeRange, showtimeDayBox } from '@/lib/time'

import { bannerText, isSelectable, minPrice, seatBadge, SHOWTIME_STATUS, sortShowtimes } from './eventDetailView'
import { CATEGORY_LABEL } from './eventFilters'

export default function EventDetailPage() {
  const { eventId = '' } = useParams()
  const query = useGetEvent(eventId)

  if (query.isPending) return <DetailSkeleton />
  if (query.isError) {
    const notFound = isApiError(query.error, 'NOT_FOUND')
    return (
      <Message
        title={notFound ? 'Không tìm thấy sự kiện' : 'Không tải được sự kiện'}
        hint={notFound ? 'Sự kiện không tồn tại hoặc đã ngừng bán.' : 'Kiểm tra kết nối rồi thử lại.'}
        action={notFound ? undefined : { label: 'Thử lại', onClick: () => void query.refetch() }}
      />
    )
  }
  return <EventDetailView event={query.data} />
}

function EventDetailView({ event }: { event: EventDetail }) {
  const navigate = useNavigate()
  const showtimes = sortShowtimes(event.showtimes ?? [])
  const [picked, setPicked] = useState<string>()
  const selected = showtimes.find((s) => s.id === picked && isSelectable(s)) ?? showtimes.find(isSelectable)

  const availability = useGetAvailability(selected?.id ?? '', { query: { enabled: Boolean(selected?.id) } })
  const zones = availability.data?.zones
  const seatsLeft = zones?.reduce((sum, z) => sum + (z.seats_left ?? 0), 0)

  const { title, subtitle } = bannerText(event)
  const from = minPrice(event)
  const tiers = event.price_tiers ?? []
  const poster = event.poster_desktop_url ?? event.poster_mobile_url
  const maxPerOrder = event.max_tickets_per_order

  const soldOut = Boolean(selected && selected.status === 'ON_SALE' && selected.sold_out)
  const nextShowtime = showtimes.find(
    (s) => s.id !== selected?.id && s.status !== 'FINISHED' && s.status !== 'CANCELLED' && !s.sold_out,
  )
  const seatsPath = selected && !soldOut ? `/events/${event.id}/showtimes/${selected.id}/seats` : undefined

  async function share() {
    const url = window.location.href
    try {
      if (navigator.share) await navigator.share({ title, url })
      else {
        await navigator.clipboard.writeText(url)
        toast.success('Đã sao chép liên kết')
      }
    } catch {
      // Người dùng đóng hộp chia sẻ: không cần báo lỗi.
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <section
        onPointerMove={trackQuantumSpotlight}
        className="cosmic-card qm-assemble qm-spotlight qm-laser-bay relative flex min-h-[480px] flex-col justify-end gap-8 overflow-hidden rounded-[28px] p-5 sm:p-10 lg:flex-row lg:items-end lg:justify-between"
      >
        <QuantumClamps />
        <picture className="absolute inset-0">
          {event.poster_mobile_url && <source media="(max-width: 639px)" srcSet={event.poster_mobile_url} />}
          {poster ? (
            <img src={poster} alt="" className="size-full object-cover" />
          ) : (
            <div className="size-full bg-surface" />
          )}
        </picture>
        <div className="absolute inset-0 bg-linear-to-b from-[#02040a]/30 via-[#02040a]/65 to-[#02040a]/96" />
        <QuantumGyroCompass className="pointer-events-none absolute -top-12 -right-10 hidden size-72 opacity-60 lg:block" />

        <div className="relative z-10 flex min-w-0 flex-col items-start gap-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <QuantumTelemetryStrip sector="SECTOR 02 // EVENT HOLODECK" status="TELEMETRY // LIVE" />
            {event.category && (
              <StatusBadge tone="dark" className="!bg-agent !text-[#04060c]">
                {CATEGORY_LABEL[event.category].toUpperCase()}
              </StatusBadge>
            )}
            {selected &&
              (soldOut ? (
                <StatusBadge tone="danger">HẾT VÉ</StatusBadge>
              ) : (
                <StatusBadge tone="success">ON SALE</StatusBadge>
              ))}
          </div>
          <h1 className="cosmic-display type-display-l font-bold text-balance text-white drop-shadow-lg">{title}</h1>
          <div className="flex flex-wrap gap-x-6 gap-y-2 type-body-l text-white/85">
            {subtitle && (
              <BannerMeta icon={<Calendar className="size-[18px] shrink-0 text-agent" aria-hidden />}>
                {subtitle}
              </BannerMeta>
            )}
            {event.venue?.name && (
              <BannerMeta icon={<MapPin className="size-[18px] shrink-0 text-agent" aria-hidden />}>
                {[event.venue.name, event.venue.address].filter(Boolean).join(', ')}
              </BannerMeta>
            )}
          </div>
        </div>

        <div className="cosmic-nav-pill qm-dock relative z-10 flex w-full shrink-0 flex-col gap-2.5 rounded-[22px] p-2.5 lg:w-[362px]">
          <QuantumClamps variant="lime" />
          <div className="flex flex-col gap-2 rounded-[16px] border border-cyan-400/20 bg-[#030714]/75 p-5">
            <div className="flex items-center justify-between">
              <span className="type-mono-label text-agent">{'// GIÁ KHỞI ĐIỂM'}</span>
              <span aria-hidden="true" className="font-mono text-[9px] tracking-[0.16em] text-lime-300/80">
                DOCK // READY
              </span>
            </div>
            <span className="cosmic-display type-h1 font-bold text-white">
              {from !== undefined ? formatVnd(from) : '—'}
            </span>
            <QuantumBlueprintRail />
            <span className="type-caption text-ink-secondary">
              {[tiers.length > 0 && `${tiers.length} hạng vé`, maxPerOrder && `tối đa ${maxPerOrder} vé/đơn`]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>
          <div className="flex gap-2 p-1">
            <button
              type="button"
              disabled={!seatsPath}
              onClick={() => seatsPath && navigate(seatsPath)}
              className="cosmic-pill-light qm-sheen-btn flex min-w-0 flex-1 items-center gap-3 rounded-[14px] py-[5px] pr-4 pl-[5px] whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 sm:gap-4 sm:pr-6"
            >
              <span className="flex h-11 w-12 shrink-0 items-center justify-center rounded-[10px] bg-[#05070d] text-agent">
                <ChevronsRight className="size-5" aria-hidden />
              </span>
              <span className="type-body-m-strong">{soldOut ? 'Đã hết vé' : 'Chọn suất'}</span>
            </button>
            <IconTile label="Yêu thích (sắp có)" disabled>
              <Heart className="size-5" aria-hidden />
            </IconTile>
            <IconTile label="Chia sẻ" onClick={() => void share()}>
              <Share2 className="size-5" aria-hidden />
            </IconTile>
          </div>
        </div>
      </section>

      {soldOut && selected?.starts_at && (
        <section className="cosmic-card flex flex-wrap items-center gap-x-6 gap-y-4 rounded-[24px] p-5 sm:px-8">
          <Mascot state="sorry" className="h-[72px] w-auto shrink-0" />
          <div className="flex min-w-[240px] flex-1 flex-col gap-1">
            <h2 className="type-h4 text-foreground">Suất {formatShortDateTime(selected.starts_at)} đã bán hết vé</h2>
            <p className="max-w-[640px] type-caption text-ink-secondary">
              Vé chỉ được bán lại khi có đơn hết hạn giữ ghế.
              {nextShowtime?.starts_at &&
                ` Bạn có thể xem suất ${formatShortDateTime(nextShowtime.starts_at)}${nextShowtime.sale_opens_at && nextShowtime.status === 'SCHEDULED' ? ` (mở bán ${formatDayMonthTime(nextShowtime.sale_opens_at)})` : ''}`}
              {nextShowtime ? ' hoặc các sự kiện khác.' : ' Hãy xem các sự kiện khác.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {nextShowtime?.id && (
              <ArrowButton onClick={() => setPicked(nextShowtime.id)}>
                Xem suất {nextShowtime.starts_at ? formatShortDateTime(nextShowtime.starts_at) : ''}
              </ArrowButton>
            )}
            <Link to="/events" className="cosmic-pill-light rounded-pill px-5 py-3 type-body-m-strong">
              Sự kiện khác
            </Link>
          </div>
        </section>
      )}

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="order-2 flex min-w-0 flex-1 flex-col gap-6 lg:order-1">
          {event.description && (
            <Card>
              <h2 className="type-mono-label text-agent">{'// Giới thiệu'}</h2>
              <p className="max-w-[780px] type-body-l text-ink-secondary">{event.description}</p>
            </Card>
          )}
          <TiersCard
            loading={Boolean(selected) && availability.isPending}
            zones={zones}
            fallback={tiers.map((t) => ({ id: t.id, name: t.name, price: t.price }))}
          />
        </div>

        <div className="order-1 flex w-full shrink-0 flex-col gap-4 lg:order-2 lg:w-[520px]">
          <div className="flex items-center justify-between">
            <h2 className="cosmic-display type-h2 font-semibold text-foreground">Chọn suất diễn</h2>
            <span className="type-mono-label text-agent">{showtimes.length} suất</span>
          </div>

          {showtimes.length === 0 && (
            <p className="cosmic-card rounded-[20px] p-6 type-body-m text-ink-secondary">
              Chưa có suất diễn nào được mở.
            </p>
          )}
          {showtimes.map((s, i) => (
            <div key={s.id} className="flex flex-col gap-3">
              <ShowtimeRow
                showtime={s}
                index={i}
                active={s.id === selected?.id}
                seatsLeft={s.id === selected?.id ? seatsLeft : undefined}
                onPick={() => setPicked(s.id)}
              />
              {i === showtimes.findIndex(isSelectable) && selected && (
                <Link
                  to="/vingo"
                  className="cosmic-pill-dark inline-flex items-center gap-2.5 self-start rounded-pill px-4 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Sparkles className="size-3.5 text-agent" aria-hidden />
                  <span className="type-body-m-strong text-foreground">Nhờ Vingo chọn ghế cho suất này</span>
                  <ArrowRight className="size-3.5 text-agent" aria-hidden />
                </Link>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function BannerMeta({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      {icon}
      <span>{children}</span>
    </span>
  )
}

function IconTile({
  label,
  children,
  disabled,
  onClick,
}: {
  label: string
  children: ReactNode
  disabled?: boolean
  onClick?: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-[54px] shrink-0 items-center justify-center rounded-[14px] border border-white/12 bg-black/45 text-foreground transition-colors outline-none hover:border-white/25 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
    >
      {children}
    </button>
  )
}

function Card({ children }: { children: ReactNode }) {
  return (
    <div
      onPointerMove={trackQuantumSpotlight}
      className="cosmic-card qm-assemble qm-spotlight relative flex flex-col gap-4 rounded-[24px] p-5 sm:p-8"
    >
      <QuantumClamps />
      {children}
    </div>
  )
}

type TierRow = { id?: string; name?: string; price?: number; seatsLeft?: number }

function TiersCard({
  loading,
  zones,
  fallback,
}: {
  loading: boolean
  zones?: {
    zone_id?: string
    name?: string
    tier?: { id?: string; name: string; price: number }
    seats_left?: number
  }[]
  fallback: TierRow[]
}) {
  const rows: TierRow[] = zones?.length ? groupByTier(zones) : fallback
  if (!loading && rows.length === 0) return null
  return (
    <div
      onPointerMove={trackQuantumSpotlight}
      className="cosmic-card qm-assemble qm-spotlight relative flex flex-col rounded-[24px] p-5 sm:p-8"
    >
      <QuantumClamps variant="plasma" />
      <div className="flex items-start justify-between gap-4 pb-4">
        <h2 className="type-mono-label text-agent">{'// Hạng vé & khu'}</h2>
        <span className="type-caption text-ink-tertiary">Giá đã gồm VAT</span>
      </div>
      {loading
        ? Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="border-t border-line py-4">
              <Skeleton className="h-5 w-full" />
            </div>
          ))
        : rows.map((r, i) => {
            const badge = r.seatsLeft !== undefined ? seatBadge(r.seatsLeft) : undefined
            return (
              <div key={r.id ?? i} className="flex items-center gap-4 border-t border-line py-4">
                <span className="min-w-0 flex-1 type-body-m-strong text-foreground">{r.name}</span>
                <span className="shrink-0 type-body-m-strong text-agent">
                  {r.price !== undefined ? formatVnd(r.price) : ''}
                </span>
                {badge && <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>}
              </div>
            )
          })}
    </div>
  )
}

function groupByTier(
  zones: {
    zone_id?: string
    name?: string
    tier?: { id?: string; name: string; price: number }
    seats_left?: number
  }[],
): TierRow[] {
  const map = new Map<string, TierRow>()
  for (const z of zones) {
    const key = z.tier?.id ?? z.tier?.name ?? z.zone_id ?? z.name ?? ''
    const row = map.get(key)
    if (row) row.seatsLeft = (row.seatsLeft ?? 0) + (z.seats_left ?? 0)
    else map.set(key, { id: key, name: z.tier?.name ?? z.name, price: z.tier?.price, seatsLeft: z.seats_left })
  }
  return [...map.values()].sort((a, b) => (b.price ?? 0) - (a.price ?? 0))
}

function ShowtimeRow({
  showtime: s,
  index = 0,
  active,
  seatsLeft,
  onPick,
}: {
  showtime: Showtime
  index?: number
  active: boolean
  seatsLeft?: number
  onPick: () => void
}) {
  const box = s.starts_at ? showtimeDayBox(s.starts_at) : undefined
  const status = SHOWTIME_STATUS[s.status ?? ''] ?? SHOWTIME_STATUS.FINISHED
  const selectable = isSelectable(s)
  const soldOut = s.status === 'ON_SALE' && s.sold_out
  const staggerStyle = { '--qm-delay': `${Math.min(index, 8) * 65}ms` } as CSSProperties
  const note =
    s.status === 'FINISHED'
      ? 'Đã diễn ra'
      : s.status === 'SCHEDULED' && s.sale_opens_at
        ? `Mở bán ${formatDayMonthTime(s.sale_opens_at)}`
        : soldOut
          ? 'Hết vé'
          : s.status === 'SALES_CLOSED'
            ? 'Đã đóng bán'
            : seatsLeft !== undefined
              ? `Còn ${seatsLeft} chỗ`
              : undefined

  const body = (
    <>
      <QuantumClamps variant={active ? 'lime' : 'cyan'} />
      <div
        className={cn(
          'flex h-20 w-[72px] shrink-0 flex-col items-center justify-center rounded-[14px] transition-colors',
          active
            ? 'bg-agent text-on-ink shadow-[0_0_26px_rgb(34_211_238/0.45)]'
            : 'border border-cyan-400/15 bg-white/[0.05]',
        )}
      >
        {box && (
          <>
            <span className={cn('type-mono-small', active ? 'text-black/70' : 'text-ink-tertiary')}>{box.weekday}</span>
            <span className={cn('cosmic-display type-h2 font-bold', active ? 'text-black' : 'text-foreground')}>
              {box.day}
            </span>
            <span className={cn('type-mono-small', active ? 'text-black/70' : 'text-ink-tertiary')}>{box.month}</span>
          </>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 text-left">
        <span className="cosmic-display type-h4 tracking-[-0.02em] text-foreground">
          {s.starts_at ? formatTimeRange(s.starts_at, s.ends_at) : '—'}
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={soldOut ? 'danger' : status.tone}>{soldOut ? 'SOLD OUT' : status.label}</StatusBadge>
          {note && <span className="type-caption text-ink-secondary">{note}</span>}
        </span>
      </div>
      {active && (
        <span className="relative flex size-11 shrink-0 items-center justify-center rounded-pill bg-agent text-on-ink shadow-[0_0_20px_rgb(34_211_238/0.5)]">
          <span
            aria-hidden="true"
            className="cosmic-spin-reverse pointer-events-none absolute -inset-1 rounded-full border border-dashed border-cyan-300/65"
          />
          <ChevronRight className="size-[18px]" aria-hidden />
        </span>
      )}
    </>
  )

  const base =
    'cosmic-card qm-dock qm-spotlight group relative flex items-center gap-4 rounded-[22px] p-4 transition-all'
  if (!selectable)
    return (
      <div style={staggerStyle} className={cn(base, 'opacity-65')}>
        {body}
      </div>
    )
  return (
    <button
      type="button"
      style={staggerStyle}
      aria-pressed={active}
      onPointerMove={trackQuantumSpotlight}
      onClick={onPick}
      className={cn(
        base,
        'w-full outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active ? 'border-agent/75 shadow-[0_0_36px_rgb(34_211_238/0.18)]' : 'hover:border-cyan-300/35',
      )}
    >
      {body}
    </button>
  )
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-busy="true" aria-label="Đang tải sự kiện">
      <Skeleton className="h-[470px] rounded-[28px]" />
      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="flex flex-1 flex-col gap-6">
          <Skeleton className="h-40 rounded-[24px]" />
          <Skeleton className="h-72 rounded-[24px]" />
        </div>
        <div className="flex w-full flex-col gap-4 lg:w-[520px]">
          <Skeleton className="h-10 rounded-lg" />
          <Skeleton className="h-28 rounded-[22px]" />
          <Skeleton className="h-28 rounded-[22px]" />
        </div>
      </div>
    </div>
  )
}

function Message({
  title,
  hint,
  action,
}: {
  title: string
  hint: string
  action?: { label: string; onClick: () => void }
}) {
  return (
    <div className="cosmic-card flex flex-col items-center gap-3 rounded-[24px] px-6 py-16 text-center">
      <Mascot state="sorry" className="h-28 w-auto" />
      <h1 className="type-h4 text-foreground">{title}</h1>
      <p className="type-body-m text-ink-secondary">{hint}</p>
      <div className="mt-2 flex gap-2">
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            className="cosmic-pill-light rounded-pill px-5 py-2.5 type-body-m-strong outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {action.label}
          </button>
        )}
        <Link
          to="/events"
          className="cosmic-pill-dark rounded-pill px-5 py-2.5 type-body-m-strong text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Về danh sách sự kiện
        </Link>
      </div>
    </div>
  )
}
