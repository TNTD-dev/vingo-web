import { Check, Clock, ShieldCheck, X } from 'lucide-react'
import { useContext, useState } from 'react'

import { sameSeatChoice } from '@/features/chat/seatSelectionSync'
import { useChatSidePanel } from '@/features/chat/sidePanel'
import { AuthContext } from '@/auth/auth-context'
import { Button } from '@/design/ui/button'
import { cn } from '@/lib/cn'
import { toE164Phone } from '@/lib/phone'
import { isEmail, isVnPhone } from '@/lib/validate'

import { EventConfirmation } from '@/blocks/EventConfirmation'
import { SeatLayoutConfirmation } from '@/blocks/SeatLayoutConfirmation'
import { parseConfirmAction } from '@/blocks/payloads'
import { usePricingProposal } from '@/blocks/usePricingProposal'
import type { BlockProps } from '@/blocks/types'

/**
 * Block `ConfirmAction` (Figma 10:137): agent đề xuất thao tác ghi (giữ ghế, tạo thanh toán…),
 * chỉ gọi API khi người dùng bấm "Đồng ý". Quyết định đi qua `onDecide`, block không tự gọi API.
 */
export function ConfirmAction({ block, actionState, onDecide, readOnly, stale, awaiting, onEventDraft }: BlockProps) {
  const p = parseConfirmAction(block)
  const seatSelection = useChatSidePanel()?.seatSelection
  const holdEdited =
    !!seatSelection?.proposal &&
    seatSelection.proposal.actionId === p.actionId &&
    !sameSeatChoice(seatSelection.current, seatSelection.proposal)
  const hold = p.kind === 'HOLD_SEATS'
  const payment = p.kind === 'CREATE_PAYMENT'
  const buyerCard = hold || payment
  const [phrase, setPhrase] = useState('')
  const [editingBuyer, setEditingBuyer] = useState(false)
  // Tạo thanh toán cần thông tin người mua (agent gửi form: BUYER); điền sẵn từ hồ sơ nếu có.
  const user = useContext(AuthContext)?.user
  const [buyer, setBuyer] = useState({
    full_name: user?.full_name ?? '',
    email: user?.email ?? '',
    phone: user?.phone ?? '',
  })
  const buyerError =
    p.form !== 'BUYER'
      ? {}
      : {
          full_name: buyer.full_name.trim() ? undefined : 'Nhập họ tên người nhận vé.',
          email: isEmail(buyer.email) ? undefined : 'Email chưa đúng.',
          phone: isVnPhone(buyer.phone) ? undefined : 'Số điện thoại chưa đúng.',
        }
  const buyerInvalid = Object.values(buyerError).some(Boolean)
  const compactBuyer = payment && p.form === 'BUYER' && !buyerInvalid && !editingBuyer

  const state = p.actionId ? actionState?.[p.actionId] : undefined
  const resolved = state === 'confirmed' || state === 'rejected' || state === 'expired'
  const busy = state === 'confirming'
  const disabled = readOnly || busy || !p.actionId || !onDecide || !!stale
  const pricingEdited = usePricingProposal(block, p.actionId, !!(disabled || resolved || awaiting), onEventDraft)

  function decide(decision: 'confirm' | 'reject') {
    if (!p.actionId || (decision === 'confirm' && pricingEdited)) return
    if (p.version) {
      const needBuyer = decision === 'confirm' && p.form === 'BUYER'
      if (needBuyer && buyerInvalid) return
      onDecide?.(p.actionId, decision, {
        version: p.version,
        confirmPhrase: p.confirmPhrase ? phrase : undefined,
        ...(needBuyer
          ? {
              buyer: {
                full_name: buyer.full_name.trim(),
                email: buyer.email.trim(),
                // Backend chỉ nhận số dạng quốc tế (+84...), form cho nhập số dạng 0xxxxxxxxx.
                phone: toE164Phone(buyer.phone),
              },
            }
          : {}),
      })
    } else onDecide?.(p.actionId, decision)
  }
  if (buyerCard && resolved) {
    const confirmed = state === 'confirmed'
    const label = confirmed ? 'Đã đồng ý' : state === 'rejected' ? 'Đã từ chối' : 'Đề xuất đã hết hạn'
    return (
      <section
        aria-label="Cần bạn xác nhận"
        className="flex w-full max-w-[440px] items-center gap-2 rounded-md border border-line bg-surface px-3.5 py-2.5"
      >
        <span
          className={cn(
            'grid size-6 shrink-0 place-items-center rounded-full',
            confirmed ? 'bg-success text-on-ink' : 'bg-muted',
          )}
        >
          {confirmed ? <Check className="size-4" aria-hidden /> : <X className="size-4" aria-hidden />}
        </span>
        <p className="min-w-0 type-body-m-strong wrap-anywhere">
          {label} · {p.title}
        </p>
      </section>
    )
  }

  return (
    <section
      id={hold && p.actionId ? `seat-hold-${p.actionId}` : undefined}
      aria-label="Cần bạn xác nhận"
      className={cn(
        'w-full rounded-lg border-2 bg-surface p-5',
        buyerCard ? 'max-w-[440px] border-agent shadow-agent-glow' : 'max-w-[420px]',
        !buyerCard && (resolved ? 'border-line' : 'border-agent shadow-agent-glow/40'),
      )}
    >
      <header className="flex items-center gap-2.5">
        <span className={cn('flex size-6 items-center justify-center rounded-full bg-agent', buyerCard && 'shrink-0')}>
          <ShieldCheck className="size-3.5" aria-hidden />
        </span>
        <span className="type-mono-label text-ink-secondary">
          {buyerCard ? 'CẦN BẠN XÁC NHẬN' : 'Cần bạn xác nhận'}
        </span>
        {buyerCard && (
          <span className="ml-auto shrink-0 type-mono-small text-ink-secondary">BƯỚC {hold ? 1 : 2} / 2</span>
        )}
      </header>
      <h3 className="mt-3 type-h4">{p.title}</h3>
      {(p.kind === 'PUBLISH_EVENT' || p.kind === 'UPDATE_EVENT_PRICING') && <EventConfirmation block={block} />}
      {buyerCard && p.order && (
        <div className="mt-4 space-y-2">
          <div className="flex items-center gap-3">
            {p.order.imageUrl && (
              <img src={p.order.imageUrl} alt="" className="size-12 shrink-0 rounded-sm object-cover" />
            )}
            <div className="min-w-0 wrap-anywhere">
              {p.order.eventTitle && <p className="type-body-m-strong">{p.order.eventTitle}</p>}
              {p.order.subtitle && <p className="type-caption text-ink-secondary">{p.order.subtitle}</p>}
            </div>
          </div>
          {p.order.seats.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Ghế đã chọn">
              {p.order.seats.map((seat, index) => (
                <li
                  key={index}
                  className="flex items-center gap-1.5 rounded-pill bg-canvas px-2.5 py-1 type-mono-small"
                >
                  <span className="size-1.5 shrink-0 rounded-full bg-ink" aria-hidden />
                  {[p.order?.zone, seat].filter(Boolean).join(' · ')}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {p.kind === 'SEAT_LAYOUT' && <SeatLayoutConfirmation block={block} />}
      {p.kind !== 'UPDATE_EVENT_PRICING' && p.rows.length > 0 && (
        <dl className="mt-4 space-y-2 rounded-md bg-canvas p-4 text-sm">
          {p.rows.map((r) => (
            <div key={r.label} className="grid grid-cols-[max-content_minmax(0,1fr)] items-baseline gap-x-6">
              <dt className="type-caption whitespace-nowrap text-ink-secondary">{r.label}</dt>
              <dd
                className={cn(
                  'min-w-0 text-right text-pretty wrap-break-word',
                  r.strong ? 'type-h4' : 'type-body-m text-ink',
                )}
              >
                {r.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {hold && (
        <p className="mt-3 flex items-start gap-2 type-caption text-ink-secondary">
          <Clock className="size-4 shrink-0" aria-hidden />
          Giữ trong 10 phút. Hết hạn chưa thanh toán, ghế được trả lại.
        </p>
      )}
      <div className="mt-4">
        {resolved ? (
          <p
            className={cn(
              'flex items-center gap-2 type-body-m-strong',
              state === 'confirmed' ? 'text-success' : 'text-ink-secondary',
            )}
          >
            {state === 'confirmed' ? <Check className="size-4" aria-hidden /> : <X className="size-4" aria-hidden />}
            {state === 'confirmed'
              ? 'Đã đồng ý'
              : state === 'rejected'
                ? 'Đã từ chối'
                : 'Đề xuất đã hết hạn hoặc đã được xử lý'}
          </p>
        ) : (
          <>
            {compactBuyer && (
              <div className="mb-3 flex items-center gap-2.5 rounded-md border border-line p-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-on-ink" aria-hidden>
                  {buyer.full_name.trim().charAt(0).toLocaleUpperCase('vi')}
                </span>
                <div className="min-w-0 flex-1 wrap-anywhere">
                  <p className="type-body-m-strong">{buyer.full_name}</p>
                  <p className="type-caption text-ink-secondary">
                    {buyer.email} · {maskBuyerPhone(buyer.phone)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setEditingBuyer(true)}
                  className="shrink-0 type-body-m-strong underline disabled:opacity-60"
                >
                  Sửa
                </button>
              </div>
            )}
            {p.form === 'BUYER' && !compactBuyer && (
              <fieldset className="mb-3 space-y-2 text-sm" disabled={disabled}>
                <legend className="mb-1 type-caption text-ink-secondary">Thông tin người nhận vé</legend>
                {(
                  [
                    ['full_name', 'Họ tên', 'name', 'text'],
                    ['email', 'Email', 'email', 'email'],
                    ['phone', 'Số điện thoại', 'tel', 'tel'],
                  ] as const
                ).map(([key, label, autoComplete, type]) => (
                  <label key={key} className="block">
                    {label}
                    <input
                      type={type}
                      autoComplete={autoComplete}
                      className="mt-1 w-full rounded-md border border-line bg-canvas px-3 py-2"
                      value={buyer[key]}
                      onChange={(event) => {
                        if (payment) setEditingBuyer(true)
                        setBuyer((cur) => ({ ...cur, [key]: event.target.value }))
                      }}
                    />
                    {buyer[key] !== '' && buyerError[key] && (
                      <span role="alert" className="mt-1 block type-caption text-danger">
                        {buyerError[key]}
                      </span>
                    )}
                  </label>
                ))}
              </fieldset>
            )}
            {p.confirmPhrase && (
              <label className="mb-3 block text-sm">
                Gõ lại <strong>{p.confirmPhrase}</strong> để xác nhận
                <input
                  className="mt-1 w-full rounded-md border border-line bg-canvas px-3 py-2"
                  aria-label="Cụm xác nhận"
                  value={phrase}
                  disabled={disabled}
                  onChange={(event) => setPhrase(event.target.value)}
                />
              </label>
            )}
            {payment && (
              <div className="mb-3 flex items-center gap-2 type-caption text-ink-secondary">
                <span className="rounded-sm border border-line px-2 py-1 type-mono-label text-ink">VNPAY</span>
                QR ngân hàng · Thẻ ATM · Visa/Mastercard
              </div>
            )}
            <div className={cn('flex flex-wrap gap-2.5', buyerCard && 'flex-col')}>
              <Button
                type="button"
                disabled={
                  disabled ||
                  holdEdited ||
                  pricingEdited ||
                  (!!p.confirmPhrase && phrase !== p.confirmPhrase) ||
                  buyerInvalid
                }
                onClick={() => decide('confirm')}
                className={cn(
                  'h-auto rounded-pill bg-ink px-5 py-3 text-on-ink hover:bg-ink-raised',
                  buyerCard && 'w-full',
                )}
              >
                {busy ? 'Đang xử lý…' : p.confirmLabel}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={disabled}
                onClick={() => decide('reject')}
                className="h-auto rounded-pill border-line bg-surface px-5 py-3"
              >
                {p.rejectLabel}
              </Button>
            </div>
            {holdEdited && !readOnly && (
              <p className="mt-2 type-caption text-ink-secondary">
                Bạn đã đổi lựa chọn. Bấm “Cập nhật đề xuất” trên sơ đồ ghế trước khi xác nhận.
              </p>
            )}
            {pricingEdited && !readOnly && (
              <p className="mt-2 type-caption text-ink-secondary">
                Cập nhật đề xuất hoặc bỏ thay đổi trên sơ đồ để tiếp tục.
              </p>
            )}
            {stale && !readOnly && (
              <p className="mt-2 type-caption text-ink-secondary">
                Bạn đã đổi lựa chọn phía trên. Bấm “Cập nhật” để Vingo tính lại trước khi duyệt.
              </p>
            )}
            {readOnly && <p className="mt-2 type-caption text-ink-secondary">Đăng nhập để đồng ý.</p>}
            {state === 'failed' && (
              <p role="alert" className="mt-2 type-caption text-danger">
                Chưa xử lý được, bạn thử lại nhé.
              </p>
            )}
          </>
        )}
      </div>
    </section>
  )
}

function maskBuyerPhone(phone: string): string {
  const local = toE164Phone(phone).replace(/^\+84/, '0')
  return `${local.slice(0, 2)}•• ••• ${local.slice(-3)}`
}
