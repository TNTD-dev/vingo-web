import type { ChatBlock } from '@/features/chat/chatApi'
import { isRecord, isoDate, recList, root, str } from '@/blocks/payloads'

export type Category = 'FOOTBALL' | 'CONCERT'
const category = (value: unknown): Category | undefined =>
  value === 'FOOTBALL' || value === 'CONCERT' ? value : undefined
const status = (value: unknown) =>
  value === 'DRAFT' || value === 'PUBLISHED' || value === 'CANCELLED' ? value : undefined
const timestamp = (value: unknown) =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
    ? isoDate(value)
    : undefined
const integer = (value: unknown) => (typeof value === 'number' && Number.isSafeInteger(value) ? value : undefined)
export const tierColors = ['#E4572E', '#F2B134', '#4EA8DE', '#7BC67E', '#9B6BDF', '#2BB0A8'] as const
export const pricingPalette = [...tierColors, '#E66E9D', '#536DFE', '#687B8F']
export const tierColor = (value: unknown) =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : undefined

export type EventDraft = {
  category: Category
  title: string
  description: string | null
  home_team: string | null
  away_team: string | null
  league: string | null
  round: string | null
  seat_layout_id: string
  max_tickets_per_order: number
  poster_mobile_url: string | null
  poster_desktop_url: string | null
}
export const timeKeys = ['sale_opens_at', 'sale_closes_at', 'starts_at', 'ends_at'] as const
export type ShowtimeDraft = { event_id: string } & Record<(typeof timeKeys)[number], string>
export type PricingDraft = {
  event_id: string
  tiers: { price_tier_id?: string; name: string; price: number; color?: string }[]
  zones: { zone_id: string; tier_name: string | null }[]
}
export type EventSubmission =
  { event_draft: EventDraft } | { showtime_draft: ShowtimeDraft } | { pricing_draft: PricingDraft }

export type EventLayout = {
  id: string
  type: Category
  name: string
  venue: string
  venueId?: string
  zoneCount?: number
}
function layout(value: unknown): EventLayout | undefined {
  if (!isRecord(value)) return
  const id = str(value.layout_id),
    type = category(value.layout_type)
  const name = str(value.layout_name),
    venue = str(value.venue_name)
  if (!id || !type || !name || !venue) return
  return { id, type, name, venue, venueId: str(value.venue_id), zoneCount: integer(value.zone_count) }
}

export function readEventForm(block: ChatBlock) {
  const p = root(block)
  const f = isRecord(p.prefill) ? p.prefill : {}
  const limit = integer(f.max_tickets_per_order)
  const layoutId = str(f.seat_layout_id)
  const seatLayout = layout(p.layout)
  return {
    layout: !layoutId || layoutId === seatLayout?.id ? seatLayout : undefined,
    prefill: {
      category: category(f.category),
      title: str(f.title),
      home_team: str(f.home_team),
      away_team: str(f.away_team),
      league: str(f.league),
      round: str(f.round),
      max_tickets_per_order: limit !== undefined && limit >= 1 && limit <= 20 ? limit : undefined,
    },
  }
}

export function readShowtimeForm(block: ChatBlock) {
  const p = root(block)
  const eventId = str(p.event_id),
    eventStatus = status(p.event_status),
    seatLayout = layout(p.layout)
  if (!eventId || !eventStatus || !seatLayout) return
  const f = isRecord(p.prefill) ? p.prefill : {}
  return {
    eventId,
    eventStatus,
    layout: seatLayout,
    title: str(p.event_title),
    prefill: {
      sale_opens_at: timestamp(f.sale_opens_at),
      sale_closes_at: timestamp(f.sale_closes_at),
      starts_at: timestamp(f.starts_at),
      ends_at: timestamp(f.ends_at),
    },
    showtimes: recList(p.showtimes).flatMap((s) => {
      const id = str(s.showtime_id),
        startsAt = timestamp(s.starts_at)
      return id && startsAt ? [{ id, startsAt, status: str(s.status) }] : []
    }),
  }
}

export function readPricingForm(block: ChatBlock) {
  const p = root(block)
  const eventId = str(p.event_id),
    eventStatus = status(p.event_status),
    seatLayout = layout(p.layout)
  if (!eventId || !eventStatus || !seatLayout || !Array.isArray(p.tiers) || !Array.isArray(p.zones)) return
  const tiers = recList(p.tiers).flatMap((tier, index) => {
    const name = str(tier.name),
      price = integer(tier.price)
    if (!name?.trim() || price === undefined || (tier.price_tier_id !== null && !str(tier.price_tier_id))) return []
    return [
      {
        id: str(tier.price_tier_id),
        name,
        price,
        color: tierColor(tier.color) ?? tierColors[index % tierColors.length],
        suggested: tier.suggested === true,
        ruleSummary: str(tier.rule_summary),
      },
    ]
  })
  const zones = recList(p.zones).flatMap((zone) => {
    const id = str(zone.zone_id),
      code = str(zone.code),
      label = str(zone.label)
    const kind = zone.kind
    const capacity = integer(zone.capacity)
    if (
      !id ||
      !code ||
      !label ||
      (kind !== 'SEATED' && kind !== 'STANDING') ||
      typeof zone.sales_enabled !== 'boolean' ||
      (zone.tier_name !== null && !str(zone.tier_name)) ||
      (kind === 'STANDING' && (capacity === undefined || capacity < 0))
    )
      return []
    return [
      {
        id,
        code,
        label,
        kind,
        capacity,
        tierName: str(zone.tier_name),
        enabled: zone.sales_enabled,
        suggested: zone.suggested === true,
      },
    ]
  })
  if (
    tiers.length !== p.tiers.length ||
    zones.length !== p.zones.length ||
    new Set(zones.map((zone) => zone.id)).size !== zones.length ||
    new Set(zones.map((zone) => zone.code)).size !== zones.length
  )
    return
  return { eventId, eventStatus, layout: seatLayout, tiers, zones }
}

