import { http, HttpResponse } from 'msw'
import { API_BASE } from '@/api/config'
import type {
  EventCreateInput,
  EventInput,
  PriceTierInput,
  ShowtimeInput,
  VenueCreateInput,
  VenueInput,
  ZonePriceInput,
  ZoneSalesInput,
  BlockSeatsBody,
  UnblockSeatsBody,
} from '@/api/generated/model'
import { csvText } from '@/design/admin/data'
import { audit, events, findShow, layouts, mapOf, page, statusOverrides, venues, zonePrices } from './adminStore'

const root = `*${API_BASE}`
export const problem = (status = 404, code = 'NOT_FOUND') =>
  HttpResponse.json({ status, code, title: code }, { status })
const done = () => new HttpResponse(null, { status: 204 })
export const adminCatalogHandlers = [
  http.get(`${root}/admin/venues`, ({ request }) => HttpResponse.json(page(venues, new URL(request.url)))),
  http.post(`${root}/admin/venues`, async ({ request }) => {
    const d = (await request.json()) as VenueCreateInput
    const v = { ...d, id: crypto.randomUUID() }
    venues.unshift(v)
    return HttpResponse.json(v, { status: 201 })
  }),
  http.patch(`${root}/admin/venues/:id`, async ({ params, request }) => {
    const v = venues.find((v) => v.id === params.id)
    if (!v) return problem()
    Object.assign(v, (await request.json()) as VenueInput)
    return HttpResponse.json(v)
  }),
  http.delete(`${root}/admin/venues/:id`, ({ params }) => {
    const i = venues.findIndex((v) => v.id === params.id)
    if (i < 0) return problem()
    if (events.some((e) => e.showtimes?.some((s) => s.venue?.id === params.id))) return problem(409, 'VENUE_IN_USE')
    venues.splice(i, 1)
    return done()
  }),
  http.get(`${root}/admin/venues/:id/seat-layouts`, ({ params, request }) => {
    const url = new URL(request.url)
    return HttpResponse.json(
      page(
        [...layouts.values()]
          .map((l) => l.overview)
          .filter(
            (l) =>
              l.venue_id === params.id &&
              (!url.searchParams.get('layout_type') || l.layout_type === url.searchParams.get('layout_type')),
          )
          .reverse(),
        url,
      ),
    )
  }),
  http.get(`${root}/admin/seat-layouts/:id`, ({ params }) => {
    const l = layouts.get(String(params.id))
    return l ? HttpResponse.json(l.overview) : problem()
  }),
  http.patch(`${root}/admin/seat-layouts/:id`, async ({ params, request }) => {
    const l = layouts.get(String(params.id))
    if (!l) return problem()
    const d = (await request.json()) as { name: string }
    l.overview.name = d.name
    return HttpResponse.json(l.overview)
  }),
  http.get(`${root}/admin/seat-layouts/:id/svg`, ({ params }) => {
    const l = layouts.get(String(params.id))
    return l ? new HttpResponse(l.svg, { headers: { 'Content-Type': 'image/svg+xml' } }) : problem()
  }),
  http.get(`${root}/admin/seat-layouts/:id/zones/:zone`, ({ params }) => {
    const z = layouts.get(String(params.id))?.zones.find((z) => z.id === params.zone)
    return z ? HttpResponse.json(z) : problem()
  }),
  http.get(`${root}/admin/seat-layouts/:id/zones.csv`, ({ params }) => {
    const l = layouts.get(String(params.id))
    return l
      ? new HttpResponse(
          csvText([
            ['zone_code', 'label', 'stand_code', 'level', 'kind', 'capacity', 'svg_id'],
            ...l.zones.map((z) => [z.code, z.label, z.stand_code, z.level, z.kind, z.capacity, z.svg_id]),
          ]),
          { headers: { 'Content-Type': 'text/csv' } },
        )
      : problem()
  }),
  http.get(`${root}/admin/seat-layouts/:id/seats.csv`, ({ params }) => {
    const l = layouts.get(String(params.id))
    return l
      ? new HttpResponse(
          csvText([
            ['zone_code', 'row', 'number', 'x', 'y'],
            ...l.zones.flatMap(
              (z) => z.rows?.flatMap((r) => r.seats.map((s) => [z.code, r.row_label, s.number, s.x, s.y])) ?? [],
            ),
          ]),
          { headers: { 'Content-Type': 'text/csv' } },
        )
      : problem()
  }),
  http.get(`${root}/admin/events`, ({ request }) => {
    const u = new URL(request.url),
      q = u.searchParams.get('q')?.toLowerCase(),
      status = u.searchParams.get('status')
    return HttpResponse.json(
      page(
        events
          .filter((e) => (!q || e.title?.toLowerCase().includes(q)) && (!status || e.status === status))
          .map((e) => ({ ...e, created_at: '2026-10-01T00:00:00Z', updated_at: '2026-11-13T02:00:00Z' })),
        u,
      ),
    )
  }),
  http.post(`${root}/admin/events`, async ({ request }) => {
    const d = (await request.json()) as EventCreateInput
    const e = { ...d, id: crypto.randomUUID(), status: 'DRAFT' as const, price_tiers: [], showtimes: [] }
    events.unshift(e)
    return HttpResponse.json(e, { status: 201 })
  }),
  http.get(`${root}/admin/events/:id`, ({ params }) => {
    const e = events.find((e) => e.id === params.id)
    return e ? HttpResponse.json(e) : problem()
  }),
  http.patch(`${root}/admin/events/:id`, async ({ params, request }) => {
    const e = events.find((e) => e.id === params.id)
    if (!e) return problem()
    Object.assign(e, (await request.json()) as EventInput)
    return HttpResponse.json(e)
  }),
  http.put(`${root}/admin/events/:id/price-tiers`, async ({ params, request }) => {
    const e = events.find((e) => e.id === params.id)
    if (!e) return problem()
    const data = (await request.json()) as PriceTierInput[]
    e.price_tiers = data.map((t) => ({
      ...t,
      id: t.id ?? e.price_tiers?.find((old) => old.name === t.name)?.id ?? crypto.randomUUID(),
    }))
    return done()
  }),
  http.put(`${root}/admin/events/:id/zone-prices`, async ({ params, request }) => {
    const e = events.find((e) => e.id === params.id)
    if (!e) return problem()
    const d = (await request.json()) as ZonePriceInput[]
    const disabled = new Set(e.disabled_zone_ids ?? [])
    const submittedIds = new Set(d.map((z) => z.zone_id))
    const preserved = (e.zone_prices ?? []).filter((z) => disabled.has(z.zone_id) && !submittedIds.has(z.zone_id))
    e.zone_prices = [...d, ...preserved]
    zonePrices.set(
      String(params.id),
      new Map(e.zone_prices.flatMap((z) => (z.price_tier_id ? [[z.zone_id, z.price_tier_id] as const] : []))),
    )
    return HttpResponse.json({
      event_id: e.id,
      total_sku_count: e.zone_prices.length,
      seated_sku_count: e.zone_prices.length,
      standing_sku_count: 0,
      zones: [],
    })
  }),
  http.patch(`${root}/admin/events/:id/zones/sales`, async ({ params, request }) => {
    const e = events.find((e) => e.id === params.id)
    if (!e) return problem()
    if (e.status !== 'DRAFT') return problem(409, 'EVENT_LOCKED')
    const body = (await request.json()) as ZoneSalesInput
    if (!body.zone_ids?.length || new Set(body.zone_ids).size !== body.zone_ids.length) {
      return problem(400, 'VALIDATION_ERROR')
    }
    const layout = e.seat_layout_id ? layouts.get(e.seat_layout_id) : undefined
    const validIds = new Set(layout?.overview.zones.map((z) => z.id) ?? [])
    if (!layout || body.zone_ids.some((id) => !validIds.has(id))) {
      return problem(400, 'VALIDATION_ERROR')
    }
    const current = new Set(e.disabled_zone_ids ?? [])
    for (const id of body.zone_ids) {
      if (body.sales_enabled) current.delete(id)
      else current.add(id)
    }
    e.disabled_zone_ids = [...current]
    return HttpResponse.json(e)
  }),
  http.post(`${root}/admin/events/:id/publish`, ({ params }) => {
    const e = events.find((e) => e.id === params.id)
    if (!e) return problem()
    if (!e.showtimes?.length || !e.price_tiers?.length) return problem(409, 'EVENT_NOT_READY')
    e.status = 'PUBLISHED'
    e.showtimes.forEach((show) => {
      if (show.status === 'DRAFT') show.status = 'SCHEDULED'
    })
    return HttpResponse.json(e)
  }),
  http.post(`${root}/admin/events/:id/cancel`, async ({ params, request }) => {
    const e = events.find((e) => e.id === params.id)
    if (!e) return problem()
    const d = (await request.json()) as { reason: string }
    const before = e.status
    e.status = 'CANCELLED'
    e.showtimes?.forEach((s) => {
      s.status = 'CANCELLED'
    })
    audit('CANCEL_EVENT', 'event', e.id!, d.reason, { status: before }, { status: e.status })
    return done()
  }),
  http.post(`${root}/admin/events/:id/showtimes`, async ({ params, request }) => {
    const e = events.find((e) => e.id === params.id)
    if (!e) return problem()
    const d = (await request.json()) as ShowtimeInput
    if (
      (e.seat_layout_id && d.seat_layout_id !== e.seat_layout_id) ||
      (e.category === 'FOOTBALL' && e.showtimes?.some((s) => s.status !== 'CANCELLED'))
    )
      return problem(400, 'VALIDATION_ERROR')
    const s = {
      ...d,
      id: crypto.randomUUID(),
      event_id: e.id,
      venue: venues.find((item) => item.id === layouts.get(d.seat_layout_id!)?.overview.venue_id),
      status: e.status === 'DRAFT' ? ('DRAFT' as const) : ('SCHEDULED' as const),
    }
    e.showtimes ??= []
    e.showtimes.push(s)
    return HttpResponse.json(s, { status: 201 })
  }),
  http.patch(`${root}/admin/showtimes/:id`, async ({ params, request }) => {
    const s = findShow(String(params.id))
    if (!s) return problem()
    Object.assign(s, (await request.json()) as ShowtimeInput)
    return HttpResponse.json(s)
  }),
  http.post(`${root}/admin/showtimes/:id/cancel`, async ({ params, request }) => {
    const s = findShow(String(params.id))
    if (!s) return problem()
    const d = (await request.json()) as { reason: string }
    const before = s.status
    s.status = 'CANCELLED'
    audit('CANCEL_SHOWTIME', 'showtime', s.id!, d.reason, { status: before }, { status: s.status })
    return done()
  }),
  http.get(`${root}/showtimes/:id/seatmap`, ({ params, request }) => {
    if (!location.pathname.startsWith('/admin')) return
    const data = mapOf(String(params.id))
    if (!data) return problem()
    const zone = new URL(request.url).searchParams.get('zone_id')
    if (zone) data.zones = data.zones?.filter((z) => z.zone_id === zone)
    return HttpResponse.json(data)
  }),
  http.post(`${root}/admin/showtimes/:id/seats/block`, async ({ params, request }) => {
    const id = String(params.id),
      data = (await request.json()) as BlockSeatsBody,
      map = mapOf(id)
    if (!map) return problem()
    const seats = map.zones?.flatMap((z) => z.seats ?? []) ?? []
    if (
      !data.seat_ids.length ||
      data.seat_ids.some((id) => seats.find((s) => s.seat_id === id)?.status !== 'AVAILABLE')
    )
      return problem(409, 'SEAT_TAKEN')
    const state = statusOverrides.get(id) ?? new Map()
    data.seat_ids.forEach((id) => state.set(id, 'BLOCKED'))
    statusOverrides.set(id, state)
    audit('BLOCK_SEATS', 'showtime', id, data.reason, { count: 0 }, { count: data.seat_ids.length })
    return done()
  }),
  http.post(`${root}/admin/showtimes/:id/seats/unblock`, async ({ params, request }) => {
    const id = String(params.id),
      data = (await request.json()) as UnblockSeatsBody,
      map = mapOf(id)
    if (!map) return problem()
    const seats = map.zones?.flatMap((z) => z.seats ?? []) ?? []
    if (!data.seat_ids.length || data.seat_ids.some((id) => seats.find((s) => s.seat_id === id)?.status !== 'BLOCKED'))
      return problem(409, 'SEAT_TAKEN')
    const state = statusOverrides.get(id) ?? new Map()
    data.seat_ids.forEach((id) => state.set(id, 'AVAILABLE'))
    statusOverrides.set(id, state)
    return done()
  }),
]
