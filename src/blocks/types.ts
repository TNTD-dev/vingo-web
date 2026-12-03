import type { seatLayoutResultContext } from '@/features/chat/seatLayoutResult'
import type { EventSubmission } from '@/blocks/eventPayloads'
import type { VenueSetupDetails, VenueSetupProposal } from '@/features/chat/adminChatTransport'
import type { DecisionDetails } from '@/features/chat/adminChatTransport'
import type { ChatBlock } from '@/features/chat/chatApi'

/** Trạng thái một ConfirmAction sau khi người dùng quyết định. */
export type ActionState = 'confirming' | 'confirmed' | 'rejected' | 'expired' | 'failed'

export type BlockProps = {
  block: ChatBlock
  pricingFormHistory?: { replaced?: boolean; previousId?: string }
  onEventDraft?: (text: string, draft: EventSubmission) => boolean
  onQuickReply?: (text: string) => void
  eventResultId?: string
  onVenueDraft?: (
    draft: VenueSetupDetails,
    files: File[],
    replaces?: VenueSetupProposal,
  ) => Promise<VenueSetupProposal | undefined>
  awaiting?: boolean
  seatLayoutResultContext?: ReturnType<typeof seatLayoutResultContext>
  /**
   * Gửi thao tác trên block về agent (POST sendMessage với block_event).
   * `label` (nếu có) hiện như một tin của người dùng trong hội thoại.
   */
  onBlockEvent?: (type: string, payload: Record<string, unknown>, label?: string) => void
  /** Trạng thái các ConfirmAction đã bấm, theo action_id. */
  actionState?: Record<string, ActionState>
  /** Người dùng bấm Đồng ý / Từ chối trên ConfirmAction. */
  onDecide?: (actionId: string, decision: 'confirm' | 'reject', details?: DecisionDetails) => void
  /** Đơn đã thanh toán (nhận order.paid / ticket.issued): QR hết tác dụng. */
  orderPaid?: boolean
  /** Chưa đăng nhập: xem được nhưng không bấm được thao tác ghi. */
  readOnly?: boolean
  /** Sơ đồ mới nhất vừa về từ stream buyer. */
  autoOpenSeatMap?: boolean
  /** Copilot tiếp tục dùng lưới ghế nhúng trong hội thoại. */
  adminSeatMap?: boolean
  /** Admin Copilot: block có chỉnh sửa chưa gửi đi (bảng, form, ghế); ConfirmAction cùng tin nhắn bị khoá tới khi cập nhật. */
  onDirtyChange?: (dirty: boolean) => void
  /** ConfirmAction đang lệch với lựa chọn trên block phía trên: chưa cho duyệt. */
  stale?: boolean
}
