import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, renderHook, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { NotificationsMenu } from '@/app/NotificationsMenu'
import { AuthContext } from '@/auth/auth-context'
import { sessionStore } from '@/auth/token-store'
import { useChat } from '@/features/chat/useChat'
import { deferred } from '@/test/deferred'

import CheckoutPage from './CheckoutPage'
import { ORDER_POLL_INTERVAL_MS, useOrderPolling } from './useOrderPolling'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  sessionStore.set(null)
})

function makeWrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
}

describe('useOrderPolling', () => {
  it('đọc đơn ngay khi mở, rải lượt đầu bằng jitter trong 20 giây rồi đọc lại mỗi 20 giây đến khi rời PENDING', async () => {
    vi.useFakeTimers()
    let calls = 0
    const request = vi.fn<typeof fetch>(async (url) => {
      expect(url).toBe('/api/v1/orders/ord-1')
      calls += 1
      return Response.json({
        id: 'ord-1',
        code: 'VG001',
        status: calls >= 4 ? 'PAID' : 'PENDING',
      })
    })
    vi.stubGlobal('fetch', request)

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    // random() = 0.35 → firstOrderPollDelayMs = floor(0.35 * 20_000) + 1 = 7_001 ms
    const { result } = renderHook(() => useOrderPolling('ord-1', { random: () => 0.35 }), {
      wrapper: makeWrapper(client),
    })

    // Lần đọc đầu diễn ra ngay lúc mở trang (t = 0).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(request).toHaveBeenCalledTimes(1)
    expect(result.current.data?.status).toBe('PENDING')

    // Trước mốc jitter 7_001 ms: chưa gọi lượt 2.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(7_000)
    })
    expect(request).toHaveBeenCalledTimes(1)

    // Đúng mốc jitter 7_001 ms: gọi lượt 2 (vẫn PENDING).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(request).toHaveBeenCalledTimes(2)

    // Nhịp tiếp theo cố định 20_000 ms: ở 19_999 ms chưa gọi, đủ 20_000 ms gọi lượt 3.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ORDER_POLL_INTERVAL_MS - 1)
    })
    expect(request).toHaveBeenCalledTimes(2)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(request).toHaveBeenCalledTimes(3)

    // Đủ thêm 20_000 ms gọi lượt 4 → API trả PAID → dừng hẳn.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ORDER_POLL_INTERVAL_MS + 10)
    })
    expect(request).toHaveBeenCalledTimes(4)
    expect(result.current.data?.status).toBe('PAID')

    // Tiến thêm 2 phút cũng không phát sinh request mới.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(120_000)
    })
    expect(request).toHaveBeenCalledTimes(4)
  })

  it('dừng polling khi rời trang hoặc khi đổi sang đơn khác', async () => {
    vi.useFakeTimers()
    const request = vi.fn<typeof fetch>(async (url) =>
      Response.json({
        id: String(url).split('/').pop(),
        status: 'PENDING',
      }),
    )
    vi.stubGlobal('fetch', request)

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { rerender, unmount } = renderHook(({ id }) => useOrderPolling(id, { random: () => 0.25 }), {
      initialProps: { id: 'ord-a' },
      wrapper: makeWrapper(client),
    })

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(request).toHaveBeenCalledTimes(1)
    expect(request.mock.calls[0][0]).toBe('/api/v1/orders/ord-a')

    // Đổi đơn trước khi hết jitter của ord-a: huỷ lịch cũ của ord-a và đọc ngay ord-b.
    rerender({ id: 'ord-b' })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(request).toHaveBeenCalledTimes(2)
    expect(request.mock.calls[1][0]).toBe('/api/v1/orders/ord-b')

    // Tại mốc jitter 5_001 ms chỉ có ord-b được đọc, ord-a không còn chạy.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_001)
    })
    expect(request).toHaveBeenCalledTimes(3)
    expect(request.mock.calls[2][0]).toBe('/api/v1/orders/ord-b')

    // Rời trang (unmount): không gọi thêm bất kỳ lượt nào.
    unmount()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(request).toHaveBeenCalledTimes(3)
  })

  it('không gửi chồng request khi lượt trước vẫn đang chạy ở mốc kế tiếp (single-flight)', async () => {
    vi.useFakeTimers()
    const slowSecondCall = deferred<Response>()
    let count = 0
    const request = vi.fn<typeof fetch>(() => {
      count += 1
      if (count === 2) return slowSecondCall.promise
      return Promise.resolve(Response.json({ id: 'ord-slow', status: 'PENDING' }))
    })
    vi.stubGlobal('fetch', request)

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    renderHook(() => useOrderPolling('ord-slow', { random: () => 0.2 }), {
      wrapper: makeWrapper(client),
    })

    // Lượt 1 hoàn tất ở t = 0 → lên lịch lượt 2 ở t = 4_001 ms.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(request).toHaveBeenCalledTimes(1)

    // t = 4_001 ms: lượt 2 bắt đầu nhưng treo chưa trả về.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4_001)
    })
    expect(request).toHaveBeenCalledTimes(2)

    // Trôi qua hẳn 25 giây (vượt mốc 20 giây kế tiếp) và phát sự kiện online: vẫn chỉ có 1 request đang chạy.
    await act(async () => {
      window.dispatchEvent(new Event('online'))
      await vi.advanceTimersByTimeAsync(25_000)
    })
    expect(request).toHaveBeenCalledTimes(2)

    // Khi lượt 2 trả về, lịch 20 giây tiếp theo mới được đặt lại.
    await act(async () => {
      slowSecondCall.resolve(Response.json({ id: 'ord-slow', status: 'PENDING' }))
      await Promise.resolve()
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ORDER_POLL_INTERVAL_MS - 1)
    })
    expect(request).toHaveBeenCalledTimes(2)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(request).toHaveBeenCalledTimes(3)
  })

  it('không làm đứt chu trình polling và không bắn trùng request khi timer tới hạn đúng lúc có lượt đọc khác đang chạy', async () => {
    vi.useFakeTimers()
    const externalInFlight = deferred<Response>()
    let count = 0
    const request = vi.fn<typeof fetch>(() => {
      count += 1
      if (count === 2) return externalInFlight.promise
      return Promise.resolve(
        Response.json({
          id: 'ord-concurrent',
          status: count >= 3 ? 'PAID' : 'PENDING',
        }),
      )
    })
    vi.stubGlobal('fetch', request)

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { result } = renderHook(() => useOrderPolling('ord-concurrent', { random: () => 0.25 }), {
      wrapper: makeWrapper(client),
    })

    // Lượt 1 hoàn tất ở t = 0 → timer lượt 2 được hẹn tại t = 5_001 ms.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(request).toHaveBeenCalledTimes(1)

    // Tại t = 3_000 ms (trước khi timer tới hạn), một nơi khác kích hoạt đọc lại cùng đơn và request này còn đang tải.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_000)
      void client.invalidateQueries({ queryKey: ['/orders/ord-concurrent'] })
      await Promise.resolve()
    })
    expect(request).toHaveBeenCalledTimes(2)

    // Đến t = 5_001 ms timer tới hạn trong lúc request #2 vẫn đang chạy:
    // không được bắn thêm request chồng và cũng không được làm mất lịch tiếp theo.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_001)
    })
    expect(request).toHaveBeenCalledTimes(2)

    // Tại t = 8_000 ms request #2 trả về PENDING → hook phải tiếp tục đặt lịch chu kỳ 20_000 ms kế tiếp.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_999)
      externalInFlight.resolve(Response.json({ id: 'ord-concurrent', status: 'PENDING' }))
      await Promise.resolve()
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ORDER_POLL_INTERVAL_MS - 1)
    })
    expect(request).toHaveBeenCalledTimes(2)

    // Đủ 20_000 ms kể từ lúc request #2 xong → lượt 3 chạy và chốt PAID.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(11)
    })
    expect(request).toHaveBeenCalledTimes(3)
    expect(result.current.data?.status).toBe('PAID')
  })

  it('giãn khoảng chờ khi lỗi mạng hoặc 429 và tôn trọng header Retry-After kể cả khi có sự kiện online', async () => {
    vi.useFakeTimers()
    const request = vi
      .fn<typeof fetch>()
      // Lượt 1 (t = 0): PENDING → jitter 2_001 ms
      .mockResolvedValueOnce(Response.json({ id: 'ord-backoff', status: 'PENDING' }))
      // Lượt 2 (t = 2_001 ms): lỗi mạng → giãn 40_000 ms
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      // Lượt 3 (t = 42_001 ms): HTTP 429 kèm Retry-After: 45 → chờ đúng 45_000 ms
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ title: 'Too Many Requests', status: 429, code: 'RATE_LIMITED' }), {
          status: 429,
          headers: { 'Content-Type': 'application/problem+json', 'Retry-After': '45' },
        }),
      )
      // Lượt 4 (t = 87_001 ms): phục hồi PENDING → trở về chu kỳ chuẩn 20_000 ms
      .mockResolvedValueOnce(Response.json({ id: 'ord-backoff', status: 'PENDING' }))
      // Lượt 5 (t = 107_001 ms): PAID → dừng
      .mockResolvedValueOnce(Response.json({ id: 'ord-backoff', status: 'PAID' }))
    vi.stubGlobal('fetch', request)

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const { result } = renderHook(() => useOrderPolling('ord-backoff', { random: () => 0.1 }), {
      wrapper: makeWrapper(client),
    })

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(request).toHaveBeenCalledTimes(1)

    // Chạy đến lượt 2 (2_001 ms) gặp lỗi mạng → phải chờ đủ 40_000 ms (ở 20_000 ms chưa gọi lại).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_001)
    })
    expect(request).toHaveBeenCalledTimes(2)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(39_999)
    })
    expect(request).toHaveBeenCalledTimes(2)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(request).toHaveBeenCalledTimes(3)

    // Lượt 3 nhận 429 + Retry-After: 45 → dù trình duyệt phát sự kiện `online` giữa chừng vẫn không được gọi sớm.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000)
      window.dispatchEvent(new Event('online'))
      await vi.advanceTimersByTimeAsync(39_999)
    })
    expect(request).toHaveBeenCalledTimes(3)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(request).toHaveBeenCalledTimes(4)

    // Sau khi hồi phục 200 PENDING, nhịp trở lại 20_000 ms và chốt PAID.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ORDER_POLL_INTERVAL_MS + 10)
    })
    expect(request).toHaveBeenCalledTimes(5)
    expect(result.current.data?.status).toBe('PAID')
  })
})

