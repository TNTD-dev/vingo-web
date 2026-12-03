import { keepsEventResult } from '@/features/chat/eventResult'
import type { EventSubmission } from '@/blocks/eventPayloads'
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'

import {
  adminBlock,
  createAdminConversation,
  getAdminHistory,
  rejectAdminAction,
  streamAdminChat,
  uploadAdminSvg,
  type AdminFrame,
  type DecisionDetails,
  type VenueSetupProposal,
} from './adminChatTransport'
import { confirmAction, createConversation, listMessages, rejectAction, sendMessage } from './chatApi'
import { selectionFor } from '@/features/chat/selection'
import { getOrder } from '@/api/generated/endpoints/booking/booking'
import { isoDate, isRecord, parseConfirmAction, parsePaymentQr, str } from '@/blocks/payloads'
import { isApiError } from '@/api/problem'
import { useAuth } from '@/auth/auth-context'
import { useMeStream } from '@/realtime/useMeStream'

import { adminNextSteps, type AdminTurnInfo } from './adminNextSteps'
import { chatReducer, initialChatState, type ChatState, type ContextInfo } from './chatReducer'
import { upsertHistory, type HistoryEntry, type HistoryTag } from './history'

export type Decision = 'confirm' | 'reject'

/** Gắn nhãn trạng thái cho mục lịch sử từ nội dung hội thoại. */
export function historyTag(state: ChatState): HistoryTag {
  const last = state.orderEvents.at(-1)?.type
  if (last === 'order.paid' || last === 'ticket.issued') return 'PAID'
  if (last === 'order.expired') return 'EXPIRED'
  const blocks = state.items.flatMap((i) => (i.kind === 'assistant' ? i.blocks : []))
  if (blocks.some((b) => b.type === 'PaymentQR')) return 'PENDING'
  if (blocks.some((b) => b.type === 'ConfirmAction' || b.type === 'SeatMap')) return 'DRAFT'
  return 'QA'
}

function errorMessage(e: unknown): string {
  if (isApiError(e, 'VALIDATION_ERROR'))
    return 'Dữ liệu tạo sân không tương thích với API. Hãy kiểm tra phiên bản Backend và Agent đang chạy.'
  if (isApiError(e, 'SERVICE_UNAVAILABLE')) return 'Chưa kết nối được Agent. Vui lòng thử lại.'
  if (isApiError(e, 'RATE_LIMITED')) return 'Bạn gửi hơi nhanh, thử lại sau ít giây nhé.'
  if (isApiError(e) && e.status === 401) return 'Phiên đăng nhập đã hết, hãy đăng nhập lại.'
  return 'Không gửi được tin nhắn, thử lại nhé.'
}

/**
 * Trạng thái hội thoại + thao tác gửi/duyệt. Luồng (contract): POST sendMessage trả 202,
 * câu trả lời về qua /me/stream (chat.delta → chat.block → chat.done). Người dùng chưa đăng nhập thì chỉ xem,
 * không mở stream và không gửi được.
 */
export type ChatOptions = {
  /** Gắn nhãn cho mục lịch sử (mặc định: nhãn đơn hàng của buyer). Copilot dùng nhãn kết quả thao tác ghi. */
  describe?: (state: ChatState) => Pick<HistoryEntry, 'tag'> & Partial<Pick<HistoryEntry, 'kinds' | 'pending'>>
  /** Sửa trên block (bảng, form, ghế) làm các ConfirmAction đang chờ hết hiệu lực. Admin Copilot bật. */
  supersedeOnEdit?: boolean
  /**
   * Giao thức chat V2.3 (mặc định khi chạy thật, cho cả Buyer và Admin): gửi tin/xác nhận trả luồng SSE nguyên bản
   * từ agent (turn.started, text.delta, block, turn.completed). Tắt thì dùng giao thức cũ (POST 202 + chat.* trên
   * /me/stream), chỉ còn cho `dev:mock` vì mock chưa dựng lại theo luồng mới.
   */
  streamProtocol?: boolean
  /** Admin Copilot: gợi ý bước kế tiếp theo luồng vận hành khi lượt kết thúc (gent của hook là khoá lịch sử, không phải vai trò). */
  adminSuggestions?: boolean
}

type PostBody = Parameters<typeof sendMessage>[1] & {
  /** Câu hiển thị cho thao tác trên block; giao thức luồng chỉ nhận văn bản nên gửi đúng câu này cho agent. */
  label?: string
}

