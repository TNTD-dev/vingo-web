import { Check, CornerDownRight, Paperclip } from 'lucide-react'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { eventResultId } from '@/features/chat/eventResult'
import type { ChatBlock } from '@/features/chat/chatApi'
import { readPricingForm } from '@/blocks/eventPayloads'
import { BlockView } from '@/blocks/registry'
import type { BlockProps } from '@/blocks/types'
import { MascotLive } from '@/design/MascotLive'
import { MascotAvatar } from '@/design/MascotAvatar'
import { StatusPill } from '@/design/StatusPill'
import { cn } from '@/lib/cn'
import { usePrefersReducedMotion } from '@/lib/hooks'

import type { ChatItem, ChatState } from './chatReducer'
import { dedupePills, eventPill, friendlyStep, nextStepSuggestions, pendingConfirmId, stepLines } from './chatView'
import { RichText } from './RichText'
import { buyerSeatMapContext } from './buyerSeatMapContext'
import { SeatSelectionBridge } from '@/features/chat/SeatSelectionBridge'
import { seatLayoutResultContext } from '@/features/chat/seatLayoutResult'
import { useTypewriter } from './useTypewriter'

type Props = {
  state: ChatState
  readOnly: boolean
  onBlockEvent: (blockId: string | undefined, type: string, payload: Record<string, unknown>, label?: string) => void
  onEventDraft?: BlockProps['onEventDraft']
  onVenueDraft?: BlockProps['onVenueDraft']
  onDecide: NonNullable<BlockProps['onDecide']>
  onQuickReply: (text: string) => void
  /** Buyer: dòng bước tool viết tiếng Việt thay vì mã tool (Admin Copilot giữ mã). */
  friendlySteps?: boolean
  narrow?: boolean
}

/** Props nội bộ của từng dòng: thêm cách cuộn xuống khi chữ đang gõ dài ra. */
type PricingFormHistory = { replaced?: boolean; previousId?: string }
type RowProps = Props & {
  item: ChatItem
  isLast: boolean
  onGrow?: () => void
  pricingForms: ReadonlyMap<ChatBlock, PricingFormHistory>
}

/** Dòng hội thoại: tin người dùng, bước tool, tin Vingo + block, pill mốc đơn. */
export function MessageList({
  state,
  readOnly,
  onBlockEvent,
  onDecide,
  onQuickReply,
  friendlySteps,
  onEventDraft,
  onVenueDraft,
  narrow,
}: Props) {
  const endRef = useRef<HTMLDivElement>(null)
  const reduced = usePrefersReducedMotion()
  const lastAssistantId = [...state.items].reverse().find((i) => i.kind === 'assistant')?.id

  const pricingForms = useMemo(() => {
    const history = new Map<ChatBlock, PricingFormHistory>()
    const latestByEvent = new Map<string, ChatBlock>()
    for (const item of state.items) {
      if (item.kind !== 'assistant') continue
      for (const block of item.blocks) {
        if (block.type !== 'EventPricingForm') continue
        const pricing = readPricingForm(block)
        if (!pricing) continue
        const previous = latestByEvent.get(pricing.eventId)
        if (previous) history.get(previous)!.replaced = true
        history.set(block, { previousId: previous?.id })
        latestByEvent.set(pricing.eventId, block)
      }
    }
    return history
  }, [state.items])

  // Tự cuộn xuống cuối khi có nội dung mới.
  const size = state.items.length
  const tail = state.items.at(-1)
  const tailLen =
    tail?.kind === 'assistant' ? tail.text.length + tail.blocks.length + (tail.quickReplies?.length ?? 0) : 0
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end', behavior: reduced ? 'auto' : 'smooth' })
  }, [size, tailLen, reduced])

  // Mascot + trạng thái (tool đang gọi, rồi "đang trả lời") nằm TRÊN khung chữ của lượt hiện tại, hiện suốt lượt và ẩn khi xong.
  const current = tail?.kind === 'assistant' && !tail.done ? tail : undefined
  const status = state.awaiting && (
    <ThinkingRow progress={state.progress} tool={state.progressTool} answering={!!current && current.text !== ''} />
  )

  // Chữ đang gõ dài ra từng khung hình: cuộn tức thì (không smooth) để khỏi giật.
  const grow = useCallback(() => endRef.current?.scrollIntoView?.({ block: 'end' }), [])

  return (
    <div
      className={cn(
        'mx-auto flex min-h-full w-full min-w-0 flex-col justify-end gap-4 px-4 pt-6 pb-4',
        narrow ? 'max-w-[672px]' : 'max-w-[750px]',
      )}
    >
      {friendlySteps && <SeatSelectionBridge state={state} />}
      {dedupePills(state.items).map((item) => (
        <Fragment key={item.id}>
          {item.id === current?.id && status}
          <Row
            item={item}
            state={state}
            isLast={item.id === lastAssistantId}
            readOnly={readOnly}
            onBlockEvent={onBlockEvent}
            onDecide={onDecide}
            onEventDraft={onEventDraft}
            onVenueDraft={onVenueDraft}
            onQuickReply={onQuickReply}
            friendlySteps={friendlySteps}
            onGrow={grow}
            pricingForms={pricingForms}
          />
        </Fragment>
      ))}
      {!current && status}
      {state.error && (
        <p role="alert" className="rounded-md bg-danger/10 px-4 py-3 type-body-m text-danger">
          {state.error}
        </p>
      )}
      <div ref={endRef} />
    </div>
  )
}

