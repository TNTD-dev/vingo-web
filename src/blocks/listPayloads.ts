import type { ChatBlock } from '@/features/chat/chatApi'

import { isoDate, num, recList, root, str } from '@/blocks/payloads'

/**
 * Payload thật của agent cho 5 block danh sách (nguồn: vingo-agent `schemas/blocks.py`).
 * Đọc lỏng như `payloads.ts`: thiếu trường thì bỏ qua, không văng lỗi.
 */

// ---------------------------------------------------------------- ShowtimeList
export type ShowtimeRow = {
  showtimeId?: string
  startsAt?: string
  venueName?: string
  status: string
  soldOut: boolean
  saleOpensAt?: string
}

export function parseShowtimeList(block: ChatBlock): {
  items: ShowtimeRow[]
  eventTitle?: string
  imageUrl?: string
  venueName?: string
} {
  const payload = root(block)
  const items = recList(payload.items).map((e): ShowtimeRow => ({
    showtimeId: str(e.showtime_id),
    startsAt: isoDate(e.starts_at),
    venueName: str(e.venue_name),
    status: str(e.status) ?? '',
    soldOut: e.sold_out === true,
    saleOpensAt: isoDate(e.sale_opens_at),
  }))
  return {
    items,
    eventTitle: str(payload.event_title),
    imageUrl: str(payload.image_url),
    venueName: str(payload.venue_name) ?? items.find((item) => item.venueName)?.venueName,
  }
}

// ---------------------------------------------------------------- ZoneAvailability
export type ZoneRow = {
  zoneId?: string
  name: string
  seating?: 'STANDING' | 'SEATED'
  price?: number
  seatsLeft: number
}

export function parseZoneAvailability(block: ChatBlock): { showtimeId?: string; zones: ZoneRow[] } {
  const r = root(block)
  const zones = recList(r.zones).map((z): ZoneRow => ({
    zoneId: str(z.zone_id),
    name: str(z.name) ?? 'Khu',
    seating: z.seating === 'STANDING' || z.seating === 'SEATED' ? z.seating : undefined,
    price: num(z.price),
    seatsLeft: Math.max(0, num(z.seats_left) ?? 0),
  }))
  return { showtimeId: str(r.showtime_id), zones }
}

// ---------------------------------------------------------------- PaymentStatus
export type PaymentStatusPayload = { orderId?: string; status: string; amount?: number; expiresAt?: string }

export function parsePaymentStatus(block: ChatBlock): PaymentStatusPayload {
  const r = root(block)
  return { orderId: str(r.order_id), status: str(r.status) ?? '', amount: num(r.amount), expiresAt: str(r.expires_at) }
}

// ---------------------------------------------------------------- TicketList
export type TicketRow = {
  ticketId?: string
  code?: string
  status: string
  eventTitle: string
  startsAt?: string
  zone?: string
  row?: string
  number?: string
}

export function parseTicketList(block: ChatBlock): { items: TicketRow[] } {
  const items = recList(root(block).items).map((t): TicketRow => ({
    ticketId: str(t.ticket_id),
    code: str(t.code),
    status: str(t.status) ?? '',
    eventTitle: str(t.event_title) ?? 'Sự kiện',
    startsAt: str(t.starts_at),
    zone: str(t.zone),
    row: str(t.row),
    number: str(t.number),
  }))
  return { items }
}

// ---------------------------------------------------------------- ActionResult
export type ActionResultPayload = { status: string; code?: string; message?: string }

export function parseActionResult(block: ChatBlock): ActionResultPayload {
  const r = root(block)
  return { status: str(r.status) ?? '', code: str(r.code), message: str(r.message) }
}

// ---------------------------------------------------------------- AdminTable
export type AdminTablePayload = { kind?: string; columns: string[]; rows: unknown[][] }

export function parseAdminTable(block: ChatBlock): AdminTablePayload {
  const r = root(block)
  const columns = Array.isArray(r.columns) ? r.columns.filter((c): c is string => typeof c === 'string') : []
  const rows = Array.isArray(r.rows) ? r.rows.filter((row): row is unknown[] => Array.isArray(row)) : []
  return { kind: str(r.kind), columns, rows }
}
