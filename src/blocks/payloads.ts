import type { ChatBlock } from '@/features/chat/chatApi'
import { formatVnd } from '@/lib/money'
import { formatDateTime, formatEventDateTime } from '@/lib/time'

/**
 * Contract chỉ khai `payload: object` cho mọi block, nên phía web tự định nghĩa dạng payload mong đợi ở đây
 * và đọc rất lỏng (thiếu trường → bỏ qua, không văng lỗi). Khi backend chốt schema thì sửa file này.
 * Chi tiết contract/payload: xem docs/appendix/API_CONSUMPTION.md.
 */

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
export const str = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined)
export const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
export const strList = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
export const recList = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(isRecord) : [])

export function isoDate(value: unknown): string | undefined {
  const iso = str(value)
  return iso && Number.isFinite(Date.parse(iso)) ? iso : undefined
}

export function root(block: ChatBlock): Record<string, unknown> {
  return isRecord(block.payload) ? block.payload : {}
}

// ---------------------------------------------------------------- EventList
export type EventRow = {
  eventId?: string
  showtimeId?: string
  title: string
  subtitle?: string
  imageUrl?: string
  startsAt?: string
  venue?: string
  category?: string
  saleOpensAt?: string
  onSale?: boolean
  priceFrom?: number
  priceLine?: string
  recommended: boolean
}
export type EventListPayload = { events: EventRow[] }

function agentEventRow(e: Record<string, unknown>): EventRow {
  return {
    eventId: str(e.event_id),
    showtimeId: str(e.showtime_id),
    title: str(e.title) ?? 'Sự kiện',
    startsAt: isoDate(e.first_starts_at),
    venue: [str(e.venue_name), str(e.city_name)].filter(Boolean).join(' · ') || undefined,
    imageUrl: str(e.image_url),
    category: str(e.category),
    saleOpensAt: isoDate(e.sale_opens_at),
    onSale: typeof e.on_sale === 'boolean' ? e.on_sale : undefined,
    priceFrom: num(e.price_from),
    recommended: e.recommended === true,
  }
}

export function parseEventList(block: ChatBlock): EventListPayload {
  const payload = root(block)
  const items = recList(payload.items)
  if (items.length > 0) return { events: items.map(agentEventRow) }
  return {
    events: recList(payload.events).map((e): EventRow => {
      const row = agentEventRow(e)
      return {
        ...row,
        subtitle: str(e.subtitle),
        priceLine: str(e.price_line),
        onSale: row.onSale ?? e.selectable !== false,
      }
    }),
  }
}

// ---------------------------------------------------------------- SeatMap
export type SeatState = 'available' | 'held' | 'sold'
export type SeatCell = { id: string; label: string; state: SeatState; suggested: boolean; price?: number }
export type SeatMapPayload = {
  zoneLabel: string
  rowLabel?: string
  priceLabel?: string
  venueName?: string
  remainingLabel?: string
  fullMapUrl?: string
  rows: SeatCell[][]
  /** Ghế đang chọn (id). Ghế Vingo đề xuất có `suggested`. */
  selected: string[]
  hint?: string
  /** Gửi kèm khi người dùng đổi ghế, để agent biết suất/khu nào. */
  showtimeId?: string
  zoneId?: string
  quantity?: number
  eventId?: string
  startsAt?: string
  agentSeatIds?: ReadonlySet<string>
}

const naturalCompare = (a: string, b: string) => a.localeCompare(b, 'vi', { numeric: true })

function seatState(status: string | undefined): SeatState {
  const s = status?.toUpperCase()
  return s === 'HELD' ? 'held' : s === 'SOLD' || s === 'BLOCKED' ? 'sold' : 'available'
}

/**
 * Dạng agent thật: `{ showtime_id, zone_id, available_count, seats: [{ seat_id, row?, number?, price?, status? }] }`.
 * Payload không có tên khu, hàng ghế phải ghép lại từ `row`. Buyer không có `status` (chỉ ghế còn trống).
 * `suggest_seats` chỉ trả vài ghế (ít hơn `available_count`): coi đó là ghế đề xuất và chọn sẵn.
 */