export function readChecks(value: unknown) {
  return recList(value).flatMap((entry) => {
    const { key, state } = entry
    const label = str(entry.label),
      detail = str(entry.detail)
    if (
      (key !== 'SHOWTIMES' && key !== 'ZONES_ENABLED' && key !== 'PRICES' && key !== 'POSTER') ||
      (state !== 'PASS' && state !== 'WARN' && state !== 'FAIL') ||
      !label ||
      !detail
    )
      return []
    return [{ key, state, label, detail }]
  })
}

export function eventOperation(block: ChatBlock) {
  const p = root(block)
  const display = isRecord(p.display) ? p.display : {}
  const result = isRecord(p.result) ? p.result : {}
  const operation = str(p.operation) ?? str(p.kind)
  const eventId =
    str(p.event_id) ??
    str(display.event_id) ??
    str(result.event_id) ??
    (operation === 'CREATE_EVENT' || operation === 'PUBLISH_EVENT' ? str(result.id) : undefined)
  return { operation, eventId, title: str(display.title) ?? str(p.event_title) ?? str(p.title), display }
}

export function readPricingProposal(block: ChatBlock) {
  const { operation, display, eventId: displayedId } = eventOperation(block)
  if (block.type !== 'ConfirmAction' || operation !== 'UPDATE_EVENT_PRICING' || !isRecord(display.pricing)) return
  const raw = display.pricing
  const eventId = str(raw.event_id) ?? displayedId
  const layoutId = str(raw.layout_id)
  if (!eventId || !layoutId || !Array.isArray(raw.tiers) || !Array.isArray(raw.zones)) return
  const tierChanges = recList(display.changes).find((change) => change.field === 'price_tiers')
  const changedTierIds = new Map(recList(tierChanges?.after).map((tier) => [str(tier.name), str(tier.id)]))
  const tiers = recList(raw.tiers).flatMap((tier, index) => {
    const name = str(tier.name)
    const price = integer(tier.price)
    if (!name?.trim() || price === undefined || price <= 0) return []
    return [
      {
        id: str(tier.price_tier_id) ?? str(tier.id) ?? changedTierIds.get(name),
        name,
        price,
        color: tierColor(tier.color) ?? tierColors[index % tierColors.length],
        suggested: false,
        ruleSummary: undefined,
      },
    ]
  })
  const zones = recList(raw.zones).flatMap((zone) => {
    const id = str(zone.zone_id)
    const code = str(zone.code)
    if (!id || !code) return []
    return [
      {
        id,
        code,
        label: str(zone.label) ?? code,
        kind: zone.kind === 'STANDING' ? ('STANDING' as const) : ('SEATED' as const),
        capacity: integer(zone.capacity),
        enabled: typeof zone.sales_enabled === 'boolean' ? zone.sales_enabled : zone.tier_name !== null,
        tierName: str(zone.tier_name),
        suggested: false,
      },
    ]
  })
  if (
    tiers.length !== raw.tiers.length ||
    zones.length !== raw.zones.length ||
    new Set(zones.map(({ id }) => id)).size !== zones.length ||
    new Set(zones.map(({ code }) => code)).size !== zones.length
  )
    return
  return { eventId, layout: { id: layoutId }, tiers, zones }
}

export function readPricingSummary(block: ChatBlock, proposal = readPricingProposal(block)) {
  const { display } = eventOperation(block)
  const summary = recList(isRecord(display.summary) ? display.summary.tiers : display.summary)
  const entries = summary.length ? summary : (proposal?.tiers ?? [])
  return entries.flatMap((entry, index) => {
    const name = str(entry.name)
    const price = integer(entry.price)
    if (!name || price === undefined) return []
    const counts = summary[index]
    return [
      {
        name,
        price,
        color:
          tierColor(entry.color) ??
          proposal?.tiers.find((tier) => tier.name === name)?.color ??
          tierColors[index % tierColors.length],
        zoneCount:
          integer(counts?.zone_count) ??
          proposal?.zones.filter((zone) => zone.enabled && zone.tierName === name).length,
        seatCount: integer(counts?.seat_count),
      },
    ]
  })
}
