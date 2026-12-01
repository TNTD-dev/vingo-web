import type { MascotState } from '@/design/brand'

import { blockView, parseReviewTable, parseSeatLock } from '@/blocks/adminPayloads'
import { parseConfirmAction, parseEventList, parseSeatMap, root, str } from '@/blocks/payloads'

import type { ActionState, ChatItem, ChatState } from './chatReducer'

type AssistantItem = Extract<ChatItem, { kind: 'assistant' }>

/** Một dòng "tool đã chạy" hiện trước câu trả lời của agent (Figma AgentStep, dạng gọn). */
export type StepLine = { key: string; label: string; detail?: string }

/**
 * Dựng các dòng tool từ block đã nhận. Contract chưa có sự kiện riêng cho bước tool,
 * nên suy ra từ loại block: danh sách sự kiện → SEARCH_EVENTS, sơ đồ ghế → GET_SEATMAP,
 * thanh toán VNPay → CREATE_PAYMENT, ConfirmAction đã đồng ý → tên thao tác (vd CREATE_HOLD).
 */
export function stepLines(item: AssistantItem, actions: Record<string, ActionState>): StepLine[] {
  const lines: StepLine[] = []
  item.blocks.forEach((b, i) => {
    const key = `${item.id}:${b.id ?? i}`
    const view = blockView(b)
    if (view === 'review_table') {
      lines.push({ key, label: 'LIST_ORDERS', detail: `${parseReviewTable(b).orders.length} ĐƠN` })
    } else if (view === 'showtime_form') {
      lines.push({ key, label: 'GET_EVENT', detail: str(root(b).source) })
    } else if (view === 'seat_lock') {
      lines.push({ key, label: 'GET_SEATMAP', detail: parseSeatLock(b, parseSeatMap(b).rows).header })
    } else if (b.type === 'StatCards') {
      // Chart đi kèm StatCards trong cùng tin chỉ là phần trình bày của cùng một lần get_metrics.
      lines.push({ key, label: 'GET_METRICS', detail: str(root(b).source) })
    } else if (b.type === 'EventList') {
      const n = parseEventList(b).events.length
      lines.push({ key, label: 'SEARCH_EVENTS', detail: `${n} KẾT QUẢ` })
    } else if (b.type === 'SeatMap') {
      lines.push({ key, label: 'GET_SEATMAP', detail: parseSeatMap(b).zoneLabel })
    } else if (b.type === 'PaymentQR') {
      lines.push({ key, label: 'CREATE_PAYMENT', detail: 'VNPAY' })
    } else if (b.type === 'ConfirmAction') {
      const c = parseConfirmAction(b)
      if (c.actionId && actions[c.actionId] === 'confirmed') {
        lines.push({ key, label: c.kind ?? 'ACTION', detail: 'OK' })
      }
    }
  })
  return lines
}

const FRIENDLY_LABELS: Record<string, string> = {
  SEARCH_EVENTS: 'Đã tìm sự kiện',
  GET_EVENT: 'Đã xem thông tin sự kiện',
  GET_SEATMAP: 'Đã mở sơ đồ ghế',
  CREATE_HOLD: 'Đã giữ ghế',
  CREATE_PAYMENT: 'Đã tạo link thanh toán',
  LIST_ORDERS: 'Đã xem đơn hàng',
  GET_METRICS: 'Đã xem số liệu',
}

/** Bản tiếng Việt cho người mua: bỏ tên tool nội bộ (Admin Copilot vẫn hiện nguyên mã). */
export function friendlyStep(line: StepLine): StepLine {
  const detail = line.detail?.replace('KẾT QUẢ', 'kết quả').replace('ĐƠN', 'đơn').replace('VNPAY', 'VNPay')
  return { ...line, label: FRIENDLY_LABELS[line.label] ?? 'Đã thực hiện', detail: detail === 'OK' ? undefined : detail }
}

/**
 * Gợi ý bước kế tiếp cho buyer, suy ra từ block cuối của tin Vingo (agent chưa gửi quick_replies trong luồng V2.3).
 * Mỗi gợi ý là câu người dùng sẽ gửi nguyên văn cho agent, nên viết như lời người mua nói.
 */
