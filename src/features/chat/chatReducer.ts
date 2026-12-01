import { normalizeBlock, type ChatBlock, type ChatMessage } from '@/features/chat/chatApi'
import { parseConfirmAction } from '@/blocks/payloads'
import type { ActionState } from '@/blocks/types'

export type { ActionState }

/** Sự kiện SSE mà khung chat quan tâm (tập con của MeStreamEvent). */
export type ChatStreamEvent = { id?: string; type: string; data: unknown }

/** Thông tin đơn mang theo từ trang khác (chọn ghế → Vingo), để panel "Đơn đang làm" hiện ngay. */
export type ContextInfo = { eventTitle: string; subtitle?: string; zone?: string; seats: string[] }

export type ChatItem =
  | {
      kind: 'user'
      id: string
      text: string
      /** Tên tệp đính kèm (Admin gửi SVG) để hiện trong bong bóng. */ files?: string[]
    }
  /** Chip ngữ cảnh khi chuyển từ trang chọn ghế sang (Figma M1b). */
  | { kind: 'context'; id: string; label: string; info?: ContextInfo }
  | {
      kind: 'assistant'
      id: string
      text: string
      blocks: ChatBlock[]
      done: boolean
      /** Gợi ý trả lời nhanh, đi kèm chat.done (`data.quick_replies`) — đề xuất mở rộng contract. */
      quickReplies?: string[]
      /** Tin vừa nhận trực tiếp từ stream (khác tin tải từ lịch sử): được chạy hiệu ứng gõ chữ. */
      live?: boolean
      /** Ký tự từ notice và block Admin, nằm ngoài keep_chars của agent. */
      nonModelChars?: number
    }
  /** Mốc đơn/vé từ stream (đã giữ ghế, đã thanh toán…), hiện thành pill trong dòng hội thoại. */
  | { kind: 'event'; id: string; type: string; data: Record<string, unknown> }

/** Sự kiện đơn/vé từ /me/stream, dùng để đoán bước đang chạy và hiện pill trong chat. */
export type OrderEvent = { type: string; data: Record<string, unknown> }

export type ChatState = {
  conversationId?: string
  items: ChatItem[]
  /** Đã gửi tin, đang chờ agent trả lời xong (chat.done). */
  awaiting: boolean
  /** Bước agent đang chạy (frame `progress`: SEARCHING/READING/PROPOSING/EXECUTING); chỉ có khi đang chờ trả lời. */
  progress?: string
  /** Tên tool agent đang gọi (frame `progress.tool`), để hiện đúng việc đang làm; agent cũ không gửi thì để trống. */
  progressTool?: string
  error?: string
  historyFailed?: boolean
  actions: Record<string, ActionState>
  actionHoldExpires?: Record<string, string>
  orderEvents: OrderEvent[]
}

export const initialChatState: ChatState = { items: [], awaiting: false, actions: {}, orderEvents: [] }

export type ChatAction =
  | { type: 'reset'; conversationId?: string }
  | { type: 'conversation'; conversationId: string }
  | { type: 'userSent'; id: string; text: string; files?: string[] }
  | { type: 'awaiting' }
  | { type: 'context'; id: string; label: string; info?: ContextInfo }
  | { type: 'event'; event: ChatStreamEvent }
  | { type: 'history'; messages: ChatMessage[] }
  | { type: 'actionState'; actionId: string; state: ActionState; holdExpiresAt?: string }
  | { type: 'failed'; message: string; history?: boolean }
  /** Admin Copilot: admin vừa sửa bảng/form/ghế → mọi ConfirmAction đang chờ hết hiệu lực, chờ Vingo gửi bản mới. */
  | { type: 'supersede' }

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

const ORDER_EVENTS = new Set([
  'order.held',
  'order.paid',
  'order.expired',
  'order.needs_review',
  'payment.failed',
  'ticket.issued',
])

function upsertAssistant(
  items: ChatItem[],
  id: string,
  update: (cur: Extract<ChatItem, { kind: 'assistant' }>) => ChatItem,
) {
  const idx = items.findIndex((i) => i.kind === 'assistant' && i.id === id)
  if (idx === -1) return [...items, update({ kind: 'assistant', id, text: '', blocks: [], done: false, live: true })]
  return items.map((it, i) => (i === idx ? update(it as Extract<ChatItem, { kind: 'assistant' }>) : it))
}

