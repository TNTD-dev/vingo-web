import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useGetAdminEvent, useGetSeatLayout } from '@/api/generated/endpoints/admin-catalog/admin-catalog'
import type { EventDetail, SeatLayoutOverview } from '@/api/generated/model'
import type { EventPanelTarget, EventPreview, Pricing } from '@/blocks/eventPanelState'
import { ZoneAssignment, zoneCapacity } from '@/blocks/EventPricingForm'
import { eventVnd } from '@/blocks/eventFormUi'
import { readPricingForm, readPricingProposal, readShowtimeForm, tierColor, tierColors } from '@/blocks/eventPayloads'
import { parseConfirmAction } from '@/blocks/payloads'
import { useVenuePanel } from '@/blocks/venuePanelContext'
import { Button } from '@/design/ui/button'
import { cn } from '@/lib/cn'
import { formatDateTime, formatHm, vnDate, vnStartOfDay } from '@/lib/time'
import { VenueMapView } from '@/features/admin-catalog/VenueMapView'
import { useEventMap } from '@/features/copilot/eventMap'
import { indexSvg } from '@/seatmap/svg'
import { pricingZoneForMap } from './pricingMapZones'

const steps = ['Thông tin', 'Suất diễn', 'Giá', 'Công bố']
const requirements = ['Tạo sự kiện', 'Có suất diễn còn hạn bán', 'Bật bán và gán giá theo khu', 'Công bố sự kiện']

function usePanelEvent(target: EventPanelTarget) {
  return useGetAdminEvent(target.eventId ?? '', { query: { enabled: !!target.eventId } })
}

function usePreview(target: EventPanelTarget) {
  const previews = useVenuePanel()?.eventPreviews
  const id = target.previewId ?? target.block.id
  return (target.block.id ? previews?.get(target.block.id) : undefined) ?? (id ? previews?.get(id) : undefined)
}

export function EventPanelTitle({ target }: { target: EventPanelTarget }) {
  const preview = usePreview(target)
  const event = usePanelEvent(target)
  return (
    event.data?.title ?? (preview?.step === 1 ? preview.title || undefined : undefined) ?? target.title ?? 'Sự kiện'
  )
}

