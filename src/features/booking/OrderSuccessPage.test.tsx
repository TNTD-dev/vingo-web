import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import OrderSuccessPage from './OrderSuccessPage'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('OrderSuccessPage', () => {
  it('hiển thị Vé QR đang được phát hành khi lần tải đầu chưa có vé và vẽ thẻ vé ngay khi API trả về', async () => {
    vi.useFakeTimers()

    let ticketReads = 0
    const request = vi.fn<typeof fetch>((input) => {
      const url = String(input)
      if (url === '/api/v1/orders/ord-paid') {
        return Promise.resolve(
          Response.json({
            id: 'ord-paid',
            code: 'VG900',
            status: 'PAID',
            paid_at: '2026-12-01T08:00:00Z',
            buyer: { full_name: 'Minh An', email: 'an@example.test', phone: '+84912345678' },
            event: { id: 'ev-9', title: 'Đêm Nhạc Mùa Đông' },
            showtime: { id: 'st-9', starts_at: '2026-12-20T13:00:00Z' },
          }),
        )
      }
      if (url === '/api/v1/tickets') {
        ticketReads += 1
        if (ticketReads === 1) {
          return Promise.resolve(Response.json({ data: [] }))
        }
        return Promise.resolve(
          Response.json({
            data: [
              {
                id: 'tk-1',
                code: 'TK900A',
                order_code: 'VG900',
                status: 'ISSUED',
                zone: 'VIP',
                row: 'A',
                number: 1,
                event: { id: 'ev-9', title: 'Đêm Nhạc Mùa Đông' },
                showtime: { id: 'st-9', starts_at: '2026-12-20T13:00:00Z' },
              },
              {
                id: 'tk-2',
                code: 'TK900B',
                order_code: 'VG900',
                status: 'ISSUED',
                zone: 'VIP',
                row: 'A',
                number: 2,
                event: { id: 'ev-9', title: 'Đêm Nhạc Mùa Đông' },
                showtime: { id: 'st-9', starts_at: '2026-12-20T13:00:00Z' },
              },
            ],
          }),
        )
      }
      if (url === '/api/v1/tickets/tk-1/qr.png' || url === '/api/v1/tickets/tk-2/qr.png') {
        return Promise.resolve(
          new Response(new Uint8Array([137, 80, 78, 71]), { headers: { 'Content-Type': 'image/png' } }),
        )
      }
      throw new Error(`Unexpected URL: ${url}`)
    })
    vi.stubGlobal('fetch', request)

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/orders/ord-paid/success']}>
          <Routes>
            <Route path="/orders/:orderId/success" element={<OrderSuccessPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    )

    // Lần tải đầu: đơn đã PAID nhưng vé chưa sinh kịp → hiển thị "Vé QR đang được phát hành".
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByRole('heading', { name: 'Thanh toán thành công' })).toBeInTheDocument()
    expect(screen.getByText(/Vé QR đang được phát hành/)).toBeInTheDocument()

    // Lượt đọc vé kế tiếp (3 giây sau): API trả về 2 vé → cập nhật câu thông báo và hiển thị thẻ vé.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_100)
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(ticketReads).toBeGreaterThanOrEqual(2)
    expect(screen.getByText(/2 vé QR đã được phát hành/)).toBeInTheDocument()
    expect(screen.getByText('VÉ ĐIỆN TỬ · #TK900A')).toBeInTheDocument()
    expect(screen.getByText('VÉ ĐIỆN TỬ · #TK900B')).toBeInTheDocument()
  })
})
