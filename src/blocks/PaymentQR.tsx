import { Check } from 'lucide-react'

import { parsePaymentQr, type PaymentQrPayload } from '@/blocks/payloads'
import type { BlockProps } from '@/blocks/types'
import { StatusPill, type PillTone } from '@/design/StatusPill'
import { formatCountdown, paymentTimePercent, useCountdown } from '@/lib/countdown'
import { formatVnd } from '@/lib/money'

const STATUS: Record<PaymentQrPayload['status'], { label: string; tone: PillTone }> = {
  PENDING: { label: 'CHỜ THANH TOÁN', tone: 'warning' },
  PAID: { label: 'ĐÃ THANH TOÁN', tone: 'success' },
  EXPIRED: { label: 'HẾT HẠN', tone: 'neutral' },
  FAILED: { label: 'THẤT BẠI', tone: 'neutral' },
}

/**
 * Block `PaymentQR` (tên giữ theo contract): thanh toán bằng cách chuyển sang cổng VNPay, không hiện mã QR trong chat.
 * Số tiền lấy từ API, đếm ngược hạn giữ ghế. Kết quả thanh toán chỉ chốt qua IPN/querydr ở backend;
 * vé phát hành sẽ về lại hội thoại qua stream. Đã thanh toán thì thu gọn thành một dòng.
 */
export function PaymentQR({ block, onBlockEvent, readOnly, orderPaid }: BlockProps) {
  const p = parsePaymentQr(block)
  const paid = orderPaid || p.status === 'PAID'
  const left = useCountdown(!paid && p.status === 'PENDING' ? p.expiresAt : undefined)
  const status = STATUS[left === 0 ? 'EXPIRED' : p.status]
  const pending = p.status === 'PENDING' && left !== 0
  const gateway = p.paymentUrl?.startsWith('https://') ? p.paymentUrl : undefined
  const amount = p.totalAmount === undefined ? undefined : formatVnd(p.totalAmount)

  if (paid) {
    return (
      <section
        aria-label="Thanh toán VNPay"
        className="flex w-full max-w-[440px] items-center gap-2 rounded-md border border-line bg-surface px-3.5 py-2.5"
      >
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-success text-on-ink">
          <Check className="size-4" aria-hidden />
        </span>
        <p className="min-w-0 flex-1 type-body-m-strong wrap-anywhere">
          Đã thanh toán{amount && ` ${amount}`}
          {p.orderCode && ` · ${p.orderCode}`}
        </p>
        <StatusPill label="PAID" tone={STATUS.PAID.tone} />
      </section>
    )
  }

  return (
    <section
      aria-label="Thanh toán VNPay"
      className="w-full max-w-[440px] rounded-lg border border-line bg-surface p-5"
    >
      <header className="flex items-center justify-between gap-2">
        <span className="rounded-[6px] bg-canvas px-2 py-1 type-mono-label">VNPAY</span>
        <StatusPill label={status.label} tone={status.tone} />
      </header>
      <div className="mt-4">
        {p.orderCode && <p className="type-caption text-ink-tertiary">Đơn {p.orderCode}</p>}
        {amount && <p className="type-h2">{amount}</p>}
      </div>
      {pending && (
        <div className="mt-4 space-y-3">
          {left !== undefined && (
            <div className="space-y-2">
              <div className="h-1.5 overflow-hidden rounded-pill bg-canvas" aria-hidden>
                <div className="h-full rounded-pill bg-warning" style={{ width: `${paymentTimePercent(left)}%` }} />
              </div>
              <p className="type-caption text-ink-secondary" aria-live="off">
                Còn {formatCountdown(left)} để thanh toán · hết giờ ghế được trả lại
              </p>
            </div>
          )}
          {gateway && (
            <a
              href={gateway}
              className="block w-full rounded-pill bg-ink px-4 py-3 text-center type-body-m-strong text-on-ink"
            >
              Mở VNPay để thanh toán
            </a>
          )}
          <div className="flex items-center justify-between gap-3">
            <p className="type-caption text-ink-tertiary">QR ngân hàng · ATM · Visa/Mastercard</p>
            <button
              type="button"
              disabled={readOnly || !onBlockEvent}
              onClick={() => onBlockEvent?.('payment.cancel', { order_id: p.orderId }, 'Huỷ đơn giúp mình')}
              className="shrink-0 type-caption underline disabled:opacity-60"
            >
              Huỷ đơn
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
