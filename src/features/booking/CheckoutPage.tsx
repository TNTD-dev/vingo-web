import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronsRight, Clock } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'

import { useListAttendees } from '@/api/generated/endpoints/attendees/attendees'
import { cancelOrder, getGetOrderQueryKey, holdSeats } from '@/api/generated/endpoints/booking/booking'
import { createPayment } from '@/api/generated/endpoints/payment/payment'
import type { Buyer, Order } from '@/api/generated/model'
import { newIdempotencyKey } from '@/api/idempotency'
import { profileFieldErrors } from '@/lib/profileErrors'
import { isApiError } from '@/api/problem'
import { useAuth } from '@/auth/auth-context'
import { ArrowButton } from '@/design/ArrowButton'
import { Mascot } from '@/design/Mascot'
import {
  QuantumBlueprintRail,
  QuantumClamps,
  QuantumGyroCompass,
  QuantumTelemetryStrip,
  trackQuantumSpotlight,
} from '@/design/QuantumAssembly'
import vnpayLogo from '@/design/brand/vnpay.png'
import { icons } from '@/design/icons'
import { StatusBadge } from '@/design/StatusBadge'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/design/ui/dialog'
import { Skeleton } from '@/design/ui/skeleton'
import { cn } from '@/lib/cn'
import { formatCountdown, remainingSeconds } from '@/lib/countdown'
import { formatVnd } from '@/lib/money'
import { formatEventDateTime, formatTimeRange } from '@/lib/time'
import { useNow } from '@/lib/useNow'

import {
  hasErrors,
  isSafePaymentUrl,
  toBuyer,
  validateProfile,
  type ProfileDraft,
  type ProfileErrors,
} from './checkoutForm'
import { rememberPayingOrder } from './paymentReturn'
import { Steps } from './Steps'
import { useOrderPolling } from './useOrderPolling'

// B4 · Thanh toán và B4b · Chờ thanh toán VNPay (Figma 03 · Buyer). Trang chỉ tạo thanh toán rồi chờ;
// trạng thái đơn đổi qua IPN, web theo dõi qua polling có jitter (chu kỳ 20 giây).
export default function CheckoutPage() {
  const { orderId = '' } = useParams()
  const navigate = useNavigate()

  const order = useOrderPolling(orderId)
  const status = order.data?.status

  // Đơn đã thanh toán (hoặc cần duyệt) → sang màn thành công / chi tiết đơn.
  useEffect(() => {
    if (status === 'PAID') navigate(`/orders/${orderId}/success`, { replace: true })
    else if (status === 'NEEDS_REVIEW') navigate(`/orders/${orderId}`, { replace: true })
  }, [status, orderId, navigate])

  if (order.isPending) return <CheckoutSkeleton />
  if (!order.data) {
    const missing = isApiError(order.error, 'NOT_FOUND') || isApiError(order.error, 'FORBIDDEN')
    return (
      <Message
        title={missing ? 'Không tìm thấy đơn hàng' : 'Không tải được đơn hàng'}
        hint={missing ? 'Đơn không tồn tại hoặc không thuộc tài khoản này.' : 'Kiểm tra kết nối rồi thử lại.'}
        action={missing ? undefined : { label: 'Thử lại', onClick: () => void order.refetch() }}
        link={{ to: '/orders', label: 'Đơn hàng của tôi' }}
      />
    )
  }
  if (status !== 'PENDING' && status !== 'EXPIRED') return <ExpiredMessage order={order.data} />
  return <Checkout key={orderId} order={order.data} />
}

function seatLabel(item: NonNullable<Order['items']>[number]) {
  return item.row && item.number != null ? `${item.row}-${item.number}` : undefined
}

