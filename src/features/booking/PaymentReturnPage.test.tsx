import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { rememberPayingOrder } from './paymentReturn'
import PaymentReturnPage from './PaymentReturnPage'
import { ORDER_POLL_INTERVAL_MS } from './useOrderPolling'

afterEach(() => {
  cleanup()
  sessionStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function renderReturnPage(entry: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/payment/vnpay-return" element={<PaymentReturnPage />} />
          <Route path="/orders/:orderId/success" element={<div>Màn thành công</div>} />
          <Route path="/orders/:orderId" element={<div>Chi tiết đơn hàng</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('PaymentReturnPage', () => {
  it('chuyển thẳng sang /orders/:orderId/success khi backend đã xác nhận PAID trước lúc khách quay về', async () => {
    vi.useFakeTimers()
    rememberPayingOrder({ id: 'ord-prepaid', code: 'VG100' })

    const request = vi.fn<typeof fetch>((input) => {
      const url = String(input)
      if (url === '/api/v1/orders/ord-prepaid') {
        return Promise.resolve(Response.json({ id: 'ord-prepaid', code: 'VG100', status: 'PAID' }))
      }
      if (url === '/api/v1/orders/ord-prepaid/payment') {
        return Promise.resolve(Response.json({ order_id: 'ord-prepaid', txn_ref: 'VG100-1', status: 'SUCCEEDED' }))
      }
      throw new Error(`Unexpected URL: ${url}`)
    })
    vi.stubGlobal('fetch', request)

    renderReturnPage('/payment/vnpay-return?txn_ref=VG100-1')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })

    expect(screen.getByText('Màn thành công')).toBeInTheDocument()
    // Không mở kết nối SSE và không tiếp tục polling sau khi đã PAID.
    expect(request.mock.calls.some(([u]) => String(u) === '/api/v1/me/stream')).toBe(false)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(request.mock.calls.filter(([u]) => String(u) === '/api/v1/orders/ord-prepaid')).toHaveLength(1)
  })

  it('giữ màn Đang xác nhận thanh toán khi backend chốt sau lúc khách quay về rồi tự chuyển sang success', async () => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0.25) // jitter lượt đầu = 5_001 ms
    rememberPayingOrder({ id: 'ord-after', code: 'VG101' })

    let orderReads = 0
    const request = vi.fn<typeof fetch>((input) => {
      const url = String(input)
      if (url === '/api/v1/orders/ord-after') {
        orderReads += 1
        return Promise.resolve(
          Response.json({
            id: 'ord-after',
            code: 'VG101',
            status: orderReads >= 3 ? 'PAID' : 'PENDING',
            expires_at: new Date(Date.now() + 300_000).toISOString(),
          }),
        )
      }
      if (url === '/api/v1/orders/ord-after/payment') {
        return Promise.resolve(
          Response.json({
            order_id: 'ord-after',
            txn_ref: 'VG101-1',
            status: orderReads >= 3 ? 'SUCCEEDED' : 'OPEN',
          }),
        )
      }
      throw new Error(`Unexpected URL: ${url}`)
    })
    vi.stubGlobal('fetch', request)

    renderReturnPage('/payment/vnpay-return?txn_ref=VG101-1')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByRole('heading', { name: 'Đang xác nhận thanh toán…' })).toBeInTheDocument()
    expect(orderReads).toBe(1)

    // Lượt đọc thứ 2 sau khoảng jitter 5_001 ms: vẫn PENDING → giữ màn chờ.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_001)
    })
    expect(orderReads).toBe(2)
    expect(screen.getByRole('heading', { name: 'Đang xác nhận thanh toán…' })).toBeInTheDocument()

    // Lượt đọc thứ 3 sau chu kỳ 20 giây: backend trả PAID → chuyển sang màn thành công.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ORDER_POLL_INTERVAL_MS + 10)
    })
    expect(orderReads).toBe(3)
    expect(screen.getByText('Màn thành công')).toBeInTheDocument()
  })

  it('hỏi lại trạng thái giao dịch khi lần đầu còn OPEN và chuyển sang thất bại nếu backend đánh dấu payment FAILED nhưng giữ đơn PENDING', async () => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0.25) // jitter lượt đầu = 5_001 ms
    rememberPayingOrder({ id: 'ord-late-fail', code: 'VG104' })

    let orderReads = 0
    let paymentReads = 0
    const request = vi.fn<typeof fetch>((input) => {
      const url = String(input)
      if (url === '/api/v1/orders/ord-late-fail') {
        orderReads += 1
        return Promise.resolve(
          Response.json({
            id: 'ord-late-fail',
            code: 'VG104',
            status: 'PENDING',
            expires_at: new Date(Date.now() + 300_000).toISOString(),
          }),
        )
      }
      if (url === '/api/v1/orders/ord-late-fail/payment') {
        paymentReads += 1
        return Promise.resolve(
          Response.json(
            paymentReads === 1
              ? { order_id: 'ord-late-fail', txn_ref: 'VG104-1', status: 'OPEN' }
              : { order_id: 'ord-late-fail', txn_ref: 'VG104-1', status: 'FAILED', last_response_code: '24' },
          ),
        )
      }
      throw new Error(`Unexpected URL: ${url}`)
    })
    vi.stubGlobal('fetch', request)

    renderReturnPage('/payment/vnpay-return?txn_ref=VG104-1')

    // Lần đọc đầu: đơn PENDING, giao dịch OPEN → hiển thị màn chờ xác nhận.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(orderReads).toBe(1)
    expect(paymentReads).toBe(1)
    expect(screen.getByRole('heading', { name: 'Đang xác nhận thanh toán…' })).toBeInTheDocument()

    // Lượt polling sau jitter 5_001 ms: đơn vẫn PENDING nhưng payment chuyển sang FAILED (mã 24)
    // → giao diện chuyển ngay sang Thanh toán chưa thành công và cho phép thử thanh toán lại.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_010)
    })
    expect(orderReads).toBe(2)
    expect(paymentReads).toBe(2)
    expect(screen.getByRole('heading', { name: 'Thanh toán chưa thành công' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Thử thanh toán lại' })).toHaveAttribute(
      'href',
      '/orders/ord-late-fail/checkout',
    )

    // Đã sang trạng thái thất bại: dừng hẳn polling.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(orderReads).toBe(2)
    expect(paymentReads).toBe(2)
  })

  it('chuyển sang chi tiết đơn khi API trả NEEDS_REVIEW', async () => {
    vi.useFakeTimers()
    rememberPayingOrder({ id: 'ord-review', code: 'VG102' })

    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>((input) => {
        const url = String(input)
        if (url === '/api/v1/orders/ord-review') {
          return Promise.resolve(Response.json({ id: 'ord-review', code: 'VG102', status: 'NEEDS_REVIEW' }))
        }
        if (url === '/api/v1/orders/ord-review/payment') {
          return Promise.resolve(Response.json({ order_id: 'ord-review', txn_ref: 'VG102-1', status: 'SUCCEEDED' }))
        }
        throw new Error(`Unexpected URL: ${url}`)
      }),
    )

    renderReturnPage('/payment/vnpay-return?txn_ref=VG102-1')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })

    expect(screen.getByText('Chi tiết đơn hàng')).toBeInTheDocument()
  })

  it('tự phục hồi khi mất mạng rồi kết nối lại trong lúc chờ xác nhận', async () => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0.1) // jitter lượt đầu = 2_001 ms
    rememberPayingOrder({ id: 'ord-net', code: 'VG103' })

    const request = vi.fn<typeof fetch>((input) => {
      const url = String(input)
      if (url === '/api/v1/orders/ord-net/payment') {
        return Promise.resolve(Response.json({ order_id: 'ord-net', txn_ref: 'VG103-1', status: 'OPEN' }))
      }
      if (url === '/api/v1/orders/ord-net') {
        const callIndex = request.mock.calls.filter(([u]) => String(u) === '/api/v1/orders/ord-net').length
        if (callIndex === 1) {
          return Promise.resolve(Response.json({ id: 'ord-net', code: 'VG103', status: 'PENDING' }))
        }
        if (callIndex === 2) {
          return Promise.reject(new TypeError('Network lost'))
        }
        return Promise.resolve(Response.json({ id: 'ord-net', code: 'VG103', status: 'PAID' }))
      }
      throw new Error(`Unexpected URL: ${url}`)
    })
    vi.stubGlobal('fetch', request)

    renderReturnPage('/payment/vnpay-return?txn_ref=VG103-1')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByRole('heading', { name: 'Đang xác nhận thanh toán…' })).toBeInTheDocument()

    // Mất mạng ở lượt polling thứ 2: vẫn giữ màn chờ, không văng lỗi giả.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_001)
    })
    expect(screen.getByRole('heading', { name: 'Đang xác nhận thanh toán…' })).toBeInTheDocument()

    // Trình duyệt có mạng trở lại → thử lại ngay và chuyển sang màn thành công.
    await act(async () => {
      window.dispatchEvent(new Event('online'))
      await vi.advanceTimersByTimeAsync(10)
    })
    expect(screen.getByText('Màn thành công')).toBeInTheDocument()
  })

  it('hiển thị đúng giao dịch thất bại, đơn hết hạn, đơn đã huỷ và chỉ cho thử lại khi đơn còn đủ điều kiện', async () => {
    vi.useFakeTimers()

    // 1. Giao dịch thất bại (mã 24) nhưng đơn còn PENDING và còn hạn giữ ghế → cho phép thử thanh toán lại.
    rememberPayingOrder({ id: 'ord-fail-retry', code: 'VG201' })
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>((input) => {
        const url = String(input)
        if (url === '/api/v1/orders/ord-fail-retry') {
          return Promise.resolve(
            Response.json({
              id: 'ord-fail-retry',
              code: 'VG201',
              status: 'PENDING',
              expires_at: new Date(Date.now() + 300_000).toISOString(),
            }),
          )
        }
        if (url === '/api/v1/orders/ord-fail-retry/payment') {
          return Promise.resolve(
            Response.json({
              order_id: 'ord-fail-retry',
              txn_ref: 'VG201-1',
              status: 'FAILED',
              last_response_code: '24',
            }),
          )
        }
        throw new Error(`Unexpected URL: ${url}`)
      }),
    )

    const first = renderReturnPage('/payment/vnpay-return?txn_ref=VG201-1')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByRole('heading', { name: 'Thanh toán chưa thành công' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Thử thanh toán lại' })).toHaveAttribute(
      'href',
      '/orders/ord-fail-retry/checkout',
    )
    first.unmount()

    // 2. Đơn đã EXPIRED → báo hết hạn giữ ghế, ẩn nút thử lại, hiện nút chọn lại ghế.
    rememberPayingOrder({ id: 'ord-expired', code: 'VG202' })
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>((input) => {
        const url = String(input)
        if (url === '/api/v1/orders/ord-expired') {
          return Promise.resolve(
            Response.json({
              id: 'ord-expired',
              code: 'VG202',
              status: 'EXPIRED',
              event: { id: 'ev-1' },
              showtime: { id: 'st-1' },
            }),
          )
        }
        if (url === '/api/v1/orders/ord-expired/payment') {
          return Promise.resolve(Response.json({ order_id: 'ord-expired', txn_ref: 'VG202-1', status: 'EXPIRED' }))
        }
        throw new Error(`Unexpected URL: ${url}`)
      }),
    )

    const second = renderReturnPage('/payment/vnpay-return?txn_ref=VG202-1')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByRole('heading', { name: 'Đơn hàng đã hết hạn giữ ghế' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Thử thanh toán lại' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Chọn lại ghế' })).toHaveAttribute(
      'href',
      '/events/ev-1/showtimes/st-1/seats',
    )
    second.unmount()

    // 3. Đơn đã CANCELLED → báo đơn đã huỷ, không cho thử thanh toán lại.
    rememberPayingOrder({ id: 'ord-cancelled', code: 'VG203' })
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>((input) => {
        const url = String(input)
        if (url === '/api/v1/orders/ord-cancelled') {
          return Promise.resolve(Response.json({ id: 'ord-cancelled', code: 'VG203', status: 'CANCELLED' }))
        }
        if (url === '/api/v1/orders/ord-cancelled/payment') {
          return Promise.resolve(
            Response.json({
              order_id: 'ord-cancelled',
              txn_ref: 'VG203-1',
              status: 'FAILED',
              last_response_code: '24',
            }),
          )
        }
        throw new Error(`Unexpected URL: ${url}`)
      }),
    )

    renderReturnPage('/payment/vnpay-return?txn_ref=VG203-1')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByRole('heading', { name: 'Đơn hàng đã được huỷ' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Thử thanh toán lại' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Chọn lại ghế' })).toBeInTheDocument()
  })

  it('hiển thị trạng thái riêng khi thiếu thông tin tra cứu, không tìm thấy đơn hoặc lỗi tải đơn lần đầu', async () => {
    vi.useFakeTimers()

    // 1. URL không có txn_ref hay order_id → báo Không tìm thấy đơn hàng, không hiện màn chờ xác nhận.
    const noParam = renderReturnPage('/payment/vnpay-return')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByRole('heading', { name: 'Không tìm thấy đơn hàng' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Đang xác nhận thanh toán…' })).toBeNull()
    noParam.unmount()

    // 2. Tra danh sách đơn không ra orderId tương ứng với mã trên txn_ref → báo Không tìm thấy đơn hàng.
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>((input) => {
        const url = String(input)
        if (url === '/api/v1/orders?limit=50') {
          return Promise.resolve(Response.json({ data: [{ id: 'other', code: 'VGOTHER' }] }))
        }
        throw new Error(`Unexpected URL: ${url}`)
      }),
    )
    const missingInList = renderReturnPage('/payment/vnpay-return?txn_ref=VGMISSING-1')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByRole('heading', { name: 'Không tìm thấy đơn hàng' })).toBeInTheDocument()
    missingInList.unmount()

    // 3. API chi tiết đơn trả 404 → báo Không tìm thấy đơn hàng và dừng hẳn polling.
    rememberPayingOrder({ id: 'ord-404', code: 'VG404' })
    const req404 = vi.fn<typeof fetch>((input) => {
      const url = String(input)
      if (url === '/api/v1/orders/ord-404') {
        return Promise.resolve(
          new Response(JSON.stringify({ title: 'Not Found', status: 404, code: 'NOT_FOUND' }), {
            status: 404,
            headers: { 'Content-Type': 'application/problem+json' },
          }),
        )
      }
      if (url === '/api/v1/orders/ord-404/payment') {
        return Promise.resolve(
          new Response(JSON.stringify({ title: 'Not Found', status: 404, code: 'NOT_FOUND' }), {
            status: 404,
            headers: { 'Content-Type': 'application/problem+json' },
          }),
        )
      }
      throw new Error(`Unexpected URL: ${url}`)
    })
    vi.stubGlobal('fetch', req404)

    const notFoundView = renderReturnPage('/payment/vnpay-return?txn_ref=VG404-1')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByRole('heading', { name: 'Không tìm thấy đơn hàng' })).toBeInTheDocument()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(req404.mock.calls.filter(([u]) => String(u) === '/api/v1/orders/ord-404')).toHaveLength(1)
    notFoundView.unmount()

    // 4. Lỗi 503 ở lần tải đơn đầu tiên → hiện Không tải được đơn hàng kèm nút Thử tải lại.
    sessionStorage.clear()
    rememberPayingOrder({ id: 'ord-503', code: 'VG503' })
    let attempts = 0
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>((input) => {
        const url = String(input)
        if (url === '/api/v1/orders/ord-503') {
          attempts += 1
          if (attempts === 1) {
            return Promise.resolve(
              new Response(JSON.stringify({ title: 'Service Unavailable', status: 503 }), {
                status: 503,
                headers: { 'Content-Type': 'application/problem+json' },
              }),
            )
          }
          return Promise.resolve(Response.json({ id: 'ord-503', code: 'VG503', status: 'PAID' }))
        }
        if (url === '/api/v1/orders/ord-503/payment') {
          return Promise.resolve(Response.json({ order_id: 'ord-503', txn_ref: 'VG503-1', status: 'SUCCEEDED' }))
        }
        throw new Error(`Unexpected URL: ${url}`)
      }),
    )

    renderReturnPage('/payment/vnpay-return?txn_ref=VG503-1')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByRole('heading', { name: 'Không tải được đơn hàng' })).toBeInTheDocument()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Thử tải lại' }))
      await vi.advanceTimersByTimeAsync(10)
    })
    expect(screen.getByText('Màn thành công')).toBeInTheDocument()
  })

  it('chặn hiển thị nhầm kết quả của giao dịch mới hơn khi khách mở lại link quay về của lần thanh toán cũ', async () => {
    vi.useFakeTimers()

    // 1. Lần thử cũ VG300-1 đã qua, đơn đang có lần thử mới VG300-2 đang OPEN:
    // không hiện "Đang xác nhận thanh toán…" và không tiếp tục polling trên tab cũ.
    rememberPayingOrder({ id: 'ord-stale-open', code: 'VG300' })
    let orderReads = 0
    const reqOpen = vi.fn<typeof fetch>((input) => {
      const url = String(input)
      if (url === '/api/v1/orders/ord-stale-open') {
        orderReads += 1
        return Promise.resolve(
          Response.json({
            id: 'ord-stale-open',
            code: 'VG300',
            status: 'PENDING',
            expires_at: new Date(Date.now() + 300_000).toISOString(),
          }),
        )
      }
      if (url === '/api/v1/orders/ord-stale-open/payment') {
        return Promise.resolve(Response.json({ order_id: 'ord-stale-open', txn_ref: 'VG300-2', status: 'OPEN' }))
      }
      throw new Error(`Unexpected URL: ${url}`)
    })
    vi.stubGlobal('fetch', reqOpen)

    const staleOpen = renderReturnPage('/payment/vnpay-return?txn_ref=VG300-1')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByRole('heading', { name: 'Liên kết thanh toán không còn hiệu lực' })).toBeInTheDocument()
    expect(screen.getByText('Mã tham chiếu trên liên kết: VG300-1')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Đến trang thanh toán' })).toHaveAttribute(
      'href',
      '/orders/ord-stale-open/checkout',
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(orderReads).toBe(1)
    staleOpen.unmount()

    // 2. Đơn đã PAID ở lần thử mới VG301-2, nhưng khách mở lại link cũ VG301-1:
    // không tự chuyển hướng như thể VG301-1 vừa thanh toán mà báo rõ liên kết cũ và dẫn tới trang xem vé.
    sessionStorage.clear()
    rememberPayingOrder({ id: 'ord-stale-paid', code: 'VG301' })
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>((input) => {
        const url = String(input)
        if (url === '/api/v1/orders/ord-stale-paid') {
          return Promise.resolve(Response.json({ id: 'ord-stale-paid', code: 'VG301', status: 'PAID' }))
        }
        if (url === '/api/v1/orders/ord-stale-paid/payment') {
          return Promise.resolve(Response.json({ order_id: 'ord-stale-paid', txn_ref: 'VG301-2', status: 'SUCCEEDED' }))
        }
        throw new Error(`Unexpected URL: ${url}`)
      }),
    )

    renderReturnPage('/payment/vnpay-return?txn_ref=VG301-1')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.queryByText('Màn thành công')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Liên kết thanh toán không còn hiệu lực' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Xem vé của đơn' })).toHaveAttribute(
      'href',
      '/orders/ord-stale-paid/success',
    )
  })
})