export function nextStepSuggestions(item: AssistantItem, pendingConfirm: boolean, paid: boolean): string[] {
  if (item.quickReplies?.length) return item.quickReplies
  if (pendingConfirm) return []
  if (paid) return ['Vé của tôi ở đâu?', 'Tìm thêm sự kiện khác']
  const types = item.blocks.map((b) => b.type)
  const lastType = types.at(-1)
  switch (lastType) {
    case 'EventList':
      return ['Xem các suất của sự kiện này', 'Sự kiện nào rẻ nhất?']
    case 'ShowtimeList':
      return ['Khu nào còn chỗ?', 'Khu nào rẻ nhất?']
    case 'ZoneAvailability':
      return ['Chọn 2 ghế liền nhau', 'Khu nào còn nhiều chỗ nhất?']
    case 'SeatMap':
      return ['Gợi ý ghế liền nhau', 'Đổi sang khu khác']
    case 'PaymentQR':
      return ['Đơn của tôi đã thanh toán chưa?']
    case 'TicketList':
    case 'Ticket':
      return ['Vé của tôi vào cổng nào?', 'Tìm thêm sự kiện khác']
    default:
      return []
  }
}

/** Block ConfirmAction đang chờ người dùng quyết định (mới nhất). */
export function pendingConfirmId(state: ChatState): string | undefined {
  for (let i = state.items.length - 1; i >= 0; i--) {
    const it = state.items[i]
    if (it?.kind !== 'assistant') continue
    for (let j = it.blocks.length - 1; j >= 0; j--) {
      const b = it.blocks[j]
      if (b?.type !== 'ConfirmAction') continue
      const id = parseConfirmAction(b).actionId
      const st = id ? state.actions[id] : undefined
      if (id && (st === undefined || st === 'failed')) return id
    }
  }
  return undefined
}

export type MascotView = { state: MascotState; bubble?: string }

/** Chọn trạng thái mascot theo bước agent (Figma page 07). */
export function mascotView(state: ChatState, opts: { typing: boolean; handoff?: boolean }): MascotView {
  if (state.error) return { state: 'sorry', bubble: 'Xin lỗi, mình gặp trục trặc' }
  const last = state.orderEvents.at(-1)
  if (last?.type === 'ticket.issued' || last?.type === 'order.paid') {
    return { state: 'celebrate', bubble: 'Có vé rồi! 🎉' }
  }
  if (pendingConfirmId(state)) return { state: 'asking', bubble: 'Bạn đồng ý không?' }
  const lastAssistant = [...state.items].reverse().find((i): i is AssistantItem => i.kind === 'assistant')
  if (state.awaiting) {
    const hasContent =
      !!lastAssistant && !lastAssistant.done && (lastAssistant.text !== '' || lastAssistant.blocks.length > 0)
    return hasContent ? { state: 'working' } : { state: 'thinking', bubble: 'Để mình tìm xem…' }
  }
  if (lastAssistant?.blocks.some((b) => b.type === 'PaymentQR')) {
    return { state: 'working', bubble: 'Chờ bạn thanh toán VNPay nha' }
  }
  if (opts.typing) return { state: 'listening' }
  if (opts.handoff) return { state: 'wave', bubble: 'Mình sang đây cùng bạn nè!' }
  return { state: 'wave' }
}

export type EventPill = { label: string; tone: 'success' | 'agent' | 'warning' | 'neutral' }

/** Pill mốc đơn/vé trong hội thoại (Figma M4: "ĐÃ GIỮ D-14, D-15 · ĐƠN #VG-24117"; M5: "ORDER.PAID · TICKET.ISSUED"). */
export function eventPill(type: string, data: Record<string, unknown>): EventPill | undefined {
  const seats = Array.isArray(data.seats) ? data.seats.filter((s): s is string => typeof s === 'string') : []
  const code = typeof data.order_code === 'string' ? data.order_code : undefined
  switch (type) {
    case 'order.held':
      return {
        label: ['ĐÃ GIỮ', seats.join(', ') || undefined, code ? `ĐƠN #${code}` : undefined]
          .filter(Boolean)
          .join(' · ')
          .replace('ĐÃ GIỮ · ', 'ĐÃ GIỮ '),
        tone: 'success',
      }
    case 'order.paid':
    case 'ticket.issued':
      return { label: 'ORDER.PAID · TICKET.ISSUED', tone: 'agent' }
    case 'order.expired':
      return { label: 'ĐƠN HẾT HẠN', tone: 'neutral' }
    case 'order.needs_review':
      return { label: 'ĐƠN CẦN XEM LẠI', tone: 'warning' }
    case 'payment.failed':
      return { label: 'THANH TOÁN THẤT BẠI', tone: 'warning' }
    default:
      return undefined
  }
}

/** order.paid và ticket.issued cùng hiện một pill: bỏ pill trùng liền kề. */
export function dedupePills(items: ChatItem[]): ChatItem[] {
  return items.filter((it, i) => {
    if (it.kind !== 'event') return true
    const label = eventPill(it.type, it.data)?.label
    const prev = items[i - 1]
    return !(prev?.kind === 'event' && eventPill(prev.type, prev.data)?.label === label)
  })
}