function parseAgentSeatMap(p: Record<string, unknown>): SeatMapPayload {
  const seats = recList(p.seats)
  const byRow = new Map<string, SeatCell[]>()
  const prices = new Set<number>()
  let anyStatus = false
  for (const s of seats) {
    const id = str(s.seat_id)
    if (!id) continue
    const row = str(s.row) ?? ''
    const number = str(s.number) ?? num(s.number)?.toString() ?? ''
    anyStatus ||= str(s.status) !== undefined
    const price = num(s.price)
    if (price !== undefined) prices.add(price)
    const cell: SeatCell = {
      id,
      label: row && number ? `${row}-${number}` : number || row || id,
      state: seatState(str(s.status)),
      suggested: false,
      price,
    }
    byRow.set(row, [...(byRow.get(row) ?? []), cell])
  }
  const rows = [...byRow.entries()]
    .sort(([a], [b]) => naturalCompare(a, b))
    .map(([, cells]) => cells.sort((a, b) => naturalCompare(a.label, b.label)))
  const count = num(p.available_count)
  const total = rows.reduce((n, r) => n + r.length, 0)
  const suggestion = !anyStatus && count !== undefined && total > 0 && total < count
  if (suggestion) rows.forEach((r) => r.forEach((c) => (c.suggested = true)))
  return {
    zoneLabel: str(p.zone_label) ?? str(p.zone) ?? 'Khu ghế',
    priceLabel: prices.size === 1 ? formatVnd([...prices][0]) : undefined,
    remainingLabel: count === undefined ? undefined : `Còn ${count} ghế`,
    rows,
    selected: suggestion ? rows.flat().map((c) => c.id) : [],
    agentSeatIds: new Set(rows.flat().map((cell) => cell.id)),
    showtimeId: str(p.showtime_id),
    zoneId: str(p.zone_id),
    quantity: num(p.quantity),
    eventId: str(p.event_id),
    startsAt: isoDate(p.starts_at),
  }
}

export function parseSeatMap(block: ChatBlock): SeatMapPayload {
  const p = root(block)
  if (Array.isArray(p.seats)) return parseAgentSeatMap(p)
  const suggestedIds = new Set(strList(p.suggested))
  const rows = (Array.isArray(p.rows) ? p.rows : []).map((row) =>
    recList(row).map((s): SeatCell => {
      const id = str(s.id) ?? str(s.label) ?? ''
      const state = s.state === 'held' || s.state === 'sold' ? s.state : 'available'
      return { id, label: str(s.label) ?? id, state, suggested: suggestedIds.has(id) }
    }),
  )
  return {
    zoneLabel: str(p.zone_label) ?? str(p.zone) ?? 'Khu ghế',
    rowLabel: str(p.row_label),
    priceLabel: str(p.price_label),
    venueName: str(p.venue_name),
    remainingLabel: str(p.remaining_label),
    fullMapUrl: str(p.full_map_url),
    rows,
    selected: strList(p.selected).length ? strList(p.selected) : [...suggestedIds],
    hint: str(p.hint),
    showtimeId: str(p.showtime_id),
    zoneId: str(p.zone_id),
    quantity: num(p.quantity),
    eventId: str(p.event_id),
    startsAt: isoDate(p.starts_at),
  }
}

// ---------------------------------------------------------------- ConfirmAction
export type ConfirmRow = { label: string; value: string; strong: boolean }
export type ConfirmPayload = {
  version?: number
  confirmPhrase?: string
  /** `BUYER`: thao tác tạo thanh toán cần họ tên, email, SĐT người mua trước khi xác nhận. */
  form?: 'BUYER'
  actionId?: string
  /** Thao tác agent đề xuất, vd CREATE_HOLD. */
  kind?: string
  title: string
  rows: ConfirmRow[]
  confirmLabel: string
  rejectLabel: string
  /** Đơn mà thao tác này tác động tới (để panel "Đơn đang làm" cập nhật). */
  order?: OrderSummaryPayload
  /** Copilot: tên việc hiện ở panel "Việc đang làm" (mặc định dùng `title`). */
  taskTitle?: string
  /** Copilot: các dòng tóm tắt ở panel (khác với `rows` trong block). */
  summaryRows: { label: string; value: string }[]
  /** Copilot: đường dẫn màn quản trị tương ứng, chỉ nhận đường dẫn nội bộ `/admin/...`. */
  adminUrl?: string
}

/** Tên thao tác agent đề xuất (`operation`) → tiêu đề thẻ. */
const OPERATION_TITLES: Record<string, string> = {
  HOLD_SEATS: 'Giữ chỗ',
  CREATE_PAYMENT: 'Tạo thanh toán',
  CANCEL_ORDER: 'Hủy đơn đang chờ',
  RESEND_MY_TICKET: 'Gửi lại vé',
  CREATE_EVENT: 'Tạo sự kiện',
  CREATE_SHOWTIME: 'Tạo suất diễn',
  PUBLISH_EVENT: 'Công bố sự kiện',
  BLOCK_SEATS: 'Khóa ghế',
  UNBLOCK_SEATS: 'Mở khóa ghế',
  ADMIN_RESEND_TICKET: 'Gửi lại vé cho khách',
  CREATE_VENUE: 'Tạo sân',
  UPDATE_VENUE: 'Sửa sân',
  UPDATE_EVENT: 'Sửa sự kiện',
  UPDATE_SHOWTIME: 'Sửa suất diễn',
  UPDATE_PRICE_TIERS: 'Sửa hạng vé',
  ADD_TIER_PRICE: 'Thêm giá hạng vé',
  UPDATE_EVENT_PRICING: 'Lưu hạng vé & giá',
  UPDATE_ZONE_PRICES: 'Sửa giá theo khu',
  CANCEL_EVENT: 'Hủy sự kiện',
  CANCEL_SHOWTIME: 'Hủy suất diễn',
  SEAT_LAYOUT: 'Hoàn tất sơ đồ ghế',
  UPDATE_EVENT_VISIBILITY: 'Đổi hiển thị sự kiện',
  UPDATE_ZONE_SALES: 'Bật/tắt bán theo khu',
}

