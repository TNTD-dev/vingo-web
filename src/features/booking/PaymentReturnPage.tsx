import { Check, LoaderCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { useListMyOrders } from '@/api/generated/endpoints/booking/booking'
import { isApiError } from '@/api/problem'
import { ArrowButton } from '@/design/ArrowButton'
import { Mascot } from '@/design/Mascot'
import { cn } from '@/lib/cn'
import { formatCountdown, remainingSeconds } from '@/lib/countdown'
import { maskEmail } from '@/lib/mask'
import { formatVnd } from '@/lib/money'
import { useNow } from '@/lib/useNow'

import { isConfirmSlow, orderCodeFromTxnRef, recallPayingOrder, responseMessage, returnView } from './paymentReturn'
import { isNonRetriableOrderError, useOrderPolling } from './useOrderPolling'

// B12 · Trở về từ VNPay và B13b · Thanh toán chưa thành công (Figma 03 · Buyer).
// Trang chỉ hiển thị: đơn chỉ chuyển PAID khi backend xác nhận, web theo dõi trạng thái đơn bằng polling có jitter.
// Câu chữ cho người mua không dùng thuật ngữ kỹ thuật (IPN, PAID, đối soát).
export default function PaymentReturnPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  // Backend chỉ gửi ?txn_ref=...; tìm đơn theo mã đơn trong txn_ref (nhớ từ lúc sang VNPay hoặc tra danh sách đơn).
  const txnRef = params.get('txn_ref') ?? params.get('vnp_TxnRef')
  const urlCode = params.get('vnp_ResponseCode')
  const orderCode = orderCodeFromTxnRef(txnRef)
  const remembered = params.get('order_id') ?? recallPayingOrder(orderCode)
  const now = useNow()
  const [startedAt] = useState(() => Date.now())

  const orders = useListMyOrders(
    { limit: 50 },
    {
      query: {
        enabled: !remembered && !!orderCode,
        retry: false,
      },
    },
  )
  const orderId = remembered ?? orders.data?.data?.find((item) => item.code === orderCode)?.id ?? ''

  const order = useOrderPolling(orderId, {
    enabled: !!orderId,
    trackPayment: true,
    expectedTxnRef: txnRef,
  })
  const payment = order.payment
  const o = order.data

  // 1. Trạng thái không tìm được đơn hoặc không tải được đơn ban đầu: không hiện giả "Đang xác nhận thanh toán".
  const invalidTxnFormat = Boolean(txnRef && !orderCode)
  const noOrderLookup = !remembered && !orderCode
  const orderNotFoundInList = !remembered && Boolean(orderCode) && orders.isSuccess && !orderId
  const orderFetchMissing = Boolean(orderId) && !o && order.isError && isNonRetriableOrderError(order.error)
  const orderCodeMismatch = Boolean(orderCode && o?.code && o.code !== orderCode)
  const missingOrder =
    invalidTxnFormat || noOrderLookup || orderNotFoundInList || orderFetchMissing || orderCodeMismatch

  const listLoadError = !remembered && Boolean(orderCode) && orders.isError
  const orderInitialLoadError = Boolean(orderId) && !o && order.isError && !isNonRetriableOrderError(order.error)
  const paymentVerifyError =
    Boolean(txnRef) && Boolean(o) && !payment.data && payment.isError && !isApiError(payment.error, 'NOT_FOUND')
  const loadError = !missingOrder && (listLoadError || orderInitialLoadError || paymentVerifyError)

  // 2. Đối chiếu `txn_ref` trên URL với giao dịch mới nhất của đơn để chặn hiển thị nhầm khi mở lại link cũ.
  const missingPaymentForTxnRef = Boolean(txnRef) && Boolean(o) && isApiError(payment.error, 'NOT_FOUND')
  const view = returnView(o, payment.data, urlCode, txnRef)
  const superseded = !missingOrder && !loadError && (view === 'superseded' || missingPaymentForTxnRef)

  useEffect(() => {
    if (missingOrder || loadError || superseded || !orderId) return
    if (view === 'paid') navigate(`/orders/${orderId}/success`, { replace: true })
    else if (view === 'review') navigate(`/orders/${orderId}`, { replace: true })
  }, [missingOrder, loadError, superseded, view, orderId, navigate])

  const seats = (o?.items ?? [])
    .map((i) => (i.row && i.number != null ? `${i.row}-${i.number}` : null))
    .filter((v): v is string => !!v)
    .join(', ')
  const count = (o?.items ?? []).reduce((n, i) => n + (i.quantity ?? 1), 0)
  const orderLink = orderId ? `/orders/${orderId}` : '/orders'
  const holdLeft = o?.status === 'PENDING' && o.expires_at ? remainingSeconds(o.expires_at, now) : 0
  const canRetry = Boolean(orderId) && o?.status === 'PENDING' && holdLeft > 0
  const seatsLink =
    o?.event?.id && o.showtime?.id ? `/events/${o.event.id}/showtimes/${o.showtime.id}/seats` : '/events'

  if (missingOrder) {
    return (
      <div className="mx-auto mt-4 flex w-full max-w-[560px] flex-col items-center gap-6 rounded-[28px] bg-surface px-6 py-10 text-center sm:px-10 sm:py-12">
        <Mascot state="sorry" className="h-[120px] w-auto" />
        <div className="flex flex-col items-center gap-2">
          <h1 className="type-h2 text-foreground">Không tìm thấy đơn hàng</h1>
          <p className="max-w-[440px] type-body-m text-ink-secondary">
            Không xác định được đơn hàng tương ứng với liên kết thanh toán này hoặc đơn không thuộc tài khoản hiện tại.
          </p>
        </div>
        <ArrowButton variant="primary" to="/orders">
          Xem danh sách đơn hàng
        </ArrowButton>
      </div>
    )
  }

  if (loadError) {
    const retryLoad = () => {
      if (listLoadError) void orders.refetch()
      if (orderInitialLoadError) void order.refetch()
      if (paymentVerifyError) void payment.refetch()
    }
    return (
      <div className="mx-auto mt-4 flex w-full max-w-[560px] flex-col items-center gap-6 rounded-[28px] bg-surface px-6 py-10 text-center sm:px-10 sm:py-12">
        <Mascot state="sorry" className="h-[120px] w-auto" />
        <div className="flex flex-col items-center gap-2">
          <h1 className="type-h2 text-foreground">Không tải được đơn hàng</h1>
          <p className="max-w-[440px] type-body-m text-ink-secondary">
            Kết nối đang gián đoạn nên chưa kiểm tra được trạng thái đơn. Vui lòng thử tải lại hoặc mở danh sách đơn
            hàng của bạn.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <ArrowButton variant="primary" onClick={retryLoad}>
            Thử tải lại
          </ArrowButton>
          <ArrowButton to="/orders">Xem danh sách đơn hàng</ArrowButton>
        </div>
      </div>
    )
  }

  if (superseded) {
    const supersededBody = missingPaymentForTxnRef
      ? 'Không tìm thấy giao dịch thanh toán tương ứng với mã tham chiếu trên liên kết này.'
      : o?.status === 'PAID'
        ? 'Liên kết này thuộc một lần thanh toán trước đó. Đơn hàng hiện đã được thanh toán ở lần giao dịch mới hơn.'
        : canRetry
          ? 'Đơn hàng đã có một lần thanh toán mới hơn nên liên kết cũ này không còn phản ánh trạng thái hiện tại.'
          : 'Liên kết này thuộc một lần thanh toán trước đó và không còn hiệu lực.'

    return (
      <div className="mx-auto mt-4 flex w-full max-w-[560px] flex-col items-center gap-6 rounded-[28px] bg-surface px-6 py-10 text-center sm:px-10 sm:py-12">
        <Mascot state="sorry" className="h-[120px] w-auto" />
        <div className="flex flex-col items-center gap-2">
          <h1 className="type-h2 text-foreground">Liên kết thanh toán không còn hiệu lực</h1>
          <p className="max-w-[440px] type-body-m text-ink-secondary">{supersededBody}</p>
        </div>
        {(o?.code || txnRef) && (
          <div className="flex w-full flex-col gap-1 rounded-[16px] bg-canvas px-5 py-4 text-left">
            {o?.code && (
              <p className="type-body-m-strong text-foreground">
                Đơn #{o.code}
                {seats ? ` · ${seats}` : ''}
              </p>
            )}
            {txnRef && <p className="type-caption text-ink-tertiary">Mã tham chiếu trên liên kết: {txnRef}</p>}
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          {o?.status === 'PAID' ? (
            <ArrowButton variant="primary" to={`/orders/${orderId}/success`}>
              Xem vé của đơn
            </ArrowButton>
          ) : canRetry ? (
            <ArrowButton variant="primary" to={`/orders/${orderId}/checkout`}>
              Đến trang thanh toán
            </ArrowButton>
          ) : (
            <ArrowButton variant="primary" to={orderLink}>
              Xem đơn hàng
            </ArrowButton>
          )}
        </div>
      </div>
    )
  }

  const code = payment.data?.last_response_code ?? urlCode
  const kind = view === 'failed' ? 'failed' : 'confirming'

  const email = maskEmail(o?.buyer?.email)
  const slow = isConfirmSlow(startedAt, now)
  const summary = [
    (o?.code ?? orderCode) ? `Đơn #${o?.code ?? orderCode}` : null,
    count > 0 ? `${count} vé` : null,
    o?.total_amount != null ? formatVnd(o.total_amount) : null,
  ]
    .filter(Boolean)
    .join(' · ')

  const failedHeading =
    o?.status === 'CANCELLED'
      ? 'Đơn hàng đã được huỷ'
      : o?.status === 'EXPIRED'
        ? 'Đơn hàng đã hết hạn giữ ghế'
        : o?.status === 'REJECTED'
          ? 'Đơn hàng không thể hoàn tất'
          : 'Thanh toán chưa thành công'

  const failedBody =
    o?.status === 'CANCELLED'
      ? 'Đơn hàng này đã được huỷ và ghế đã được trả lại. Bạn có thể chọn lại ghế bất cứ lúc nào.'
      : o?.status === 'EXPIRED'
        ? 'Thời gian giữ ghế đã kết thúc nên không thể thanh toán tiếp cho đơn này. Hãy chọn lại ghế để đặt vé mới.'
        : o?.status === 'REJECTED'
          ? 'Đơn hàng không đủ điều kiện phát hành vé. Bạn có thể chọn lại ghế để đặt vé mới.'
          : `${
              code === '24'
                ? 'Giao dịch đã bị huỷ ở VNPay nên bạn chưa bị trừ tiền. '
                : 'Bạn chưa bị trừ tiền cho giao dịch này. '
            }${canRetry ? 'Ghế vẫn đang được giữ — thử lại ngay nhé.' : 'Hãy chọn lại ghế nếu ghế đã hết thời gian giữ.'}`

  const failedReason =
    o?.status === 'CANCELLED'
      ? 'Đơn đã được huỷ'
      : o?.status === 'EXPIRED' && !code
        ? 'Hết thời gian giữ ghế'
        : o?.status === 'REJECTED'
          ? 'Đơn không đủ điều kiện phát hành vé'
          : `${responseMessage(code)}${code ? ` (mã ${code})` : ''}`

  return (
    <div className="mx-auto mt-4 flex w-full max-w-[560px] flex-col items-center gap-6 rounded-[28px] bg-surface px-6 py-10 text-center sm:px-10 sm:py-12">
      <Mascot state={kind === 'confirming' ? 'thinking' : 'sorry'} className="h-[120px] w-auto" />

      {kind === 'confirming' ? (
        <>
          <div className="flex flex-col items-center gap-2" role="status" aria-live="polite">
            <h1 className="type-h2 text-foreground">
              {slow ? 'Xác nhận đang lâu hơn bình thường' : 'Đang xác nhận thanh toán…'}
            </h1>
            <p className="max-w-[400px] type-body-m text-ink-secondary">
              {slow
                ? 'Vingo vẫn đang kiểm tra với ngân hàng và sẽ tự cập nhật đơn. Nếu tài khoản đã bị trừ tiền, bạn đừng thanh toán lại nhé.'
                : 'Thường chỉ mất vài giây. Trang sẽ tự chuyển khi có kết quả.'}
            </p>
          </div>

          <div className="flex w-full flex-col gap-4 rounded-[16px] bg-canvas p-5 text-left">
            {(o?.event?.title || summary) && (
              <div className="flex flex-col gap-0.5 border-b border-line pb-4">
                {o?.event?.title && <p className="truncate type-body-m-strong text-foreground">{o.event.title}</p>}
                {summary && <p className="type-caption text-ink-tertiary">{summary}</p>}
              </div>
            )}
            <ol className="flex flex-col gap-3">
              <Step state="done">Đã gửi thanh toán qua VNPay</Step>
              <Step state="active">Ngân hàng đang xác nhận</Step>
              <Step state="todo">{count > 0 ? `Xuất ${count} vé và gửi về email` : 'Xuất vé và gửi về email'}</Step>
            </ol>
          </div>

          <p className="max-w-[400px] type-caption text-ink-tertiary">
            Bạn có thể rời trang này. Khi thanh toán được xác nhận, vé sẽ được gửi về{' '}
            {email ? <span className="text-ink-secondary">{email}</span> : 'email của bạn'} và nằm trong mục{' '}
            <Link to="/tickets" className="text-ink-secondary underline underline-offset-2">
              Vé của tôi
            </Link>
            .
          </p>
          <ArrowButton to={orderLink}>Xem đơn hàng</ArrowButton>
        </>
      ) : (
        <>
          <h1 className="type-h2 text-foreground">{failedHeading}</h1>
          <p className="max-w-[440px] type-body-m text-ink-secondary">{failedBody}</p>
          <div className="flex w-full items-center justify-between gap-4 rounded-[16px] bg-canvas px-5 py-4 text-left">
            <div className="flex min-w-0 flex-col gap-1">
              <p className="type-body-m-strong text-foreground">
                {o?.code ? `Đơn #${o.code}` : 'Đơn hàng'}
                {seats ? ` · ${seats}` : ''}
              </p>
              <p className="type-caption text-ink-tertiary">{failedReason}</p>
            </div>
            {canRetry && (
              <div className="flex shrink-0 flex-col items-end gap-0.5">
                <span className="type-caption text-ink-tertiary">Giữ ghế còn</span>
                <span className="type-h3 text-warning tabular-nums" role="timer">
                  {formatCountdown(holdLeft)}
                </span>
              </div>
            )}
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            {canRetry ? (
              <ArrowButton variant="primary" to={`/orders/${orderId}/checkout`}>
                Thử thanh toán lại
              </ArrowButton>
            ) : (
              <ArrowButton variant="primary" to={seatsLink}>
                Chọn lại ghế
              </ArrowButton>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function Step({ state, children }: { state: 'done' | 'active' | 'todo'; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      <span
        aria-hidden
        className={cn(
          'flex size-5 shrink-0 items-center justify-center rounded-pill',
          state === 'done' && 'bg-ink text-on-ink',
          state === 'active' && 'text-foreground',
          state === 'todo' && 'border border-line',
        )}
      >
        {state === 'done' && <Check className="size-3" />}
        {state === 'active' && <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" />}
      </span>
      <span
        className={cn(
          state === 'active' ? 'type-body-m-strong' : 'type-body-m',
          state === 'todo' ? 'text-ink-tertiary' : 'text-foreground',
        )}
      >
        {children}
      </span>
    </li>
  )
}