function applyEvent(state: ChatState, event: ChatStreamEvent): ChatState {
  const data = isRecord(event.data) ? event.data : {}
  // Stream là của cả người dùng; nếu sự kiện ghi rõ cuộc hội thoại khác thì bỏ qua.
  const conv = typeof data.conversation_id === 'string' ? data.conversation_id : undefined
  if (conv && state.conversationId && conv !== state.conversationId) return state

  if (ORDER_EVENTS.has(event.type)) {
    return {
      ...state,
      orderEvents: [...state.orderEvents, { type: event.type, data }],
      items: [...state.items, { kind: 'event', id: event.id ?? `e-${state.items.length}`, type: event.type, data }],
    }
  }
  const messageId = typeof data.message_id === 'string' ? data.message_id : 'assistant-current'
  switch (event.type) {
    case 'chat.delta': {
      const text = typeof data.text === 'string' ? data.text : ''
      // Chữ trả lời bắt đầu về nghĩa là tool đã xong: bỏ trạng thái "đang làm" của tool.
      return {
        ...state,
        progress: undefined,
        progressTool: undefined,
        items: upsertAssistant(state.items, messageId, (m) => ({
          ...m,
          text: m.text + text,
          ...(data.non_model === true && { nonModelChars: (m.nonModelChars ?? 0) + [...text].length }),
        })),
      }
    }
    case 'chat.reset': {
      const keep = data.keep_chars
      if (typeof data.message_id !== 'string' || typeof keep !== 'number' || !Number.isSafeInteger(keep) || keep < 0)
        return state
      return {
        ...state,
        items: state.items.map((m) => {
          if (m.kind !== 'assistant' || m.id !== messageId || m.done) return m
          // Python đếm Unicode code point, còn slice trên string JS đếm UTF-16 code unit.
          return { ...m, text: [...m.text].slice(0, keep + (m.nonModelChars ?? 0)).join('') }
        }),
      }
    }
    case 'chat.block': {
      const block = isRecord(data.block) ? normalizeBlock(data.block as ChatBlock) : undefined
      if (!block) return state
      return {
        ...state,
        items: upsertAssistant(state.items, messageId, (m) => {
          // Sự kiện có thể trùng hoặc block cập nhật theo cùng id → thay thế, không nhân đôi.
          const i = block.id ? m.blocks.findIndex((b) => b.id === block.id) : -1
          const blocks = i === -1 ? [...m.blocks, block] : m.blocks.map((b, j) => (j === i ? block : b))
          return { ...m, blocks }
        }),
      }
    }
    case 'chat.progress':
      return {
        ...state,
        progress: typeof data.step === 'string' ? data.step : undefined,
        progressTool: typeof data.tool === 'string' ? data.tool : undefined,
      }
    case 'chat.done':
      return {
        ...state,
        awaiting: false,
        progress: undefined,
        progressTool: undefined,
        items: upsertAssistant(state.items, messageId, (m) => {
          const q = Array.isArray(data.quick_replies)
            ? data.quick_replies.filter((x): x is string => typeof x === 'string')
            : undefined
          return { ...m, done: true, quickReplies: q?.length ? q : m.quickReplies }
        }),
      }
    default:
      return state
  }
}

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case 'reset':
      return { ...initialChatState, conversationId: action.conversationId }
    case 'conversation':
      return { ...state, conversationId: action.conversationId, historyFailed: undefined }
    case 'userSent':
      return {
        ...state,
        awaiting: true,
        progress: undefined,
        progressTool: undefined,
        error: undefined,
        items: [
          ...state.items,
          { kind: 'user', id: action.id, text: action.text, files: action.files?.length ? action.files : undefined },
        ],
      }
    case 'awaiting':
      return { ...state, awaiting: true, error: undefined }
    case 'context':
      return {
        ...state,
        items: [...state.items, { kind: 'context', id: action.id, label: action.label, info: action.info }],
      }
    case 'event':
      return applyEvent(state, action.event)
    case 'history':
      return {
        ...state,
        items: action.messages.map((m, i): ChatItem => {
          const id = m.id ?? `h-${i}`
          return m.role === 'user'
            ? { kind: 'user', id, text: m.text ?? '' }
            : { kind: 'assistant', id, text: m.text ?? '', blocks: (m.blocks ?? []).map(normalizeBlock), done: true }
        }),
      }
    case 'actionState':
      return {
        ...state,
        actions: { ...state.actions, [action.actionId]: action.state },
        ...(action.holdExpiresAt && {
          actionHoldExpires: { ...state.actionHoldExpires, [action.actionId]: action.holdExpiresAt },
        }),
      }
    case 'failed':
      return {
        ...state,
        ...(action.history && { conversationId: undefined, historyFailed: true }),
        awaiting: false,
        progress: undefined,
        progressTool: undefined,
        error: action.message,
      }
    case 'supersede': {
      const next = { ...state.actions }
      for (const it of state.items) {
        if (it.kind !== 'assistant') continue
        for (const b of it.blocks) {
          if (b.type !== 'ConfirmAction') continue
          const id = parseConfirmAction(b).actionId
          const st = id ? next[id] : undefined
          if (id && (st === undefined || st === 'failed')) next[id] = 'expired'
        }
      }
      return { ...state, actions: next }
    }
  }
}