const isoLike = (v: string) => /^\d{4}-\d{2}-\d{2}T/.test(v)
const moneyOf = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? formatVnd(v) : undefined)

/**
 * Agent gửi tóm tắt trong `display` (khóa thay đổi theo thao tác). Chỉ lấy các khóa đã biết,
 * bỏ mọi mã/UUID thô; số tiền lấy từ agent, không tự cộng.
 */
function displayRows(display: Record<string, unknown>): ConfirmRow[] {
  const text = (v: unknown) => (typeof v === 'string' && v !== '' ? (isoLike(v) ? formatDateTime(v) : v) : undefined)
  const seats = Array.isArray(display.seats) ? strList(display.seats).join(', ') : undefined
  const total = moneyOf(display.total ?? display.total_amount)
  const zoneRows: [string, string | undefined][] = Array.isArray(display.lines)
    ? recList(display.lines).flatMap((line): [string, string | undefined][] => {
        const zone = str(line.zone)
        const quantity = num(line.quantity)
        const value = strList(line.seats).join(', ') || (quantity === undefined ? undefined : `${quantity} vé`)
        return zone ? [[zone, value]] : []
      })
    : [
        ['Khu', text(display.zone)],
        ['Ghế', seats || undefined],
        ['Số lượng', typeof display.quantity === 'number' ? String(display.quantity) : undefined],
        ['Đơn giá', moneyOf(display.unit_price)],
      ]
  const candidates: [string, string | undefined, boolean?][] = [
    // Thao tác của Admin Copilot (tạo/sửa sân, sự kiện…): agent gửi thẳng các trường trong `display`.
    ['Tên', text(display.name)],
    ['Địa chỉ', text(display.address)],
    ['Thành phố', text(display.city)],
    ['Quận/huyện', text(display.district)],
    ['Tên sự kiện', text(display.title)],
    ['Thể loại', text(display.category)],
    ['Sự kiện', text(display.event)],
    ['Suất', text(display.showtime)],
    ...zoneRows,
    ['Mã đơn', text(display.order_code)],
    ['Mã vé', text(display.ticket_code)],
    ['Giữ chỗ đến', text(display.expires_at)],
    ['Ghi chú', text(display.message)],
    ['Tổng tiền', total, true],
  ]
  return candidates.flatMap(([label, value, strong]) => (value ? [{ label, value, strong: strong === true }] : []))
}

export function parseConfirmAction(block: ChatBlock): ConfirmPayload {
  const p = root(block)
  const display = isRecord(p.display) ? p.display : {}
  const operation = str(p.kind) ?? str(p.operation)
  const rows = recList(p.rows).flatMap((r) => {
    const label = str(r.label)
    const value = str(r.value)
    return label && value ? [{ label, value, strong: r.strong === true }] : []
  })
  return {
    actionId: str(p.action_id),
    version: num(p.version),
    confirmPhrase: str(p.confirm_phrase) ?? str(display.confirm_phrase),
    form: (str(p.form) ?? str(display.form)) === 'BUYER' ? 'BUYER' : undefined,
    kind: operation,
    title:
      operation === 'UPDATE_EVENT_PRICING'
        ? OPERATION_TITLES.UPDATE_EVENT_PRICING
        : (str(p.title) ??
          str(display.title) ??
          (operation ? OPERATION_TITLES[operation] : undefined) ??
          'Cần bạn xác nhận'),
    rows: rows.length > 0 ? rows : displayRows(display),
    confirmLabel: str(p.confirm_label) ?? 'Đồng ý',
    rejectLabel: str(p.reject_label) ?? 'Từ chối',
    order: isRecord(p.order) ? parseOrderSummary({ payload: p.order }) : undefined,
    taskTitle: str(p.task_title),
    summaryRows: recList(p.summary_rows).flatMap((r) => {
      const label = str(r.label)
      const value = str(r.value)
      return label && value ? [{ label, value }] : []
    }),
    adminUrl: internalAdminPath(str(p.admin_url)),
  }
}