function Checkout({ order }: { order: Order }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const orderId = order.id ?? ''
  const now = useNow()
  const left = order.expires_at ? remainingSeconds(order.expires_at, now) : 0
  const expired = order.status === 'EXPIRED' || left === 0
  const items = order.items ?? []

  // ---- người nhận vé của đơn ----
  const { user } = useAuth()
  const attendees = useListAttendees()
  const [selectedId, setSelectedId] = useState('')
  const prefill: ProfileDraft = {
    full_name: order.buyer?.full_name ?? user?.full_name ?? '',
    phone: order.buyer?.phone ?? user?.phone ?? '',
    email: order.buyer?.email ?? user?.email ?? '',
  }
  const [draft, setDraft] = useState<ProfileDraft>()
  const values: ProfileDraft = draft ?? prefill
  const [errors, setErrors] = useState<ProfileErrors>({})
  const [open, setOpen] = useState(false)
  const keyRef = useRef<{ sig: string; key: string }>(undefined)

  function updateRecipient(fields: Partial<ProfileDraft>, id = '') {
    setSelectedId(id)
    setDraft({ ...values, ...fields })
    const nextErrors = { ...errors }
    for (const field of Object.keys(fields) as (keyof ProfileDraft)[]) delete nextErrors[field]
    setErrors(nextErrors)
  }

  function chooseAttendee(id: string) {
    const profile = attendees.data?.find((item) => item.id === id)
    if (!profile) return
    updateRecipient(
      {
        full_name: profile.full_name,
        ...(profile.email && { email: profile.email }),
        ...(profile.phone && { phone: profile.phone }),
      },
      id,
    )
  }

  // ---- thanh toán ----
  const pay = useMutation({
    mutationFn: ({ buyer, key }: { buyer: Buyer; key: string }) => {
      // Không gửi method: người mua chọn QR / thẻ ATM / thẻ quốc tế ngay trên trang VNPay.
      return createPayment(orderId, { buyer }, { headers: { 'Idempotency-Key': key } })
    },
    onSuccess: () => setOpen(true),
    onError: (error) => {
      // Lỗi mạng/5xx/429: giữ khoá để lần bấm lại là retry của cùng thao tác. Lỗi nghiệp vụ: bỏ khoá.
      if (isApiError(error) && error.status < 500 && error.status !== 429) keyRef.current = undefined
      if (isApiError(error, 'HOLD_EXPIRED') || isApiError(error, 'ORDER_STATE_INVALID')) {
        toast.error('Đơn không còn giữ chỗ. Hãy chọn ghế lại.')
        void queryClient.invalidateQueries({ queryKey: getGetOrderQueryKey(orderId) })
      } else if (isApiError(error, 'VALIDATION_ERROR')) {
        const found = profileFieldErrors(error)
        if (hasErrors(found)) setErrors(found)
        toast.error('Thông tin người nhận vé chưa hợp lệ. Vui lòng kiểm tra lại.')
      } else if (isApiError(error, 'PROFILE_REQUIRED')) {
        toast.error('Cần điền thông tin người nhận vé trước khi thanh toán.')
      } else if (isApiError(error) && error.status === 429) {
        toast.error('Bạn thao tác quá nhanh. Đợi vài giây rồi thử lại.')
      } else {
        toast.error('Chưa tạo được thanh toán. Vui lòng thử lại.')
      }
    },
  })
  const intent = pay.data

  const cancel = useMutation({
    mutationFn: () => cancelOrder(orderId),
    onSuccess: () => {
      toast.success('Đã huỷ đơn và nhả ghế')
      navigate(order.event?.id ? `/events/${order.event.id}` : '/events', { replace: true })
    },
    onError: (error) => {
      if (isApiError(error, 'ORDER_STATE_INVALID')) {
        void queryClient.invalidateQueries({ queryKey: getGetOrderQueryKey(orderId) })
      } else toast.error('Chưa huỷ được đơn. Vui lòng thử lại.')
    },
  })

  function submit() {
    const found = validateProfile(values)
    setErrors(found)
    if (hasErrors(found)) return
    const buyer = toBuyer(values)
    const sig = JSON.stringify([orderId, buyer])
    if (keyRef.current?.sig !== sig) {
      keyRef.current = { sig, key: newIdempotencyKey() }
    } else if (intent?.order_id === orderId) {
      setOpen(true)
      return
    }
    pay.mutate({ buyer, key: keyRef.current.key })
  }

  function openGateway() {
    if (isSafePaymentUrl(intent?.payment_url)) {
      rememberPayingOrder({ id: orderId, code: order.code })
      window.location.assign(intent.payment_url)
    } else toast.error('Liên kết thanh toán không hợp lệ. Vui lòng thử lại.')
  }

  const total = order.total_amount
  const seatNames = items.map(seatLabel).filter(Boolean)
  const holdText = seatNames.length
    ? `Ghế ${seatNames.join(', ')} đang được giữ cho bạn`
    : `${items.reduce((s, i) => s + (i.quantity ?? 1), 0)} vé khu đứng đang được giữ cho bạn`

  return (
    <div className="flex flex-col gap-7">
      <header className="qm-assemble qm-horizon-laser flex flex-wrap items-end justify-between gap-4 border-b border-cyan-400/16 pb-5">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <QuantumTelemetryStrip sector="SECTOR 04 // ATOMIC SETTLEMENT" status="TLS 1.3 // LOCKED" />
            <p className="type-mono-label text-agent">
              {'// ĐƠN '}
              {order.code ? `#${order.code}` : ''} · {order.status}
            </p>
          </div>
          <h1 className="cosmic-display cosmic-text-platinum type-h1 font-bold">Thanh toán</h1>
        </div>
        <Steps current={2} />
      </header>

      <div
        className={cn(
          'qm-assemble relative flex flex-col gap-3 overflow-hidden rounded-[22px] px-5 py-4',
          expired ? 'bg-danger text-on-ink' : 'cosmic-card border-cyan-400/35 text-foreground',
        )}
      >
        {!expired && <QuantumClamps variant="lime" />}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <div className="flex items-center gap-3">
            <span className="relative flex size-9 shrink-0 items-center justify-center rounded-pill bg-agent shadow-[0_0_18px_rgb(34_211_238/0.45)]">
              {!expired && (
                <span
                  aria-hidden="true"
                  className="cosmic-spin-reverse pointer-events-none absolute -inset-1 rounded-full border border-dashed border-cyan-300/70"
                />
              )}
              <img src={icons.lock} alt="" className="size-4" />
            </span>
            <p className="type-body-m-strong">{expired ? 'Hết thời gian giữ ghế' : holdText}</p>
          </div>
          <div className="flex items-center gap-2.5">
            {order.expires_at && (
              <span className={cn('type-caption', expired ? 'text-on-ink-secondary' : 'text-ink-secondary')}>
                {expired ? 'Đã trả ghế lúc' : 'Hết hạn lúc'} {formatTimeRange(order.expires_at)}
              </span>
            )}
            <span
              className={cn(
                'rounded-[10px] px-3.5 py-1.5 font-mono text-[21px] leading-[1.2] tracking-[-0.01em] tabular-nums',
                expired
                  ? 'bg-black/25 text-on-ink'
                  : 'border border-cyan-300/40 bg-[#030714]/85 text-agent shadow-[0_0_22px_rgb(34_211_238/0.25)]',
              )}
              role="timer"
              aria-label="Thời gian giữ ghế còn lại"
            >
              {formatCountdown(left)}
            </span>
          </div>
        </div>
        {!expired && (
          <div aria-hidden="true" className="relative z-10 h-1.5 w-full overflow-hidden rounded-pill bg-cyan-400/12">
            <div
              className="qm-plasma-bar h-full rounded-pill transition-[width] duration-700"
              style={{ width: `${Math.min(100, Math.max(4, (left / 600) * 100))}%` }}
            />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-6">
          <fieldset
            disabled={pay.isPending}
            onPointerMove={trackQuantumSpotlight}
            className="cosmic-card qm-assemble qm-spotlight relative flex min-w-0 flex-col gap-5 rounded-[24px] p-5 sm:p-7"
          >
            <QuantumClamps />
            <div className="flex items-start justify-between gap-4">
              <h2 className="cosmic-display type-h3 text-foreground">Thông tin người nhận vé</h2>
              <span aria-hidden="true" className="font-mono text-[9px] tracking-[0.16em] text-cyan-300/70 uppercase">
                BIOMETRIC // PASS
              </span>
            </div>
            {attendees.isSuccess && attendees.data.length > 0 && (
              <label className="flex min-w-0 flex-col gap-2 type-mono-label text-ink-secondary">
                Chọn người nhận đã lưu
                <select
                  value={selectedId}
                  onChange={(e) => chooseAttendee(e.target.value)}
                  className="h-[52px] w-full rounded-[12px] border border-cyan-400/22 bg-[#040918]/90 px-4 type-body-m text-foreground outline-none focus-visible:border-cyan-300 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="" disabled>
                    Chọn người đi xem
                  </option>
                  {attendees.data.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {[profile.full_name, profile.email, profile.phone].filter(Boolean).join(' · ')}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Họ và tên"
                value={values.full_name}
                error={errors.full_name}
                autoComplete="name"
                onChange={(v) => updateRecipient({ full_name: v })}
              />
              <Field
                label="Số điện thoại"
                value={values.phone}
                error={errors.phone}
                autoComplete="tel"
                inputMode="tel"
                onChange={(v) => updateRecipient({ phone: v })}
              />
            </div>
            <Field
              label="Email nhận vé"
              value={values.email}
              error={errors.email}
              autoComplete="email"
              inputMode="email"
              onChange={(v) => updateRecipient({ email: v })}
            />
          </fieldset>

          <section
            onPointerMove={trackQuantumSpotlight}
            className="cosmic-card qm-assemble qm-spotlight relative flex flex-col gap-4 rounded-[24px] p-5 sm:p-7"
          >
            <QuantumClamps variant="plasma" />
            <div className="flex items-center justify-between gap-3">
              <h2 className="cosmic-display type-h3 text-foreground">Phương thức thanh toán</h2>
              <span aria-hidden="true" className="font-mono text-[9px] tracking-[0.16em] text-lime-300/80 uppercase">
                GATEWAY // ENCRYPTED
              </span>
            </div>
            <div className="flex items-center gap-3.5 rounded-[18px] border border-cyan-300/45 bg-linear-to-r from-cyan-400/12 via-indigo-500/8 to-transparent p-[15px] shadow-[0_0_26px_rgb(34_211_238/0.12)]">
              <span className="flex h-11 w-14 shrink-0 items-center justify-center rounded-[12px] border border-white/20 bg-white p-1.5 shadow-[0_0_16px_rgb(255_255_255/0.25)]">
                <img src={vnpayLogo} alt="VNPay" className="max-h-full max-w-full object-contain" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="type-body-m-strong text-foreground">Cổng thanh toán VNPay</span>
                <span className="type-caption text-ink-secondary">
                  Chọn VNPay QR, thẻ ATM nội địa hoặc thẻ quốc tế (Visa, Mastercard, JCB) ở bước tiếp theo
                </span>
              </span>
            </div>
          </section>
        </div>

        <aside
          onPointerMove={trackQuantumSpotlight}
          className="cosmic-card qm-dock qm-spotlight relative flex w-full shrink-0 flex-col gap-[18px] rounded-[24px] p-6 lg:w-[420px]"
        >
          <QuantumClamps variant="lime" />
          <div className="flex items-center gap-3.5">
            {order.event?.poster_url ? (
              <img
                src={order.event.poster_url}
                alt=""
                className="size-16 shrink-0 rounded-[12px] border border-cyan-400/25 object-cover"
              />
            ) : (
              <div className="size-16 shrink-0 rounded-[12px] bg-muted" />
            )}
            <div className="flex min-w-0 flex-col gap-1">
              <h2 className="cosmic-display type-h4 text-foreground">{order.event?.title}</h2>
              <p className="type-caption text-ink-secondary">
                {[order.showtime?.starts_at && formatEventDateTime(order.showtime.starts_at), order.event?.venue_name]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          </div>
          <QuantumBlueprintRail />
          <h3 className="type-mono-label text-agent">{'// Chi tiết đơn'}</h3>
          <ul className="flex flex-col gap-2.5">
            {items.map((item) => {
              const seat = seatLabel(item)
              return (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-[12px] border border-cyan-400/16 bg-[#040918]/75 px-3.5 py-2.5"
                >
                  <span className="type-body-m text-ink-secondary">
                    Khu {item.zone}
                    {seat ? ` · ${seat}` : ` · ${item.quantity ?? 1} vé`}
                  </span>
                  <span className="shrink-0 type-body-m-strong text-foreground">
                    {formatVnd((item.unit_price ?? 0) * (item.quantity ?? 1))}
                  </span>
                </li>
              )
            })}
          </ul>
          <QuantumBlueprintRail />
          <div className="flex items-center justify-between">
            <span className="type-body-m text-ink-secondary">Tổng cộng</span>
            <span className="cosmic-display type-h2 font-bold text-agent">
              {total !== undefined ? formatVnd(total) : '—'}
            </span>
          </div>

          <button
            type="button"
            disabled={pay.isPending || expired}
            onClick={submit}
            className="cosmic-pill-light qm-sheen-btn flex items-center gap-5 rounded-[16px] py-[5px] pr-6 pl-[5px] outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="flex h-11 w-12 shrink-0 items-center justify-center rounded-[11px] bg-[#05070d] text-agent">
              <ChevronsRight className="size-5" aria-hidden />
            </span>
            <span className="type-body-m-strong">
              {pay.isPending
                ? 'Đang tạo thanh toán…'
                : `Thanh toán${total !== undefined ? ` ${formatVnd(total)}` : ''}`}
            </span>
          </button>
          <button
            type="button"
            disabled={cancel.isPending || pay.isPending || expired}
            onClick={() => cancel.mutate()}
            className="self-center rounded-sm px-2 py-1 type-body-m text-ink-secondary underline outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            {cancel.isPending ? 'Đang huỷ…' : 'Huỷ đơn và nhả ghế'}
          </button>
          <p className="type-caption text-ink-tertiary">
            Vé chỉ được phát hành sau khi VNPay xác nhận. Vingo không hỗ trợ hoàn tiền hay đổi ghế sau khi thanh toán.
          </p>
        </aside>
      </div>

      <HoldExpiredDialog open={expired} order={order} seatNames={seatNames.filter((n): n is string => !!n)} />

      <WaitingDialog
        open={open && !expired}
        onOpenChange={setOpen}
        total={total}
        left={left}
        onOpenGateway={openGateway}
        onCancel={() => cancel.mutate()}
        cancelling={cancel.isPending}
      />
    </div>
  )
}

function Field({
  label,
  value,
  error,
  onChange,
  ...rest
}: {
  label: string
  value: string
  error?: string
  onChange: (v: string) => void
} & Pick<React.ComponentProps<'input'>, 'autoComplete' | 'inputMode'>) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="type-mono-label text-ink-secondary">
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(
          'h-[52px] w-full rounded-[12px] border bg-[#040918]/90 px-4 type-body-m text-foreground transition-colors outline-none focus-visible:border-cyan-300 focus-visible:ring-2 focus-visible:ring-ring',
          error ? 'border-danger' : 'border-cyan-400/22 hover:border-cyan-300/40',
        )}
        {...rest}
      />
      {error && (
        <p id={`${id}-error`} className="type-caption text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

/** B4b · hộp thoại chờ thanh toán. Chưa vẽ mã QR: dự án chưa có thư viện QR, tạm mở cổng VNPay bằng nút. */
function WaitingDialog({
  open,
  onOpenChange,
  total,
  left,
  onOpenGateway,
  onCancel,
  cancelling,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  total?: number
  left: number
  onOpenGateway: () => void
  onCancel: () => void
  cancelling: boolean
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="cosmic-terminal max-w-[480px] gap-5 overflow-hidden rounded-[24px] p-6">
        <QuantumClamps />
        <QuantumGyroCompass className="pointer-events-none absolute -top-12 -right-12 size-48 opacity-45" />
        <DialogTitle className="cosmic-display relative z-10 type-h3 text-foreground">Thanh toán qua VNPay</DialogTitle>
        <DialogDescription className="sr-only">
          Mở cổng VNPay để hoàn tất thanh toán. Trang sẽ tự cập nhật khi VNPay xác nhận.
        </DialogDescription>
        <div className="relative z-10 flex flex-col gap-5 rounded-[18px] border border-cyan-400/22 bg-[#040918]/85 p-5">
          <div className="flex items-center justify-between">
            <span className="type-mono-small text-agent">VNPAY // QUANTUM UPLINK</span>
            <StatusBadge tone="warning">PENDING</StatusBadge>
          </div>
          <div className="flex flex-col gap-2">
            <span className="type-mono-small text-ink-tertiary">Tổng thanh toán</span>
            <span className="cosmic-display type-h1 text-foreground">
              {total !== undefined ? formatVnd(total) : '—'}
            </span>
            <span className="flex items-center gap-1.5 type-body-m text-warning">
              <Clock className="size-4" /> Còn {formatCountdown(left)} để thanh toán
            </span>
            <p className="type-body-m text-ink-secondary">
              Mở cổng VNPay rồi chọn VNPay QR, thẻ ATM nội địa hoặc thẻ quốc tế.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onOpenGateway}
              className="cosmic-pill-light qm-sheen-btn rounded-pill px-5 py-3 type-body-m-strong outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Mở cổng VNPay
            </button>
            <button
              type="button"
              disabled={cancelling}
              onClick={onCancel}
              className="cosmic-pill-dark rounded-pill px-5 py-3 type-body-m-strong text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
            >
              {cancelling ? 'Đang huỷ…' : 'Huỷ đơn'}
            </button>
          </div>
        </div>
        <output className="flex items-center gap-2 px-1 type-caption text-ink-secondary">
          <span className="size-1.5 rounded-pill bg-warning" />
          Đang chờ VNPay xác nhận… Trang sẽ tự cập nhật khi thanh toán xong.
        </output>
      </DialogContent>
    </Dialog>
  )
}

/** B13a · Hết hạn giữ ghế: hộp thoại phủ lên trang thanh toán, cho giữ lại đúng các ghế cũ hoặc chọn ghế khác. */
function HoldExpiredDialog({ open, order, seatNames }: { open: boolean; order: Order; seatNames: string[] }) {
  const navigate = useNavigate()
  const seatIds = (order.items ?? []).flatMap((i) => (i.seat_id ? [i.seat_id] : []))
  const showtimeId = order.showtime?.id
  const seatsPath =
    order.event?.id && showtimeId ? `/events/${order.event.id}/showtimes/${showtimeId}/seats` : '/events'
  const canRehold = !!showtimeId && seatIds.length > 0 && seatIds.length === (order.items ?? []).length
  const keyRef = useRef<string>(undefined)

  const rehold = useMutation({
    mutationFn: () => {
      keyRef.current ??= newIdempotencyKey()
      return holdSeats(showtimeId!, { seat_ids: seatIds }, { headers: { 'Idempotency-Key': keyRef.current } })
    },
    onSuccess: (created) => navigate(`/orders/${created.id}/checkout`, { replace: true }),
    onError: (error) => {
      keyRef.current = undefined
      toast.error(
        isApiError(error, 'SEAT_TAKEN')
          ? 'Rất tiếc, có ghế vừa bị người khác giữ. Hãy chọn ghế khác.'
          : 'Chưa giữ lại được ghế.',
      )
      if (isApiError(error, 'SEAT_TAKEN')) navigate(seatsPath)
    },
  })

  return (
    <Dialog open={open}>
      <DialogContent
        showCloseButton={false}
        className="cosmic-terminal max-w-[420px] gap-0 overflow-hidden rounded-[28px] p-8 text-center"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <QuantumClamps variant="plasma" />
        <Mascot state="sorry" className="mx-auto h-[88px] w-auto" />
        <DialogTitle className="mt-5 type-h2 text-foreground">Hết 10 phút giữ ghế rồi</DialogTitle>
        <DialogDescription className="mt-3 type-body-m text-ink-secondary">
          {seatNames.length
            ? `Ghế ${seatNames.join(', ')} đã được trả lại cho người khác. `
            : 'Ghế đã được trả lại cho người khác. '}
          {canRehold
            ? `Tin vui: ${seatIds.length > 1 ? `${seatIds.length} ghế này` : 'ghế này'} hiện vẫn còn trống.`
            : 'Hãy chọn lại ghế để tiếp tục.'}
        </DialogDescription>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {canRehold && (
            <ArrowButton variant="primary" onClick={() => rehold.mutate()} disabled={rehold.isPending}>
              {rehold.isPending ? 'Đang giữ…' : `Giữ lại ${seatIds.length} ghế này`}
            </ArrowButton>
          )}
          <ArrowButton to={seatsPath} replace>
            Chọn ghế khác
          </ArrowButton>
        </div>
        <p className="mt-5 type-caption text-ink-tertiary">
          Nếu đã quét QR nhưng chưa thấy vé, kiểm tra Đơn hàng sau vài phút — tiền về sẽ được xử lý thủ công.
        </p>
      </DialogContent>
    </Dialog>
  )
}

function ExpiredMessage({ order }: { order: Order }) {
  const cancelled = order.status === 'CANCELLED'
  const rejected = order.status === 'REJECTED'
  const to =
    order.event?.id && order.showtime?.id ? `/events/${order.event.id}/showtimes/${order.showtime.id}/seats` : '/events'
  return (
    <Message
      title={cancelled ? 'Đơn đã được huỷ' : rejected ? 'Đơn không thể hoàn tất' : 'Hết thời gian giữ ghế'}
      hint={
        cancelled
          ? 'Ghế đã được nhả. Bạn có thể chọn lại ghế bất cứ lúc nào.'
          : rejected
            ? 'Đơn hàng không đủ điều kiện phát hành vé. Bạn có thể chọn lại ghế để đặt vé mới.'
            : 'Ghế đã được trả lại. Chọn lại ghế để tiếp tục đặt vé.'
      }
      link={{ to, label: 'Chọn lại ghế' }}
    />
  )
}

function Message({
  title,
  hint,
  action,
  link,
}: {
  title: string
  hint: string
  action?: { label: string; onClick: () => void }
  link?: { to: string; label: string }
}): ReactNode {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg bg-surface px-6 py-16 text-center">
      <Mascot state="sorry" className="h-28 w-auto" />
      <h1 className="type-h4 text-foreground">{title}</h1>
      <p className="type-body-m text-ink-secondary">{hint}</p>
      <div className="mt-2 flex gap-2">
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            className="rounded-pill bg-ink px-5 py-2.5 type-body-m-strong text-on-ink outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {action.label}
          </button>
        )}
        {link && (
          <Link
            to={link.to}
            className="rounded-pill border border-line bg-surface px-5 py-2.5 type-body-m-strong outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {link.label}
          </Link>
        )}
      </div>
    </div>
  )
}

function CheckoutSkeleton() {
  return (
    <div className="flex flex-col gap-7" aria-busy="true" aria-label="Đang tải đơn hàng">
      <Skeleton className="h-20 w-72" />
      <Skeleton className="h-14 rounded-[16px]" />
      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="flex flex-1 flex-col gap-6">
          <Skeleton className="h-64 rounded-lg" />
          <Skeleton className="h-72 rounded-lg" />
        </div>
        <Skeleton className="h-[460px] rounded-lg lg:w-[420px]" />
      </div>
    </div>
  )
}