export function EventPanelBody({ target }: { target: EventPanelTarget }) {
  const [now] = useState(Date.now)
  const event = usePanelEvent(target)
  const preview = usePreview(target)
  const panel = useVenuePanel()
  const proposal = readPricingProposal(target.block)
  const proposalId = proposal && parseConfirmAction(target.block).actionId
  const proposalPreview = proposalId ? panel?.eventPreviews?.get(proposalId) : undefined
  const layoutId = proposal?.layout.id ?? event.data?.seat_layout_id ?? target.layout?.id
  const layout = useGetSeatLayout(layoutId ?? '', {
    query: { enabled: !!layoutId && (!!target.eventId || target.step !== 1) },
  })
  const first = event.data?.showtimes
    ?.filter((s) => s.status !== 'CANCELLED' && s.starts_at)
    .sort((a, b) => Date.parse(a.starts_at!) - Date.parse(b.starts_at!))[0]?.starts_at
  const tiers = event.data?.price_tiers ?? event.data?.ticket_types ?? []
  const showtime = preview?.step === 2 ? preview.form : readShowtimeForm(target.block)
  const zones = layout.data?.zones
  const editingForm =
    preview?.step === 3 &&
    target.block.type !== 'ActionResult' &&
    preview.pricing.eventId === target.eventId &&
    !preview.proposal &&
    (target.block.type === 'EventPricingForm' || (preview.unsentEdits && !preview.locked))
      ? preview
      : undefined
  const editor = editingForm ?? (proposalPreview?.step === 3 ? proposalPreview : undefined)
  const proposedPricing = proposalPreview?.step === 3 ? proposalPreview.pricing : proposal
  const metadata = new Map(zones?.map((zone) => [zone.id, zone]))
  const pricing =
    editingForm?.pricing ??
    (proposedPricing && {
      ...proposedPricing,
      eventStatus: event.data?.status,
      zones: proposedPricing.zones.map((zone) => {
        const details = metadata.get(zone.id)
        return details ? { ...zone, label: details.label, kind: details.kind, capacity: details.capacity } : zone
      }),
    }) ??
    readPricingForm(target.block) ??
    savedPricing(target, event.data, layout.data)
  const completeProposal =
    !zones || (zones.length === proposal?.zones.length && proposal.zones.every((zone) => metadata.has(zone.id)))
  const enabled = zones?.filter((zone) => !event.data?.disabled_zone_ids?.includes(zone.id))
  const priced = new Set(
    event.data?.zone_prices?.filter((zone) => zone.ticket_type_id || zone.price_tier_id).map((zone) => zone.zone_id),
  )
  const saved = target.block.type === 'ActionResult'
  const done = [
    !!event.data || (saved && target.step === 1),
    !!event.data?.showtimes?.some(
      (s) => s.status !== 'CANCELLED' && !s.cancelled_at && Date.parse(s.sale_closes_at ?? '') > now,
    ),
    !!enabled?.length && enabled.every((zone) => priced.has(zone.id)),
    event.data?.status === 'PUBLISHED' || (saved && target.step === 4),
  ]
  const title = event.data?.title ?? (preview?.step === 1 ? preview.title : undefined) ?? target.title
  const venue =
    event.data?.venue?.name ?? (preview?.step === 1 ? preview.layout?.venue : undefined) ?? target.layout?.venue
  const poster =
    event.data?.poster_desktop_url ??
    event.data?.poster_mobile_url ??
    (preview?.step === 1 ? preview.poster : undefined)
  return (
    <>
      <ol aria-label="Các bước tạo sự kiện" className="grid grid-cols-4 gap-1">
        {steps.map((label, i) => (
          <li
            key={label}
            aria-current={target.step === i + 1 ? 'step' : undefined}
            className={cn(
              'rounded-md border px-2 py-2 type-caption',
              target.step === i + 1 ? 'border-agent bg-agent-soft' : 'border-line',
            )}
          >
            <span className="block type-mono-small">{done[i] ? '✓' : i + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      {target.step === 1 && (
        <EventCardPreview
          title={title}
          venue={venue}
          poster={poster}
          category={event.data?.category ?? (preview?.step === 1 ? preview.category : undefined)}
        />
      )}
      {target.step === 2 && (
        <ShowtimeCalendar
          showtimes={
            event.data?.showtimes?.map((s) => ({ id: s.id, startsAt: s.starts_at, status: s.status })) ??
            showtime?.showtimes ??
            []
          }
          draft={preview?.step === 2 && target.block.type !== 'ActionResult' ? preview.draft : undefined}
        />
      )}
      {target.step === 3 && pricing && (
        <PricingMap
          pricing={pricing}
          preview={editor}
          canUpdate={completeProposal && event.data?.status !== 'CANCELLED'}
        />
      )}
      {target.step === 4 && (
        <EventCardPreview title={title} venue={venue} poster={poster} startsAt={first} tiers={tiers} />
      )}
      <section className="rounded-lg border border-line bg-canvas p-3">
        <h3 className="mb-2 type-body-m-strong">Để công bố cần</h3>
        <ol className="space-y-2">
          {requirements.map((label, i) => {
            const active = !done[i] && (target.eventId || saved ? target.step === i + 1 : i === 0)
            return (
              <li
                key={label}
                className={cn('flex items-center gap-2 type-caption', !done[i] && !active && 'text-ink-secondary')}
              >
                <span
                  aria-hidden
                  className={cn(
                    'grid size-5 place-items-center rounded-full border',
                    active ? 'border-agent bg-agent-soft' : 'border-line',
                  )}
                >
                  {done[i] ? '✓' : i + 1}
                </span>
                {label}
                <span className="sr-only">{done[i] ? ' – Hoàn tất' : active ? ' – Đang làm' : ' – Chưa làm'}</span>
              </li>
            )
          })}
        </ol>
        {target.eventId && event.isPending && (
          <output className="mt-2 block type-caption">Đang tải trạng thái sự kiện…</output>
        )}
        {(event.isError || layout.isError) && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => {
              if (event.isError) void event.refetch()
              if (layout.isError) void layout.refetch()
            }}
          >
            Tải lại trạng thái
          </Button>
        )}
      </section>
      <Button type="button" variant="outline" className="lg:hidden" onClick={panel?.close}>
        Về cuộc hội thoại
      </Button>
    </>
  )
}

function EventCardPreview({
  title,
  venue,
  poster,
  category,
  startsAt,
  tiers = [],
}: {
  title?: string
  venue?: string
  poster?: string
  category?: string
  startsAt?: string
  tiers?: NonNullable<EventDetail['price_tiers']>
}) {
  const prices = tiers.map((tier) => tier.price).filter((price) => price > 0)
  return (
    <article className="overflow-hidden rounded-lg border border-line">
      <div className="relative grid aspect-video place-items-center overflow-hidden bg-ink p-4 text-center text-on-ink">
        {poster ? (
          <img src={poster} alt="" className="absolute inset-0 size-full object-cover" />
        ) : (
          <>
            <p className="type-h3 wrap-anywhere">{title || 'Tên sự kiện'}</p>
            <span className="absolute bottom-2 left-2 rounded-pill bg-surface px-2 py-1 type-mono-small text-ink">
              Thêm poster
            </span>
          </>
        )}
      </div>
      <div className="space-y-2 p-3">
        {category && (
          <p className="type-mono-small text-ink-secondary">{category === 'FOOTBALL' ? 'Bóng đá' : 'Concert'}</p>
        )}
        <h3 className="type-h4 wrap-anywhere">{title || 'Tên sự kiện'}</h3>
        {startsAt && <p className="type-body-m">{formatDateTime(startsAt)}</p>}
        {venue && <p className="type-caption text-ink-secondary">{venue}</p>}
        {prices.length > 0 && <p className="type-body-m-strong">Từ {eventVnd(Math.min(...prices))}</p>}
        <ul className="flex flex-wrap gap-2">
          {tiers.map((tier, index) => (
            <li key={tier.id ?? tier.name} className="rounded-pill border border-line px-2 py-1 type-caption">
              <span
                className="mr-1 inline-block size-2 rounded-full"
                style={{ background: tierColor(tier.color) ?? tierColors[index % tierColors.length] }}
              />
              {tier.name}
            </li>
          ))}
        </ul>
      </div>
    </article>
  )
}

function ShowtimeCalendar({
  showtimes,
  draft,
}: {
  showtimes: { id?: string; startsAt?: string; status?: string }[]
  draft?: Extract<EventPreview, { step: 2 }>['draft']
}) {
  const first = draft?.starts_at ?? showtimes.find((s) => s.startsAt)?.startsAt ?? draft?.sale_opens_at
  const [today] = useState(() => vnDate(new Date()))
  const base = first ? vnDate(new Date(first)) : today
  const [monthOffset, setMonthOffset] = useState(0)
  const month = vnDate(new Date(vnStartOfDay(base.year, base.month + monthOffset, 1)))
  const dayKey = (iso?: string) => (iso ? vnStartOfDay(...dateParts(iso)) : undefined)
  const draftDay = dayKey(draft?.starts_at)
  const saleStart = dayKey(draft?.sale_opens_at),
    saleEnd = dayKey(draft?.sale_closes_at)
  const showDays = new Map(
    showtimes.filter((s) => s.status !== 'CANCELLED' && s.startsAt).map((s) => [dayKey(s.startsAt), s.startsAt!]),
  )
  if (draftDay && draft?.starts_at) showDays.set(draftDay, draft.starts_at)
  const days = new Date(Date.UTC(month.year, month.month, 0)).getUTCDate()
  return (
    <section className="space-y-3 rounded-lg border border-line p-3">
      <div className="flex items-center justify-between">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Tháng trước"
          onClick={() => setMonthOffset(monthOffset - 1)}
        >
          <ChevronLeft />
        </Button>
        <h3 className="type-body-m-strong">
          Tháng {month.month}/{month.year}
        </h3>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="Tháng sau"
          onClick={() => setMonthOffset(monthOffset + 1)}
        >
          <ChevronRight />
        </Button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center type-caption">
        {['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'].map((day) => (
          <span key={day} className="text-ink-secondary">
            {day}
          </span>
        ))}
        {Array.from({ length: month.weekday }, (_, i) => (
          <span key={`offset-${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const day = vnStartOfDay(month.year, month.month, i + 1)
          const at = showDays.get(day)
          const onSale = saleStart && saleEnd && day >= saleStart && day <= saleEnd
          return (
            <div
              key={day}
              className={cn(
                'min-h-9 rounded-md py-1',
                at ? 'bg-ink text-on-ink' : onSale ? 'bg-agent-soft' : 'bg-canvas',
              )}
            >
              {i + 1}
              {at && <span className="block text-[10px]">{formatHm(at)}</span>}
            </div>
          )
        })}
      </div>
      <ul className="space-y-1">
        {showtimes
          .filter((s) => s.startsAt)
          .map((s, i) => (
            <li key={s.id ?? i} className="rounded-md border border-line p-2 type-caption">
              {formatDateTime(s.startsAt!)}
              {s.status === 'CANCELLED' && ' · Đã huỷ'}
            </li>
          ))}
        {draft && (
          <li className="rounded-md border border-dashed border-line p-2 type-caption">
            Đang soạn{draft.starts_at && ` · ${formatDateTime(draft.starts_at)}`}
          </li>
        )}
      </ul>
    </section>
  )
}

function dateParts(iso: string): [number, number, number] {
  const { year, month, day } = vnDate(new Date(iso))
  return [year, month, day]
}

function savedPricing(target: EventPanelTarget, event?: EventDetail, layout?: SeatLayoutOverview): Pricing | undefined {
  if (!target.eventId || !event?.status || !layout || !layout.layout_type) return
  const tiers: Pricing['tiers'] = (event.price_tiers ?? event.ticket_types ?? []).map((tier, i) => ({
    id: tier.ticket_type_id ?? tier.id,
    name: tier.name,
    price: tier.price,
    color: tierColor(tier.color) ?? tierColors[i % tierColors.length],
    suggested: false,
    ruleSummary: undefined,
  }))
  const byZone = new Map(event.zone_prices?.map((zone) => [zone.zone_id, zone.ticket_type_id ?? zone.price_tier_id]))
  return {
    eventId: target.eventId,
    eventStatus: event.status,
    tiers,
    layout: {
      id: event.seat_layout_id ?? target.layout?.id ?? '',
    },
    zones: layout.zones.map((zone) => ({
      ...zone,
      enabled: !event.disabled_zone_ids?.includes(zone.id),
      suggested: false,
      tierName: byZone.get(zone.id) ? tiers.find((tier) => tier.id === byZone.get(zone.id))?.name : undefined,
    })),
  }
}

function PricingMap({
  pricing,
  preview,
  canUpdate,
}: {
  pricing: Pricing
  preview?: Extract<EventPreview, { step: 3 }>
  canUpdate: boolean
}) {
  const map = useEventMap(pricing.layout.id)
  const [viewZone, setViewZone] = useState<string>()
  const selectedCode = preview?.selectedZone ?? viewZone
  const selected = pricing.zones.find((zone) => zone.code === selectedCode)
  const select = preview?.selectZone ?? setViewZone
  const activeTier = preview?.activeTier
  const editable = preview && !preview.locked && (!preview.proposal || canUpdate)
  const assigning = editable && activeTier !== undefined
  const bindings = useMemo(() => {
    const metadata: readonly { id: string; code: string; svg_id?: string }[] = map.zones ?? pricing.zones
    return new Map(
      indexSvg(map.data?.svg ?? '').zones.flatMap(({ code }) => {
        const details = pricingZoneForMap(code, metadata)
        const zone = details && (pricing.zones.find((entry) => entry.id === details.id) ?? details)
        return zone ? [[code, zone.code] as const] : []
      }),
    )
  }, [map.data?.svg, map.zones, pricing.zones])
  const clickZone = (code: string) => {
    const canonical = bindings.get(code) ?? code
    if (assigning) preview.toggleZone(canonical)
    else select(canonical)
  }
  const tones = useMemo(() => {
    const colors: Record<string, { fill: string }> = {}
    const statuses: Record<string, 'on' | 'off' | 'missing'> = {}
    for (const [code, canonical] of bindings) {
      const zone = pricing.zones.find((entry) => entry.code === canonical)
      if (!zone) continue
      const tier = pricing.tiers.find((entry) => entry.name === zone.tierName)
      statuses[code] = !zone.enabled ? 'off' : tier ? 'on' : 'missing'
      colors[code] = {
        fill: !zone.enabled ? 'var(--vg-bg-muted)' : tier ? tier.color : 'var(--vg-bg-canvas)',
      }
    }
    return { colors, statuses }
  }, [pricing, bindings])
  return (
    <section className="space-y-3">
      {map.pending && <output>Đang tải sơ đồ…</output>}
      {(map.error || (!map.pending && !map.data)) && (
        <p role="alert" className="type-caption text-danger">
          Chưa tải được sơ đồ giá.
        </p>
      )}
      {map.data && (
        <div className="h-[min(55vh,480px)] overflow-hidden rounded-lg border border-line">
          <VenueMapView
            svg={map.data.svg}
            zonesOnly
            minimap
            focus={assigning ? undefined : [...bindings].find(([, code]) => code === selectedCode)?.[0]}
            zoneColors={tones.colors}
            zoneStatuses={tones.statuses}
            onZoneClick={clickZone}
            tooltip={(code) => {
              const zone = pricing.zones.find((entry) => entry.code === (bindings.get(code) ?? code))
              if (!zone) return null
              const tier = pricing.tiers.find((entry) => entry.name === zone.tierName)
              return [
                zone.label,
                !zone.enabled ? 'Không bán' : tier?.name || 'Chưa có hạng',
                zone.enabled && tier && eventVnd(tier.price),
                zoneCapacity(zone, map.data?.seatCounts).toLocaleString('vi-VN') + ' ghế',
              ]
                .filter(Boolean)
                .join(' · ')
            }}
          />
        </div>
      )}
      {editable && <p className="type-caption text-ink-secondary">Chọn hạng vé rồi bấm khu trên sơ đồ để đổi hạng.</p>}
      <ul aria-label="Chú giải hạng vé" className="flex flex-wrap gap-2">
        {pricing.tiers.map((tier, i) => {
          const label = (
            <>
              <span className="mr-1 inline-block size-2 rounded-full" style={{ background: tier.color }} />
              {tier.name || 'Hạng chưa đặt tên'} ·{' '}
              {pricing.zones.filter((zone) => zone.enabled && zone.tierName === tier.name).length} khu
            </>
          )
          return (
            <li key={i}>
              {editable ? (
                <Button
                  type="button"
                  size="sm"
                  variant={activeTier === i ? 'default' : 'outline'}
                  aria-pressed={activeTier === i}
                  onClick={() => preview.setActiveTier(activeTier === i ? undefined : i)}
                >
                  {label}
                </Button>
              ) : (
                <span className="inline-block rounded-pill border border-line px-2 py-1 type-caption">{label}</span>
              )}
            </li>
          )
        })}
      </ul>
      {selected &&
        preview &&
        !preview.proposal &&
        editable &&
        !assigning &&
        (selected.enabled || pricing.eventStatus === 'DRAFT') && (
          <ZoneAssignment key={selected.code} zone={selected} pricing={pricing} assign={preview.assign} />
        )}
      {preview?.proposal && preview.proposal.changed > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-line bg-canvas p-2">
          <output className="type-caption">Đã đổi {preview.proposal.changed} khu</output>
          <Button
            type="button"
            size="sm"
            disabled={preview.locked || !preview.proposal.valid || !canUpdate}
            onClick={preview.proposal.update}
          >
            Cập nhật đề xuất
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={preview.locked}
            onClick={preview.proposal.discard}
          >
            Bỏ thay đổi
          </Button>
        </div>
      )}
    </section>
  )
}