/** Chỉ cho điều hướng tới route admin nội bộ (chặn URL ngoài, `//host`, đường dẫn khác). */
export function internalAdminPath(url: string | undefined): string | undefined {
  return url && /^\/admin(\/|$|\?)/.test(url) && !url.startsWith('//') ? url : undefined
}

// ---------------------------------------------------------------- PaymentQR
export type PaymentQrPayload = {
  orderId?: string
  orderCode?: string
  /** Số tiền do backend trả; không tự cộng ở client. */
  totalAmount?: number
  /** Hạn thanh toán, ISO UTC. */
  expiresAt?: string
  paymentUrl?: string
  status: 'PENDING' | 'PAID' | 'EXPIRED' | 'FAILED'
}

export function parsePaymentQr(block: ChatBlock): PaymentQrPayload {
  const p = root(block)
  const s = str(p.status)
  return {
    orderId: str(p.order_id),
    orderCode: str(p.order_code),
    totalAmount: num(p.total_amount),
    expiresAt: str(p.expires_at),
    paymentUrl: str(p.payment_url),
    status: s === 'PAID' || s === 'EXPIRED' || s === 'FAILED' ? s : 'PENDING',
  }
}

// ---------------------------------------------------------------- Ticket
export type TicketPayload = {
  ticketCode?: string
  orderCode?: string
  eventTitle: string
  dateLabel?: string
  timeLabel?: string
  zone?: string
  seat?: string
  qrImage?: string
  emailMasked?: string
  status: 'ISSUED' | 'USED' | 'VOID'
}

export function parseTicket(block: ChatBlock): TicketPayload {
  const p = root(block)
  const s = str(p.status)
  return {
    ticketCode: str(p.ticket_code),
    orderCode: str(p.order_code),
    eventTitle: str(p.event_title) ?? 'Vé điện tử',
    dateLabel: str(p.date_label),
    timeLabel: str(p.time_label),
    zone: str(p.zone),
    seat: str(p.seat),
    qrImage: str(p.qr_image),
    emailMasked: str(p.email_masked),
    status: s === 'USED' || s === 'VOID' ? s : 'ISSUED',
  }
}

// ---------------------------------------------------------------- OrderSummary
export type OrderSummaryPayload = {
  orderId?: string
  orderCode?: string
  eventTitle?: string
  subtitle?: string
  imageUrl?: string
  lines: { zone: string; seats: string[]; quantity: number }[]
  zone?: string
  seats: string[]
  /** Tổng số vé trên các dòng đơn (agent thật); dùng khi khu đứng không có ghế cụ thể. */
  quantity?: number
  totalAmount?: number
  status: 'DRAFT' | 'AWAITING' | 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED'
  expiresAt?: string
  /** Đường dẫn nội bộ tới sơ đồ đầy đủ (trang Tự đặt), vd /events/…/seats. */
  fullMapUrl?: string
}

export function parseOrderSummary(block: ChatBlock): OrderSummaryPayload {
  const p = root(block)
  const s = str(p.status)
  const known = ['AWAITING', 'PENDING', 'PAID', 'EXPIRED', 'CANCELLED'] as const
  // Dạng agent thật: `{ code, starts_at, items: [{ zone, row?, number?, price, quantity }] }`.
  const items = recList(p.items)
  const byZone = new Map<string, OrderSummaryPayload['lines'][number]>()
  const lineSeats: string[] = []
  let quantity = 0
  for (const item of items) {
    const row = str(item.row)
    const number = str(item.number) ?? num(item.number)?.toString()
    const seat = row && number ? `${row}-${number}` : number
    const count = num(item.quantity) ?? 1
    quantity += count
    if (seat) lineSeats.push(seat)
    const zone = str(item.zone) ?? str(p.zone)
    if (!zone) continue
    const line = byZone.get(zone) ?? { zone, seats: [], quantity: 0 }
    if (seat) line.seats.push(seat)
    line.quantity += count
    byZone.set(zone, line)
  }
  const startsAt = str(p.starts_at)
  return {
    orderId: str(p.order_id),
    orderCode: str(p.order_code) ?? str(p.code),
    eventTitle: str(p.event_title),
    subtitle: str(p.subtitle) ?? (startsAt ? formatEventDateTime(startsAt) : undefined),
    imageUrl: str(p.image_url),
    zone: str(p.zone) ?? str(items[0]?.zone),
    seats: strList(p.seats).length > 0 ? strList(p.seats) : lineSeats,
    lines: [...byZone.values()],
    quantity: items.length ? quantity : undefined,
    totalAmount: num(p.total_amount),
    status: known.find((k) => k === s) ?? 'DRAFT',
    expiresAt: str(p.expires_at),
    fullMapUrl: str(p.full_map_url),
  }
}