export function useChat(agent: string, options: ChatOptions = {}) {
  const { describe, supersedeOnEdit = false, streamProtocol = false, adminSuggestions = false } = options
  const { user } = useAuth()
  const [state, dispatch] = useReducer(chatReducer, initialChatState)
  const convRef = useRef<Promise<string> | undefined>(undefined)
  const seq = useRef(0)
  const activeStream = useRef<AbortController | undefined>(undefined)
  const visibleAction = useRef<{ action_id: string; version: number } | undefined>(undefined)
  useEffect(() => () => activeStream.current?.abort(), [user?.id])

  // Admin: gom thông tin của lượt đang chạy để gợi ý bước kế tiếp theo luồng vận hành khi lượt kết thúc.
  const turnInfo = useRef<AdminTurnInfo>({})
  const holdInTurn = useRef<{ turnId: string; actionId: string } | undefined>(undefined)

  const receiveAdminFrame = useCallback(
    (frame: AdminFrame) => {
      const { turnId, seq, type, payload } = frame
      const emit = (eventType: string, data: object) =>
        dispatch({ type: 'event', event: { type: eventType, data: { message_id: turnId, ...data } } })
      if (type === 'progress') emit('chat.progress', { step: payload.step, tool: payload.tool })
      if (type === 'text.delta') emit('chat.delta', { text: payload.text })
      if (type === 'text.reset') emit('chat.reset', { keep_chars: payload.keep_chars })
      if (type === 'notice')
        emit('chat.delta', { text: `\n${str(payload.message) ?? str(payload.text) ?? ''}`, non_model: true })
      if (type === 'turn.completed') {
        const steps = adminSuggestions ? adminNextSteps(turnInfo.current) : []
        emit('chat.done', steps.length ? { quick_replies: steps } : {})
        turnInfo.current = {}
        holdInTurn.current = undefined
      }
      if (type !== 'block') return
      const block = adminBlock(payload, `${turnId}-${seq}`)
      if (!block) return
      if (String(block.type) === 'ActionResult') {
        if (block.payload?.operation === 'SEAT_LAYOUT' || (adminSuggestions && keepsEventResult(block)))
          emit('chat.block', { block })
        else emit('chat.delta', { text: str(block.payload?.message) ?? '', non_model: true })
        if (block.payload?.status === 'SUCCEEDED') turnInfo.current.successOperation = str(block.payload?.operation)
        const id = str(block.payload?.action_id)
        if (id) {
          const resultPayload = block.payload
          const hold = resultPayload?.operation === 'HOLD_SEATS'
          const confirmed = resultPayload?.status === 'SUCCEEDED'
          if (hold && confirmed) holdInTurn.current = { turnId, actionId: id }
          const result = isRecord(resultPayload?.result) ? resultPayload.result : {}
          dispatch({
            type: 'actionState',
            actionId: id,
            state: confirmed
              ? 'confirmed'
              : hold && resultPayload?.status === 'REJECTED'
                ? 'rejected'
                : hold && resultPayload?.status === 'EXPIRED'
                  ? 'expired'
                  : 'failed',
            holdExpiresAt: hold ? isoDate(resultPayload?.expires_at ?? result.expires_at) : undefined,
          })
          if (visibleAction.current?.action_id === id) visibleAction.current = undefined
        }
      } else {
        turnInfo.current.lastBlockType = String(block.type)
        if (String(block.type) === 'AdminTable') turnInfo.current.tableKind = str(block.payload?.kind)
        if (block.type === 'ConfirmAction') {
          const { actionId, version, kind } = parseConfirmAction(block)
          if (kind === 'CREATE_PAYMENT' && holdInTurn.current?.turnId === turnId) {
            const display = block.payload?.display
            const holdExpiresAt = isRecord(display) ? isoDate(display.expires_at) : undefined
            if (holdExpiresAt)
              dispatch({
                type: 'actionState',
                actionId: holdInTurn.current.actionId,
                state: 'confirmed',
                holdExpiresAt,
              })
          }
          if (actionId && version) {
            dispatch({ type: 'supersede' })
            visibleAction.current = { action_id: actionId, version }
          }
        }
        emit('chat.block', { block })
      }
    },
    [adminSuggestions],
  )

  const [streamReady, setStreamReady] = useState(false)
  useMeStream(
    (e) => dispatch({ type: 'event', event: e }),
    () => setStreamReady(true),
  )

  // Sự kiện order.paid trên /me/stream có thể lỡ (tab nối lại, tải lại trang, mở nhiều tab) và không được phát lại,
  // nên khi có link thanh toán chưa chốt thì hỏi lại trạng thái đơn qua REST cho tới khi PAID/hết hạn.
  const payOrderId = (() => {
    if (state.orderEvents.some((e) => e.type === 'order.paid' || e.type === 'ticket.issued')) return undefined
    for (let i = state.items.length - 1; i >= 0; i--) {
      const item = state.items[i]!
      if (item.kind !== 'assistant') continue
      const qr = item.blocks.findLast((b) => b.type === 'PaymentQR')
      if (!qr) continue
      const id = parsePaymentQr(qr).orderId
      // Đơn đã hết hạn thì thôi, không hỏi lại (tránh lặp pill "ĐƠN HẾT HẠN").
      return state.orderEvents.some((e) => e.type === 'order.expired' && e.data.order_id === id) ? undefined : id
    }
    return undefined
  })()
  useEffect(() => {
    if (!user || !payOrderId) return
    let stopped = false
    const check = () => {
      getOrder(payOrderId)
        .then((order) => {
          if (stopped) return
          const type =
            order.status === 'PAID'
              ? 'order.paid'
              : order.status === 'EXPIRED' || order.status === 'CANCELLED'
                ? 'order.expired'
                : undefined
          if (!type) return
          stopped = true
          window.clearInterval(timer)
          dispatch({ type: 'event', event: { type, data: { order_id: payOrderId } } })
        })
        .catch(() => {
          /* lần sau thử lại */
        })
    }
    check()
    const timer = window.setInterval(check, 5000)
    return () => {
      stopped = true
      window.clearInterval(timer)
    }
  }, [user, payOrderId])

  const ensureConversation = useCallback(() => {
    const create = streamProtocol
      ? () => createAdminConversation().then((value) => value.conversation_id)
      : () => createConversation().then((value) => value.id ?? '')
    if (convRef.current) return convRef.current
    const current = create().then((id) => {
      if (convRef.current === current) dispatch({ type: 'conversation', conversationId: id })
      return id
    })
    convRef.current = current
    current.catch(() => {
      if (convRef.current === current) convRef.current = undefined
    })
    return current
  }, [streamProtocol])

  const post = useCallback(
    async (body: PostBody, files: File[] = [], replaces?: VenueSetupProposal) => {
      if (streamProtocol && activeStream.current) return
      const controller = streamProtocol ? new AbortController() : undefined
      if (controller) activeStream.current = controller
      try {
        const id = await ensureConversation()
        if (replaces) {
          await rejectAdminAction(replaces.actionId, replaces.version)
          dispatch({ type: 'actionState', actionId: replaces.actionId, state: 'expired' })
          if (visibleAction.current?.action_id === replaces.actionId) visibleAction.current = undefined
        }
        const uploadIds = [...(body.upload_ids ?? [])]
        for (const file of files) {
          if (controller?.signal.aborted) return
          uploadIds.push(await uploadAdminSvg(file))
        }
        if (controller?.signal.aborted) return
        if (!controller) {
          const { label: _label, ...legacy } = body
          await sendMessage(id, { ...legacy, ...(uploadIds.length ? { upload_ids: uploadIds } : {}) })
          return
        }
        const text = body.text ?? body.label ?? body.block_event?.type ?? ''
        // Chỉ Buyer: Admin chưa có Ref cho các lựa chọn này, gửi kèm sẽ chỉ sinh cảnh báo.
        const selection =
          !adminSuggestions &&
          body.block_event?.type &&
          selectionFor(body.block_event.type, body.block_event.payload ?? {})
        let proposal: VenueSetupProposal | undefined
        await streamAdminChat(
          `/chat/conversations/${id}/messages`,
          {
            command_id: body.command_id ?? crypto.randomUUID(),
            text,
            visible_action: visibleAction.current,
            ...(selection && ('selection_lines' in selection ? selection : { selection })),
            ...(body.upload_ids || uploadIds.length ? { upload_ids: uploadIds } : {}),
            ...(body.event_draft ? { event_draft: body.event_draft } : {}),
            ...(body.showtime_draft ? { showtime_draft: body.showtime_draft } : {}),
            ...(body.pricing_draft ? { pricing_draft: body.pricing_draft } : {}),
            ...(body.venue_draft ? { venue_draft: body.venue_draft } : {}),
          },
          (frame) => {
            receiveAdminFrame(frame)
            if (frame.type === 'block') {
              const block = adminBlock(frame.payload, `${frame.turnId}-${frame.seq}`)
              if (block?.type === 'ConfirmAction') {
                const { actionId, version } = parseConfirmAction(block)
                if (actionId && version) proposal = { actionId, version }
              }
            }
          },
          controller.signal,
        )
        return proposal
      } catch (e) {
        if (!controller?.signal.aborted) dispatch({ type: 'failed', message: errorMessage(e) })
        if (body.venue_draft) throw new Error(errorMessage(e))
      } finally {
        if (activeStream.current === controller) activeStream.current = undefined
      }
    },
    [streamProtocol, ensureConversation, receiveAdminFrame, adminSuggestions],
  )

  const send = useCallback(
    (text: string, files: File[] = []) => {
      const t = text.trim()
      if (!t || !user || (streamProtocol && activeStream.current)) return
      dispatch({ type: 'userSent', id: `u-${++seq.current}`, text: t, files: files.map((file) => file.name) })
      void post({ text: t }, files)
    },
    [streamProtocol, user, post],
  )

  const sendEventDraft = useCallback(
    (text: string, draft: EventSubmission) => {
      if (!user || !adminSuggestions || state.awaiting || activeStream.current) return false
      dispatch({ type: 'supersede' })
      dispatch({ type: 'userSent', id: `u-${++seq.current}`, text })
      void post({ text, ...draft, command_id: crypto.randomUUID() })
      return true
    },
    [user, adminSuggestions, state.awaiting, post],
  )

  const sendVenueDraft = useCallback(
    async (draft: NonNullable<PostBody['venue_draft']>, files: File[], replaces?: VenueSetupProposal) => {
      if (!user || !adminSuggestions || state.awaiting || activeStream.current) return
      dispatch({ type: 'supersede' })
      const text = `Kiểm tra các tệp SVG và tạo đề xuất cho sân ${draft.name}.`
      dispatch({ type: 'userSent', id: `u-${++seq.current}`, text, files: files.map((file) => file.name) })
      return await post({ text, venue_draft: draft, command_id: crypto.randomUUID() }, files, replaces)
    },
    [user, adminSuggestions, state.awaiting, post],
  )

  /** Gửi tin cho agent mà không hiện thành bong bóng của người dùng (vd ngữ cảnh từ trang chọn ghế). */
  const sendHidden = useCallback(
    (text: string) => {
      if (!user) return
      dispatch({ type: 'awaiting' })
      void post({ text })
    },
    [user, post],
  )

  /** Thao tác trên block (chọn ghế, chọn trận…) gửi về agent. */
  const sendBlockEvent = useCallback(
    (blockId: string | undefined, type: string, payload: Record<string, unknown>, label?: string) => {
      if (!user) return
      if (supersedeOnEdit) dispatch({ type: 'supersede' })
      if (label) dispatch({ type: 'userSent', id: `u-${++seq.current}`, text: label })
      void post({ block_event: { block_id: blockId, type, payload }, label })
    },
    [user, post, supersedeOnEdit],
  )

  const showContext = useCallback((label: string, info?: ContextInfo) => {
    dispatch({ type: 'context', id: `c-${++seq.current}`, label, info })
  }, [])

  /** Chỉ gọi API khi người dùng bấm: đây là chỗ duy nhất thực thi thao tác ghi do agent đề xuất. */
  const decide = useCallback(
    async (actionId: string, decision: Decision, details?: DecisionDetails) => {
      if (streamProtocol && (!details || activeStream.current)) return
      const controller = streamProtocol ? new AbortController() : undefined
      if (controller) activeStream.current = controller
      dispatch({ type: 'actionState', actionId, state: 'confirming' })
      try {
        if (controller && details) {
          if (decision === 'confirm') {
            await streamAdminChat(
              `/chat/actions/${actionId}/confirm`,
              {
                command_id: crypto.randomUUID(),
                version: details.version,
                confirm_phrase: details.confirmPhrase,
                ...(details.buyer ? { buyer: details.buyer } : {}),
              },
              receiveAdminFrame,
              controller.signal,
            )
            return
          }
          await rejectAdminAction(actionId, details.version)
          if (visibleAction.current?.action_id === actionId) visibleAction.current = undefined
        } else if (decision === 'confirm') await confirmAction(actionId)
        else await rejectAction(actionId)
        dispatch({ type: 'actionState', actionId, state: decision === 'confirm' ? 'confirmed' : 'rejected' })
      } catch (e) {
        // 409: action hết hạn hoặc đã xử lý ở nơi khác.
        if (!controller?.signal.aborted) {
          dispatch({
            type: 'actionState',
            actionId,
            state: isApiError(e, 'ACTION_STATE_INVALID') ? 'expired' : 'failed',
          })
        }
      } finally {
        if (activeStream.current === controller) activeStream.current = undefined
      }
    },
    [streamProtocol, receiveAdminFrame],
  )

  const resetAdmin = useCallback(() => {
    activeStream.current?.abort()
    activeStream.current = undefined
    visibleAction.current = undefined
  }, [])

  const newChat = useCallback(() => {
    resetAdmin()
    convRef.current = undefined
    dispatch({ type: 'reset' })
  }, [resetAdmin])

  const openConversation = useCallback(
    async (id: string) => {
      resetAdmin()
      const current = Promise.resolve(id)
      convRef.current = current
      dispatch({ type: 'reset', conversationId: id })
      try {
        if (streamProtocol) {
          const { messages, pendingId } = await getAdminHistory(id)
          if (convRef.current !== current) return
          dispatch({ type: 'history', messages })
          const confirmedActions = new Set(
            messages.flatMap((message) =>
              (message.blocks ?? []).flatMap((block) => {
                if (
                  block.type !== 'ActionResult' ||
                  (block.payload?.operation !== 'SEAT_LAYOUT' && !keepsEventResult(block)) ||
                  block.payload?.status !== 'SUCCEEDED'
                )
                  return []
                const actionId = str(block.payload.action_id)
                return actionId ? [actionId] : []
              }),
            ),
          )
          for (const item of messages) {
            for (const block of item.blocks ?? []) {
              if (block.type !== 'ConfirmAction') continue
              const { actionId, version } = parseConfirmAction(block)
              if (!actionId) continue
              if (actionId === pendingId && version) visibleAction.current = { action_id: actionId, version }
              else
                dispatch({
                  type: 'actionState',
                  actionId,
                  state: confirmedActions.has(actionId) ? 'confirmed' : 'expired',
                })
            }
          }
          return
        }
        const page = await listMessages(id)
        if (convRef.current !== current) return
        // Contract không nói thứ tự trang: sắp theo created_at tăng dần để chắc chắn.
        const sorted = [...(page.data ?? [])].sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''))
        dispatch({ type: 'history', messages: sorted })
      } catch {
        if (convRef.current !== current) return
        convRef.current = undefined
        dispatch({ type: 'failed', history: true, message: 'Không tải được hội thoại này.' })
      }
    },
    [streamProtocol, resetAdmin],
  )

  // Cập nhật chỉ mục lịch sử khi hội thoại có nội dung.
  const { conversationId, items } = state
  const firstUser = items.find((i) => i.kind === 'user')
  const ctxItem = items.find((i) => i.kind === 'context')
  const title =
    firstUser?.kind === 'user'
      ? firstUser.text
      : ctxItem?.kind === 'context' && ctxItem.info
        ? `Chọn ghế · ${ctxItem.info.eventTitle}`
        : undefined
  const lastAssistant = [...items].reverse().find((i) => i.kind === 'assistant')
  const described = describe ? describe(state) : { tag: historyTag(state) }
  const { tag } = described
  const kindsKey = described.kinds?.join(',')
  const pending = described.pending
  useEffect(() => {
    if (!user?.id || !conversationId || !title) return
    upsertHistory(user.id, agent, {
      id: conversationId,
      title: title.slice(0, 60),
      preview: lastAssistant?.kind === 'assistant' ? lastAssistant.text.slice(0, 100) : '',
      tag,
      kinds: kindsKey ? kindsKey.split(',') : undefined,
      pending,
      updatedAt: Date.now(),
    })
  }, [user?.id, agent, conversationId, title, lastAssistant, tag, kindsKey, pending])

  return {
    state,
    send,
    sendHidden,
    sendVenueDraft,
    sendEventDraft,
    sendBlockEvent,
    showContext,
    decide,
    newChat,
    openConversation,
    canSend: !!user,
    streamReady,
  }
}
