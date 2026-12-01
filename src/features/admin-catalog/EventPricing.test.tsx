import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { putPriceTiers, putZonePrices, updateZoneSales } from '@/api/generated/endpoints/admin-catalog/admin-catalog'
import { ApiError } from '@/api/problem'
import EventPricing from './EventPricing'
vi.mock('@/api/generated/endpoints/admin-catalog/admin-catalog', async (original) => ({
  ...(await original<typeof import('@/api/generated/endpoints/admin-catalog/admin-catalog')>()),
  putPriceTiers: vi.fn().mockResolvedValue(undefined),
  putZonePrices: vi.fn().mockResolvedValue(undefined),
  updateZoneSales: vi.fn(),
  getAdminEvent: vi.fn(),
  getSeatLayout: vi.fn(async (id: string) => ({
    id,
    name: id,
    version: 1,
    zones:
      id === 'draft-layout'
        ? [
            { id: 'zone-a', code: 'A1', label: 'Khán đài A1', kind: 'SEATED', capacity: 100 },
            { id: 'zone-ga', code: 'GA', label: 'Khu đứng GA', kind: 'STANDING', capacity: 50 },
          ]
        : [{ id: `zone-${id}`, code: id.toUpperCase(), label: id, capacity: 100 }],
  })),
}))
vi.mock('@/api/generated/endpoints/search/search', () => ({
  getSeatmap: vi.fn(async (id: string) => ({
    zones: [{ zone_id: id === 's1' ? 'zone-l1' : 'zone-l2', tier: { id: 't1' } }],
  })),
}))
vi.mock('./catalog', async (original) => ({
  ...(await original<typeof import('./catalog')>()),
  useLayoutSvg: (id: string) => {
    if (id === 'draft-layout') {
      return {
        data: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400"><rect id="ZONE__A1__SEATED" x="20" y="20" width="120" height="80"/><rect id="ZONE__GA__STANDING" x="180" y="20" width="120" height="80"/></svg>`,
        isError: false,
      }
    }
    const code = id.toUpperCase()
    return {
      data: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400"><rect id="ZONE__${code}__SEATED" x="20" y="20" width="50" height="50"/><g id="CONTENT__${code}"><circle id="SEAT__${code}__A__01" cx="30" cy="30" r="2"/></g></svg>`,
      isError: false,
    }
  },
}))
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private callback: ResizeObserverCallback

      constructor(callback: ResizeObserverCallback) {
        this.callback = callback
      }
      observe() {
        this.callback(
          [{ contentRect: { width: 600, height: 400 } }] as ResizeObserverEntry[],
          this as unknown as ResizeObserver,
        )
      }
      disconnect() {}
    },
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
const event = {
  id: 'event',
  title: 'Sự kiện',
  status: 'PUBLISHED' as const,
  price_tiers: [
    { id: 't1', name: 'Thường', price: 100 },
    { id: 't2', name: 'VIP', price: 200 },
  ],
  showtimes: [
    { id: 's1', seat_layout_id: 'l1', status: 'SCHEDULED' as const },
    { id: 's2', seat_layout_id: 'l2', status: 'SCHEDULED' as const },
  ],
}
function setup() {
  const goStep = vi.fn()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <EventPricing event={event} goStep={goStep} />
      </QueryClientProvider>
    </MemoryRouter>,
  )
  return { goStep, client }
}
it('chọn khu trên sơ đồ giá có minimap và giữ hạng của các sơ đồ khác khi lưu', async () => {
  const { goStep, client } = setup()
  await screen.findByRole('button', { name: /^Bản đồ nhỏ/ })
  const map = screen.getByRole('application')
  const zone = map.querySelector('#ZONE__L1__SEATED')!
  expect(map.querySelector('[id^="SEAT__"]')).toBeNull()
  expect(zone.querySelector('title')?.textContent).toContain('l1')
  fireEvent.click(zone)
  expect(zone).toHaveAttribute('data-map-picked')
  fireEvent.change(screen.getByLabelText('Hạng giá khu l1'), { target: { value: 't2' } })
  fireEvent.click(screen.getByRole('button', { name: 'Tiếp: Xem lại' }))
  await waitFor(() =>
    expect(putZonePrices).toHaveBeenCalledWith('event', [
      { zone_id: 'zone-l1', price_tier_id: 't2' },
      { zone_id: 'zone-l2', price_tier_id: 't1' },
    ]),
  )
  expect(putPriceTiers).toHaveBeenCalled()
  await waitFor(() => expect(goStep).toHaveBeenCalledWith(4))
  client.clear()
})
it('báo rõ khu chưa có giá và số khu đã gán', async () => {
  const { client } = setup()
  fireEvent.change(await screen.findByLabelText('Hạng giá khu l2'), { target: { value: '' } })
  expect(await screen.findByText(/1 khu chưa có giá: L2/)).toBeInTheDocument()
  expect(screen.getByText('1/2 khu có giá')).toBeInTheDocument()
  client.clear()
})
it('không cho lưu khi hai hạng trùng tên', async () => {
  const { client } = setup()
  fireEvent.change(await screen.findByLabelText('Tên hạng 2'), { target: { value: 'thường' } })
  expect(screen.getByRole('button', { name: 'Tiếp: Xem lại' })).toBeDisabled()
  client.clear()
})