describe('Phối hợp polling thanh toán với SSE của chuông thông báo và chat AI', () => {
  it('chuông thông báo vẫn nhận SSE và làm mới danh sách thông báo nhưng không kích hoạt đọc lại đơn trên Checkout', async () => {
    vi.useFakeTimers()
    const user = { id: 'buyer-1', role: 'BUYER', email: 'buyer@example.test', full_name: 'Buyer' } as const
    sessionStore.set(user)

    let streamController: ReadableStreamDefaultController<Uint8Array> | undefined
    const encoder = new TextEncoder()

    const request = vi.fn<typeof fetch>((input) => {
      const url = String(input)
      if (url === '/api/v1/me/stream') {
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            streamController = controller
          },
        })
        return Promise.resolve(new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } }))
      }
      if (url === '/api/v1/orders?limit=20') {
        return Promise.resolve(Response.json({ data: [] }))
      }
      if (url === '/api/v1/orders/ord-checkout') {
        return Promise.resolve(
          Response.json({
            id: 'ord-checkout',
            code: 'VG888',
            status: 'PENDING',
            expires_at: new Date(Date.now() + 600_000).toISOString(),
            buyer: { full_name: 'Buyer', email: 'buyer@example.test', phone: '+84912345678' },
          }),
        )
      }
      if (url === '/api/v1/me/attendees') {
        return Promise.resolve(Response.json([]))
      }
      throw new Error(`Unexpected URL: ${url}`)
    })
    vi.stubGlobal('fetch', request)

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <AuthContext.Provider value={{ status: 'ready', retry: vi.fn(), user, login: vi.fn(), logout: vi.fn() }}>
          <MemoryRouter initialEntries={['/orders/ord-checkout/checkout']}>
            <NotificationsMenu />
            <Routes>
              <Route path="/orders/:orderId/checkout" element={<CheckoutPage />} />
            </Routes>
          </MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>,
    )

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })

    const countCalls = (target: string) => request.mock.calls.filter(([u]) => String(u) === target).length
    // Chỉ có đúng 1 kết nối SSE từ chuông thông báo; Checkout không mở thêm SSE.
    expect(countCalls('/api/v1/me/stream')).toBe(1)
    expect(countCalls('/api/v1/orders/ord-checkout')).toBe(1)
    expect(countCalls('/api/v1/orders?limit=20')).toBe(1)
    expect(screen.getByRole('heading', { name: 'Thanh toán' })).toBeInTheDocument()

    // Bắn sự kiện SSE từ chuông thông báo: danh sách đơn của chuông được làm mới ngay,
    // nhưng query chi tiết `/api/v1/orders/ord-checkout` KHÔNG bị gọi ngoài lịch polling!
    await act(async () => {
      streamController?.enqueue(encoder.encode('id: evt-1\nevent: payment.failed\ndata: {}\n\n'))
      await vi.advanceTimersByTimeAsync(50)
    })

    expect(countCalls('/api/v1/orders?limit=20')).toBe(2)
    expect(countCalls('/api/v1/orders/ord-checkout')).toBe(1)
    streamController?.close()
  })

  it('chat AI vẫn nhận đầy đủ sự kiện SSE trên /me/stream', async () => {
    vi.useFakeTimers()
    const user = { id: 'buyer-chat', role: 'BUYER' } as const
    sessionStore.set(user)

    const ssePayload = [
      'id: c1\nevent: chat.delta\ndata: {"message_id":"m1","text":"Xin chào từ Vingo AI"}\n\n',
      'id: c2\nevent: chat.done\ndata: {"message_id":"m1"}\n\n',
    ].join('')

    const request = vi.fn<typeof fetch>((input) => {
      const url = String(input)
      if (url === '/api/v1/me/stream') {
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode(ssePayload))
          },
        })
        return Promise.resolve(new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } }))
      }
      throw new Error(`Unexpected URL: ${url}`)
    })
    vi.stubGlobal('fetch', request)

    const client = new QueryClient()
    const { result } = renderHook(() => useChat('buyer-history'), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>
          <AuthContext.Provider value={{ status: 'ready', retry: vi.fn(), user, login: vi.fn(), logout: vi.fn() }}>
            {children}
          </AuthContext.Provider>
        </QueryClientProvider>
      ),
    })

    await act(async () => {
      await vi.advanceTimersByTimeAsync(50)
    })

    expect(result.current.streamReady).toBe(true)
    const assistantTexts = result.current.state.items.filter((i) => i.kind === 'assistant').map((i) => i.text)
    expect(assistantTexts).toContain('Xin chào từ Vingo AI')
  })
})
