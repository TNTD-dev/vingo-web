import { StatusPill, type PillTone } from '@/design/StatusPill'
import { formatVnd } from '@/lib/money'
import { formatHm } from '@/lib/time'

import { parsePaymentStatus } from './listPayloads'
import type { BlockProps } from './types'

type View = { pill: string; tone: PillTone; title: string; note: (expiresAt?: string) => string | undefined }

const VIEWS: Record<string, View> = {
  OPEN: {
    pill: 'CHƯA THANH TOÁN',
    tone: 'neutral',
    title: 'Đơn chưa thanh toán',
    note: (at) => (at ? `Giữ chỗ đến ${formatHm(at)}.` : undefined),
  },
  SUCCEEDED: {
    pill: 'ĐÃ NHẬN THANH TOÁN',
    tone: 'success',
    title: 'Đã nhận thanh toán',
    note: () => 'Vé sẽ được phát hành sau khi hệ thống xác nhận.',
  },
  NEEDS_REVIEW: {
    pill: 'ĐANG KIỂM TRA',
    tone: 'warning',
    title: 'Giao dịch đang được kiểm tra',
    note: () => 'Liên hệ hỗ trợ, không thanh toán lại.',
  },
  FAILED: failed(),
  EXPIRED: failed(),
  REJECTED: failed(),
}

function failed(): View {
  return {
    pill: 'KHÔNG THÀNH CÔNG',
    tone: 'danger',
    title: 'Thanh toán không thành công',
    note: () => 'Liên hệ hỗ trợ để được kiểm tra giao dịch.',
  }
}

/** Block `PaymentStatus` (Figma Block/PaymentStatus): kết quả `get_payment`. Chỉ hiển thị, không có thao tác ghi. */
export function PaymentStatus({ block }: BlockProps) {
  const p = parsePaymentStatus(block)
  if (!p.status) return null
  const v = VIEWS[p.status] ?? {
    pill: p.status,
    tone: 'neutral' as const,
    title: 'Trạng thái thanh toán',
    note: () => undefined,
  }
  const note = v.note(p.expiresAt)
  return (
    <article aria-label="Trạng thái thanh toán" className="w-full max-w-[420px] rounded-lg bg-muted/60 p-1.5">
      <div className="space-y-3 rounded-md bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="type-mono-small text-ink-tertiary">THANH TOÁN</span>
          <StatusPill label={v.pill} tone={v.tone} />
        </div>
        <h3 className="text-[18px] leading-snug font-medium">{v.title}</h3>
        {note && <p className="type-caption text-ink-secondary">{note}</p>}
        <dl className="space-y-2 border-t border-line pt-3">
          <div className="flex items-center justify-between gap-2">
            <dt className="type-caption text-ink-secondary">Thanh toán</dt>
            <dd>
              <StatusPill label={p.status} tone={v.tone} />
            </dd>
          </div>
          {p.amount !== undefined && (
            <div className="flex items-center justify-between gap-2">
              <dt className="type-caption text-ink-secondary">Tổng tiền</dt>
              <dd className="type-body-m-strong">{formatVnd(p.amount)}</dd>
            </div>
          )}
        </dl>
      </div>
    </article>
  )
}