it('sự kiện DRAFT hỗ trợ bật/tắt nhiều khu trên sơ đồ và từng khu trong danh sách, tính lại doanh thu và báo lỗi API ở cả chiều rộng 360px', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private callback: ResizeObserverCallback
      constructor(callback: ResizeObserverCallback) {
        this.callback = callback
      }
      observe() {
        this.callback(
          [{ contentRect: { width: 360, height: 480 } }] as ResizeObserverEntry[],
          this as unknown as ResizeObserver,
        )
      }
      disconnect() {}
    },
  )

  const draftEvent = {
    id: 'draft-event',
    title: 'Đêm nhạc Nháp',
    status: 'DRAFT' as const,
    seat_layout_id: 'draft-layout',
    price_tiers: [{ id: 'vip', name: 'VIP', price: 500_000 }],
    zone_prices: [{ zone_id: 'zone-a', price_tier_id: 'vip', display_name: 'Khán đài Trung Tâm' }],
    disabled_zone_ids: [],
    showtimes: [],
  }

  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <EventPricing event={draftEvent} goStep={vi.fn()} />
      </QueryClientProvider>
    </MemoryRouter>,
  )

  await screen.findByRole('button', { name: /^Bản đồ nhỏ/ })
  const map = screen.getByRole('application')

  // Nhãn khu trên sơ đồ ưu tiên display_name (Khán đài Trung Tâm), sau đó tên gốc (Khu đứng GA)
  expect(map.querySelector('[data-map-zone-label="A1"]')?.textContent).toBe('Khán đài Trung Tâm')
  expect(map.querySelector('[data-map-zone-label="GA"]')?.textContent).toBe('Khu đứng GA')

  // Ban đầu: khu A1 bật bán có giá (100 * 500k = 50 tr ₫), khu GA đang bật bán nhưng Chưa có giá
  expect(screen.getByText(/Doanh thu tối đa ước tính \(1\/2 khu bật bán\): ≈ 50 tr ₫/)).toBeInTheDocument()
  expect(screen.getByText(/1 khu chưa có giá: GA/)).toBeInTheDocument()

  // Chọn nhiều khu trên sơ đồ để tắt bán cùng lúc
  vi.mocked(updateZoneSales).mockResolvedValueOnce({
    ...draftEvent,
    disabled_zone_ids: ['zone-a', 'zone-ga'],
  })
  fireEvent.click(map.querySelector('#ZONE__A1__SEATED')!)
  fireEvent.click(map.querySelector('#ZONE__GA__STANDING')!)
  const bulkDisableBtn = screen.getAllByRole('button', { name: 'Không bán' })[0]
  fireEvent.click(bulkDisableBtn)

  await waitFor(() =>
    expect(updateZoneSales).toHaveBeenCalledWith('draft-event', {
      zone_ids: ['zone-a', 'zone-ga'],
      sales_enabled: false,
    }),
  )

  // Sau khi tắt cả 2 khu: cảnh báo 0 khu bật bán, không báo nhầm là "Chưa có giá", doanh thu 0 ₫
  expect(await screen.findByText('Tất cả các khu đang tắt bán')).toBeInTheDocument()
  expect(screen.queryByText(/khu chưa có giá:/)).not.toBeInTheDocument()
  expect(screen.getByText(/Doanh thu tối đa ước tính \(0\/0 khu bật bán\): ≈ 0 ₫/)).toBeInTheDocument()

  // Thao tác từng khu trong danh sách: bật bán lại khu A1 → dùng lại ngay cấu hình giá VIP đã lưu (50 tr ₫)
  vi.mocked(updateZoneSales).mockResolvedValueOnce({
    ...draftEvent,
    disabled_zone_ids: ['zone-ga'],
  })
  fireEvent.click(screen.getByRole('button', { name: 'Bật bán lại khu A1' }))
  await waitFor(() =>
    expect(updateZoneSales).toHaveBeenCalledWith('draft-event', {
      zone_ids: ['zone-a'],
      sales_enabled: true,
    }),
  )
  expect(await screen.findByText(/Doanh thu tối đa ước tính \(1\/1 khu bật bán\): ≈ 50 tr ₫/)).toBeInTheDocument()

  // Khi API trả lỗi, hiển thị thông báo lỗi rõ ràng trên giao diện
  vi.mocked(updateZoneSales).mockRejectedValueOnce(
    new ApiError(409, { status: 409, code: 'EVENT_LOCKED', title: 'Locked', detail: 'Sự kiện không còn DRAFT' }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Bật bán lại khu GA' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/Sự kiện đã mở bán/)

  client.clear()
})