function Row({
  item,
  state,
  isLast,
  readOnly,
  onBlockEvent,
  onDecide,
  onQuickReply,
  friendlySteps,
  onGrow,
  pricingForms,
  onEventDraft,
  onVenueDraft,
}: RowProps) {
  // Admin Copilot: block đang có chỉnh sửa chưa gửi thì ConfirmAction cùng tin bị khoá.
  const [dirty, setDirty] = useState(false)
  if (item.kind === 'context') {
    return (
      <div className="self-center rounded-pill border border-line bg-surface/70 px-4 py-2 type-caption text-ink-secondary">
        {item.label}
      </div>
    )
  }
  if (item.kind === 'event') {
    const pill = eventPill(item.type, item.data)
    return pill ? (
      <div className="self-center">
        <StatusPill
          label={pill.label}
          tone={
            pill.tone === 'warning'
              ? 'warning'
              : pill.tone === 'agent'
                ? 'agent'
                : pill.tone === 'success'
                  ? 'success'
                  : 'neutral'
          }
        />
      </div>
    ) : null
  }
  if (item.kind === 'user') {
    return (
      <div className="flex max-w-full min-w-0 flex-col items-end gap-2 self-end">
        {!!item.files?.length && (
          <ul aria-label="Tệp đính kèm" className="flex flex-wrap justify-end gap-1.5">
            {item.files.map((name) => (
              <li
                key={name}
                className="inline-flex max-w-[260px] items-center gap-1.5 rounded-pill border border-line bg-surface py-1.5 pr-3 pl-2.5 type-caption"
              >
                <Paperclip className="size-3.5 shrink-0 text-ink-secondary" aria-hidden />
                <span className="truncate">{name}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="max-w-full min-w-0 rounded-lg bg-ink px-5 py-3.5 type-body-m text-[15px] wrap-anywhere whitespace-pre-wrap text-on-ink">
          {item.text}
        </div>
      </div>
    )
  }

  const steps = stepLines(item, state.actions).map((s) => (friendlySteps ? friendlyStep(s) : s))
  const orderPaid = state.orderEvents.some((e) => e.type === 'order.paid' || e.type === 'ticket.issued')
  // Buyer: nếu agent không gửi quick_replies thì gợi ý bước kế tiếp theo block cuối; Admin giữ đúng quick_replies của agent.
  const suggestions = friendlySteps
    ? nextStepSuggestions(item, !!pendingConfirmId(state), orderPaid)
    : pendingConfirmId(state)
      ? []
      : (item.quickReplies ?? [])
  // Buyer: chữ trả lời stream ra trước, kết quả (block) chỉ hiện khi lượt xong; chưa có chữ thì chưa hiện gì ở dòng này.
  const hold = friendlySteps && state.awaiting && !item.done
  if (hold && item.text === '') return null
  const autoSeatMap =
    friendlySteps && isLast && item.live ? item.blocks.findLast((entry) => entry.type === 'SeatMap') : undefined
  const blockProps = (b: ChatBlock) => ({
    block: friendlySteps ? buyerSeatMapContext(b, item, state.items) : b,
    pricingFormHistory: pricingForms.get(b),
    eventResultId: b.type === 'ActionResult' ? eventResultId(b, state.items) : undefined,
    seatLayoutResultContext: b.type === 'ActionResult' ? seatLayoutResultContext(b, state.items) : undefined,
    autoOpenSeatMap: b === autoSeatMap,
    adminSeatMap: !friendlySteps,
    readOnly,
    orderPaid,
    actionState: state.actions,
    onDecide,
    onEventDraft,
    onVenueDraft,
    onQuickReply,
    awaiting: state.awaiting,
    onDirtyChange: setDirty,
    stale: dirty,
    onBlockEvent: (type: string, payload: Record<string, unknown>, label?: string) =>
      onBlockEvent(b.id, type, payload, label),
  })
  // Vé xếp cạnh nhau (Figma M5), block khác xếp dọc.
  const groups: ChatBlock[][] = []
  const orderedBlocks = friendlySteps
    ? [
        ...item.blocks.filter((block) => block.type !== 'SeatMap'),
        ...item.blocks.filter((block) => block.type === 'SeatMap'),
      ]
    : item.blocks
  for (const b of orderedBlocks) {
    const prev = groups.at(-1)
    if (b.type === 'Ticket' && prev?.[0]?.type === 'Ticket') prev.push(b)
    else groups.push([b])
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {!hold && steps.length > 0 && (
        <ul className="space-y-2" aria-label="Các bước Vingo đã làm">
          {steps.map((s) => (
            <li
              key={s.key}
              className={cn(
                'flex items-center gap-2.5 text-ink-tertiary',
                friendlySteps ? 'type-caption' : 'type-mono-small',
              )}
            >
              <span className="flex size-[18px] items-center justify-center rounded-full bg-ink text-on-ink">
                <Check className="size-3" aria-hidden />
              </span>
              {s.label}
              {s.detail ? ` · ${s.detail}` : ''}
            </li>
          ))}
        </ul>
      )}
      {item.text && (
        <div className="w-full min-w-0 rounded-lg bg-muted px-5 py-4 wrap-anywhere">
          <div className="mb-2 flex items-center gap-2 type-mono-small text-ink-tertiary">
            <MascotAvatar className="size-[30px]" />
            Vingo
          </div>
          <AssistantText text={item.text} live={!!item.live} streaming={!item.done} onGrow={onGrow} />
        </div>
      )}
      {(hold ? [] : groups).map((g, i) => (
        <div key={i} className={g[0]?.type === 'Ticket' ? 'flex flex-wrap gap-4' : undefined}>
          {g.map((b, j) => (
            <Fragment key={b.id ?? `${i}-${j}`}>
              <BlockView {...blockProps(b)} />
            </Fragment>
          ))}
        </div>
      ))}
      {isLast && item.done && suggestions.length > 0 && !readOnly && (
        <div className="flex flex-wrap gap-2" aria-label="Gợi ý bước tiếp theo">
          {suggestions.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onQuickReply(q)}
              className="inline-flex items-center gap-2 rounded-pill border border-line bg-surface px-4 py-2.5 type-body-m hover:border-ink"
            >
              <CornerDownRight className="size-3.5 text-ink-tertiary" aria-hidden />
              {q}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/** Chữ của Vingo hiện dần như đang gõ (model có thể nhả cả đoạn trong vài trăm ms), `**đậm**` đang gõ dở vẫn in đậm. */
function AssistantText({
  text,
  live,
  streaming,
  onGrow,
}: {
  text: string
  live: boolean
  streaming: boolean
  onGrow?: () => void
}) {
  const { text: shown, typing } = useTypewriter(text, { live, streaming })
  useEffect(() => {
    if (typing) onGrow?.()
  }, [shown, typing, onGrow])
  const openBold = typing && (shown.match(/\*\*/g)?.length ?? 0) % 2 === 1
  return (
    <p className="type-body-m text-[15px] whitespace-pre-wrap text-ink">
      <RichText text={openBold ? `${shown}**` : shown} />
    </p>
  )
}

/** Việc agent đang làm theo tên tool (frame `progress.tool`), viết cho người mua. Tool chưa có ở đây rơi về câu theo `step`. */
const TOOL_LABELS: Record<string, string> = {
  search_events: 'Đang tìm sự kiện…',
  get_event: 'Đang xem chi tiết sự kiện…',
  list_event_showtimes: 'Đang xem các suất của sự kiện…',
  get_availability: 'Đang kiểm tra chỗ còn trống…',
  get_seatmap: 'Đang xem sơ đồ ghế…',
  suggest_seats: 'Đang tìm ghế phù hợp…',
  get_me: 'Đang kiểm tra thông tin của bạn…',
  list_my_orders: 'Đang tra đơn của bạn…',
  get_order: 'Đang tra đơn của bạn…',
  get_payment: 'Đang kiểm tra thanh toán…',
  list_my_tickets: 'Đang tra vé của bạn…',
  propose_hold_seats: 'Đang chuẩn bị giữ ghế…',
  propose_create_payment: 'Đang chuẩn bị thanh toán…',
  propose_cancel_order: 'Đang chuẩn bị huỷ đơn…',
  propose_resend_my_ticket: 'Đang chuẩn bị gửi lại vé…',
  confirm_pending_action: 'Đang thực hiện thao tác bạn đã đồng ý…',
  reject_pending_action: 'Đang huỷ đề xuất…',
}

const PROGRESS_LABELS: Record<string, string> = {
  SEARCHING: 'Đang tìm sự kiện…',
  READING: 'Đang tra thông tin…',
  PROPOSING: 'Đang chuẩn bị đề xuất…',
  EXECUTING: 'Đang thực hiện…',
}

/** Chữ trạng thái: gõ dần mỗi khi đổi câu, kèm vệt sáng chạy qua để thấy Vingo đang làm việc. */
function StatusText({ text }: { text: string }) {
  const { text: shown } = useTypewriter(text, { live: true, streaming: false })
  return <span className="vg-shimmer type-body-m">{shown}</span>
}

/** Mỗi câu trạng thái được giữ tối thiểu ngần này ms trước khi đổi, để tool chạy nhanh vẫn kịp đọc. */
const STATUS_MIN_HOLD_MS = 900

/** Trả về `label` nhưng không đổi quá nhanh: câu mới phải đợi câu trước hiện đủ STATUS_MIN_HOLD_MS. */
function useHeldLabel(label: string): string {
  const [shown, setShown] = useState(label)
  const since = useRef(Date.now())
  useEffect(() => {
    if (label === shown) return
    const wait = Math.max(0, STATUS_MIN_HOLD_MS - (Date.now() - since.current))
    const timer = window.setTimeout(() => {
      since.current = Date.now()
      setShown(label)
    }, wait)
    return () => window.clearTimeout(timer)
  }, [label, shown])
  return shown
}

/** Mascot + bước agent đang làm, hiện trong lúc chờ trả lời và biến mất khi xong lượt. */
function ThinkingRow({ progress, tool, answering }: { progress?: string; tool?: string; answering?: boolean }) {
  // Chưa có bước cụ thể từ agent: sau vài giây đổi sang câu "đang suy nghĩ" để người dùng biết vẫn đang chạy.
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 3000)
    return () => window.clearTimeout(timer)
  }, [])
  const label = useHeldLabel(
    (answering && 'Đang trả lời…') ||
      (tool && TOOL_LABELS[tool]) ||
      (progress && PROGRESS_LABELS[progress]) ||
      (slow ? 'Đang suy nghĩ câu trả lời…' : 'Đang phân tích yêu cầu…'),
  )
  return (
    <div role="status" aria-label="Vingo đang trả lời" className="flex items-center gap-2 px-1">
      <MascotLive mood={progress ? 'working' : 'thinking'} className="h-12 w-auto select-none" />
      <StatusText key={label} text={label} />
    </div>
  )
}
