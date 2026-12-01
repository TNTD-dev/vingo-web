import { useEffect, useRef } from 'react'

import { useGetOrder } from '@/api/generated/endpoints/booking/booking'
import { useGetPayment } from '@/api/generated/endpoints/payment/payment'
import { isApiError } from '@/api/problem'

import { isPaymentTxnRefMismatch, orderCodeFromTxnRef } from './paymentReturn'

/** Chu kỳ cơ sở giữa các lần đọc trạng thái đơn đang chờ thanh toán. */
export const ORDER_POLL_INTERVAL_MS = 20_000

/** Giới hạn giãn cách tối đa khi lỗi mạng / 5xx / 429 lặp lại (đơn giữ ghế tối đa 10 phút). */
export const ORDER_POLL_MAX_BACKOFF_MS = 120_000

export interface UseOrderPollingOptions {
  /** Bật/tắt đọc đơn (ví dụ khi chưa xác định được `orderId`). Mặc định bật khi có `orderId`. */
  enabled?: boolean
  /** Tiếp tục polling định kỳ sau lần đọc đầu khi đơn còn `PENDING`. Mặc định `true`. */
  poll?: boolean
  /**
   * Bật ở trang quay về từ VNPay: hỏi kèm `GET /api/v1/orders/{orderId}/payment` khi đơn còn `PENDING`
   * và giao dịch chưa kết thúc để phát hiện trường hợp backend chuyển giao dịch sang `FAILED` nhưng vẫn giữ đơn `PENDING`.
   */
  trackPayment?: boolean
  /**
   * Mã giao dịch `txn_ref` trên URL quay về từ VNPay (nếu có). Dùng để đối chiếu với `payment.txn_ref` mới nhất của đơn:
   * nếu không khớp (khách mở lại link của lần thử cũ) hoặc `/payment` trả 404 thì dừng polling ngay.
   */
  expectedTxnRef?: string | null
  /** Hàm sinh số ngẫu nhiên `[0, 1)` để kiểm thử tất định khoảng jitter đầu. */
  random?: () => number
}

/** Rải đều lượt polling đầu tiên của các tab trong cửa sổ `(0, 20_000]` ms để tránh dồn tải. */
export function firstOrderPollDelayMs(random: () => number = Math.random): number {
  const clamped = Math.min(Math.max(random(), 0), 0.999_999_999)
  return Math.floor(clamped * ORDER_POLL_INTERVAL_MS) + 1
}

/** Lỗi 4xx cố định (trừ 408/429) như 401/403/404: dừng hẳn, không đọc lại nữa. */
export function isNonRetriableOrderError(error: unknown): boolean {
  if (!isApiError(error)) return false
  return error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429
}

/**
 * Khoảng chờ sau khi gặp lỗi mạng, 5xx hoặc HTTP 429:
 * - Ưu tiên `Retry-After` (giây) nếu backend trả về.
 * - Ngược lại giãn luỹ thừa từ chu kỳ 20 giây (`40s → 80s → 120s`).
 */
export function errorOrderPollDelayMs(error: unknown, consecutiveFailures: number): number {
  if (isApiError(error) && error.retryAfter !== undefined && error.retryAfter > 0) {
    return error.retryAfter * 1_000
  }
  const step = Math.max(1, consecutiveFailures)
  return Math.min(ORDER_POLL_INTERVAL_MS * 2 ** Math.min(step, 4), ORDER_POLL_MAX_BACKOFF_MS)
}

function isTerminalPaymentFailure(status: string | undefined): boolean {
  return status === 'FAILED' || status === 'EXPIRED'
}

function shouldKeepCheckingPayment(trackPayment: boolean, status: string | undefined): boolean {
  if (!trackPayment) return false
  return status !== 'SUCCEEDED' && status !== 'FAILED' && status !== 'EXPIRED'
}

function isInvalidExpectedTxnRef(
  expectedTxnRef: string | null | undefined,
  orderCode: string | undefined,
  payment: { txn_ref?: string } | undefined,
  paymentError: unknown,
): boolean {
  if (!expectedTxnRef) return false
  const expectedOrderCode = orderCodeFromTxnRef(expectedTxnRef)
  if (!expectedOrderCode) return true
  if (orderCode && expectedOrderCode !== orderCode) return true
  if (isPaymentTxnRefMismatch(expectedTxnRef, payment)) return true
  if (isApiError(paymentError) && paymentError.status === 404) return true
  return false
}

interface PollSession {
  key: string
  bootstrapped: boolean
  consecutiveFailures: number
  lastFailureWasNetwork: boolean
  retryNotBefore: number
  inFlight: boolean
  disposed: boolean
  timerId: ReturnType<typeof setTimeout> | undefined
}

/**
 * Theo dõi trạng thái đơn bằng `GET /api/v1/orders/{orderId}` cho màn checkout và trang quay về từ VNPay:
 * - Đọc đơn ngay khi mở trang hoặc đổi `orderId` (kèm trạng thái giao dịch khi bật `trackPayment`).
 * - Nếu đơn còn `PENDING`, rải lượt polling đầu bằng jitter trong cửa sổ 20 giây, sau đó đọc lại mỗi 20 giây.
 * - Đảm bảo mỗi đơn chỉ có tối đa một request đang chạy trong cùng một tab; nếu trùng một lượt đọc ngoài lịch đang chạy,
 *   gắn vào chính promise đó để không gửi chồng request và không làm đứt chu trình polling.
 * - Giãn khoảng chờ khi lỗi mạng / 5xx / 429 và tôn trọng header `Retry-After` (kể cả khi có sự kiện `online`).
 * - Dừng polling khi rời trang, đổi đơn, tắt `poll`, lệch `expectedTxnRef`, giao dịch thất bại hoặc đơn rời trạng thái `PENDING`.
 */
export function useOrderPolling(orderId: string, options?: UseOrderPollingOptions) {
  const active = Boolean(orderId) && (options?.enabled ?? true)
  const trackPayment = options?.trackPayment ?? false
  const expectedTxnRef = options?.expectedTxnRef ?? null

  const orderQuery = useGetOrder(orderId, {
    query: {
      enabled: active,
      retry: false,
      refetchInterval: false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: 'always',
      staleTime: Infinity,
    },
  })

  const paymentQuery = useGetPayment(orderId, {
    query: {
      enabled: active && trackPayment,
      retry: false,
      refetchInterval: false,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: 'always',
      staleTime: Infinity,
    },
  })

  const {
    data: orderData,
    error: orderError,
    isError: orderIsError,
    fetchStatus: orderFetchStatus,
    isFetchedAfterMount: orderFetchedAfterMount,
    refetch: orderRefetch,
  } = orderQuery

  const {
    data: paymentData,
    error: paymentError,
    isError: paymentIsError,
    fetchStatus: paymentFetchStatus,
    isFetchedAfterMount: paymentFetchedAfterMount,
    refetch: paymentRefetch,
  } = paymentQuery

  const paymentTerminalFailed = trackPayment && isTerminalPaymentFailure(paymentData?.status)
  const txnRefInvalid =
    trackPayment && isInvalidExpectedTxnRef(expectedTxnRef, orderData?.code, paymentData, paymentError)
  const shouldPoll = (options?.poll ?? true) && !paymentTerminalFailed && !txnRefInvalid
  const needPaymentCheck = shouldKeepCheckingPayment(trackPayment, paymentData?.status)

  const orderRefetchRef = useRef(orderRefetch)
  const paymentRefetchRef = useRef(paymentRefetch)
  const pollRef = useRef(shouldPoll)
  const needPaymentCheckRef = useRef(needPaymentCheck)
  const expectedTxnRefRef = useRef(expectedTxnRef)
  const randomRef = useRef(options?.random ?? Math.random)
  useEffect(() => {
    orderRefetchRef.current = orderRefetch
    paymentRefetchRef.current = paymentRefetch
    pollRef.current = shouldPoll
    needPaymentCheckRef.current = needPaymentCheck
    expectedTxnRefRef.current = expectedTxnRef
    randomRef.current = options?.random ?? Math.random
  })

  const sessionKey = active ? `${orderId}:${trackPayment ? 'pay' : 'ord'}:${expectedTxnRef ?? ''}` : ''
  const sessionRef = useRef<PollSession | null>(null)

  // Khởi tạo phiên theo đơn và dọn timer ngay khi rời trang hoặc đổi sang đơn / mã giao dịch khác.
  useEffect(() => {
    if (!sessionKey) {
      sessionRef.current = null
      return
    }
    const session: PollSession = {
      key: sessionKey,
      bootstrapped: false,
      consecutiveFailures: 0,
      lastFailureWasNetwork: false,
      retryNotBefore: 0,
      inFlight: false,
      disposed: false,
      timerId: undefined,
    }
    sessionRef.current = session
    return () => {
      session.disposed = true
      if (session.timerId !== undefined) {
        clearTimeout(session.timerId)
        session.timerId = undefined
      }
      if (sessionRef.current === session) sessionRef.current = null
    }
  }, [sessionKey])

  // Dừng timer ngay khi tắt `poll`, lệch `txn_ref`, giao dịch thất bại hoặc đơn rời trạng thái `PENDING`.
  useEffect(() => {
    const session = sessionRef.current
    if (!session) return
    if (!shouldPoll || (orderData !== undefined && orderData.status !== 'PENDING')) {
      if (session.timerId !== undefined) {
        clearTimeout(session.timerId)
        session.timerId = undefined
      }
    }
  }, [shouldPoll, orderData])

  // Khởi động chu trình polling sau khi lần đọc đầu tiên hoàn tất; hỗ trợ thử lại khi khôi phục kết nối mạng.
  useEffect(() => {
    const session = sessionRef.current
    if (!session || !active || !shouldPoll) return

    const clearTimer = () => {
      if (session.timerId !== undefined) {
        clearTimeout(session.timerId)
        session.timerId = undefined
      }
    }

    const resetFailures = () => {
      session.consecutiveFailures = 0
      session.lastFailureWasNetwork = false
      session.retryNotBefore = 0
    }

    const scheduleNext = (delayMs: number) => {
      clearTimer()
      if (session.disposed || !pollRef.current) return
      session.timerId = setTimeout(
        () => {
          session.timerId = undefined
          void executePoll()
        },
        Math.max(0, delayMs),
      )
    }

    const recordRetriableFailure = (err: unknown) => {
      session.consecutiveFailures += 1
      const delayMs = errorOrderPollDelayMs(err, session.consecutiveFailures)
      if (isApiError(err)) {
        // Lỗi HTTP từ server (429 / Retry-After / 5xx): khoá mốc chờ tối thiểu để sự kiện `online` không bỏ qua.
        session.lastFailureWasNetwork = false
        session.retryNotBefore = Math.max(session.retryNotBefore, Date.now() + delayMs)
      } else {
        session.lastFailureWasNetwork = true
      }
      scheduleNext(delayMs)
    }

    const executePoll = async () => {
      if (session.disposed || !pollRef.current) return
      if (session.inFlight) return

      const now = Date.now()
      if (now < session.retryNotBefore) {
        scheduleNext(session.retryNotBefore - now)
        return
      }

      session.inFlight = true
      clearTimer()
      try {
        // `cancelRefetch: false`: nếu trùng một lượt đọc đang chạy của cùng đơn trong tab, TanStack Query dùng chung
        // promise hiện có thay vì bắn thêm request, rồi tiếp tục đặt lịch lượt sau khi promise đó hoàn tất.
        const orderRes = await orderRefetchRef.current({ cancelRefetch: false })
        if (session.disposed || !pollRef.current) return

        if (orderRes.isError) {
          if (isNonRetriableOrderError(orderRes.error)) return
          recordRetriableFailure(orderRes.error)
          return
        }

        const expectedRef = expectedTxnRefRef.current
        if (expectedRef && orderRes.data?.code && orderCodeFromTxnRef(expectedRef) !== orderRes.data.code) {
          resetFailures()
          return
        }

        if (orderRes.data?.status !== 'PENDING') {
          // Nếu có `expectedTxnRef`, đọc lại `/payment` một lần trước khi kết thúc để phát hiện trường hợp
          // đơn vừa được thanh toán bởi một lần thử mới hơn trong lúc tab cũ đang mở.
          if (trackPayment && expectedRef) {
            await paymentRefetchRef.current({ cancelRefetch: false })
          }
          resetFailures()
          return
        }

        if (needPaymentCheckRef.current) {
          const payRes = await paymentRefetchRef.current({ cancelRefetch: false })
          if (session.disposed || !pollRef.current) return

          if (payRes.isError) {
            if (expectedRef && isApiError(payRes.error) && payRes.error.status === 404) {
              resetFailures()
              return
            }
            if (!isApiError(payRes.error) || payRes.error.status !== 404) {
              if (isNonRetriableOrderError(payRes.error)) return
              recordRetriableFailure(payRes.error)
              return
            }
          } else if (
            isInvalidExpectedTxnRef(expectedRef, orderRes.data?.code, payRes.data, undefined) ||
            isTerminalPaymentFailure(payRes.data?.status)
          ) {
            resetFailures()
            return
          }
        }

        resetFailures()
        scheduleNext(ORDER_POLL_INTERVAL_MS)
      } finally {
        session.inFlight = false
      }
    }

    const onOnline = () => {
      if (
        !session.disposed &&
        pollRef.current &&
        session.consecutiveFailures > 0 &&
        session.lastFailureWasNetwork &&
        Date.now() >= session.retryNotBefore
      ) {
        void executePoll()
      }
    }
    window.addEventListener('online', onOnline)

    const orderSettled = orderFetchStatus === 'idle' && orderFetchedAfterMount
    const paymentSettled = !trackPayment || (paymentFetchStatus === 'idle' && paymentFetchedAfterMount)

    if (!session.bootstrapped && orderSettled && paymentSettled) {
      session.bootstrapped = true
      if (orderIsError) {
        if (!isNonRetriableOrderError(orderError)) {
          recordRetriableFailure(orderError)
        }
      } else if (orderData?.status === 'PENDING') {
        if (
          trackPayment &&
          (isTerminalPaymentFailure(paymentData?.status) ||
            isInvalidExpectedTxnRef(expectedTxnRef, orderData?.code, paymentData, paymentError))
        ) {
          resetFailures()
        } else if (trackPayment && paymentIsError && (!isApiError(paymentError) || paymentError.status !== 404)) {
          if (!isNonRetriableOrderError(paymentError)) {
            recordRetriableFailure(paymentError)
          }
        } else {
          resetFailures()
          scheduleNext(firstOrderPollDelayMs(randomRef.current))
        }
      }
    }

    return () => {
      window.removeEventListener('online', onOnline)
    }
  }, [
    active,
    shouldPoll,
    trackPayment,
    expectedTxnRef,
    orderId,
    orderFetchStatus,
    orderFetchedAfterMount,
    orderIsError,
    orderError,
    orderData,
    paymentFetchStatus,
    paymentFetchedAfterMount,
    paymentIsError,
    paymentError,
    paymentData,
  ])

  return Object.assign(orderQuery, { payment: paymentQuery })
}
