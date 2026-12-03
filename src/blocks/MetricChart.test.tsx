import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import type { ChatBlockType } from '@/features/chat/chatApi'

import { chartScale, parseStatCards } from './adminPayloads'
import { StatCards } from './StatCards'

const block = (payload: Record<string, unknown>) => ({ id: 'b', type: 'StatCards' as ChatBlockType, payload })

// Dạng getAdminDashboard của vingo-agent: một số liệu kèm chuỗi theo ngày.
const dashboard = {
  metric: 'revenue',
  unit: 'VND',
  from: '2026-10-31T17:00:00Z',
  to: '2026-11-30T17:00:00Z',
  timezone: 'Asia/Ho_Chi_Minh',
  computed_at: '2026-12-01T02:15:00Z',
  value: 66_250_000,
  series: [
    { key: '2026-11-24', value: 32_100_000 },
    { key: '2026-11-25', value: 24_000_000 },
    { key: '2026-11-29', value: 8_400_000 },
    { key: '2026-11-30', value: 1_750_000 },
  ],
}

const withTickets = {
  ...dashboard,
  alternates: [{ metric: 'tickets_sold', unit: 'tickets', value: 42, series: [{ key: '2026-11-24', value: 20 }] }],
}

describe('chuỗi số liệu của dashboard', () => {
  it('đọc series ngày, nhãn trục rút gọn, kỳ báo cáo theo giờ Việt Nam', () => {
    const { cards, series } = parseStatCards(block(dashboard))
    expect(cards[0].period).toBe('01/11 – 30/11/2026')
    expect(series[0].title).toBe('DOANH THU THEO NGÀY')
    expect(series[0].points.map((p) => p.label)).toEqual(['24/11', '25/11', '29/11', '30/11'])
  })

  it('series theo tháng và series rỗng; không có series thì không vẽ', () => {
    const [month] = parseStatCards(block({ ...dashboard, series: [{ key: '2026-10', value: 1 }] })).series
    expect(month).toMatchObject({ grain: 'month', title: 'DOANH THU THEO THÁNG', points: [{ label: '10/2026' }] })
    expect(parseStatCards(block({ ...dashboard, series: [] })).series[0].points).toEqual([])
    expect(parseStatCards(block({ ...dashboard, series: undefined })).series).toEqual([])
  })

  it('tỷ lệ % có thanh tiến độ, kẹp trong 0–100', () => {
    const fill = { ...dashboard, metric: 'fill_rate', unit: 'percent', series: undefined }
    expect(parseStatCards(block({ ...fill, value: 72 })).cards[0].percent).toBe(72)
    expect(parseStatCards(block({ ...fill, value: 130 })).cards[0].percent).toBe(100)
    expect(parseStatCards(block(dashboard)).cards[0].percent).toBeUndefined()
  })

  it('alternates thành thẻ và chuỗi phụ, dùng chung kỳ báo cáo với số chính', () => {
    const { cards, series } = parseStatCards(block(withTickets))
    expect(cards.map((c) => [c.label, c.display, c.period])).toEqual([
      ['DOANH THU', '66,25 triệu ₫', '01/11 – 30/11/2026'],
      ['VÉ ĐÃ BÁN', '42', '01/11 – 30/11/2026'],
    ])
    expect(series.map((s) => [s.name, s.title, s.unit])).toEqual([
      ['Doanh thu', 'DOANH THU THEO NGÀY', 'VND'],
      ['Vé đã bán', 'VÉ ĐÃ BÁN THEO NGÀY', 'tickets'],
    ])
  })
})

describe('chartScale', () => {
  it('chia theo triệu/tỷ ₫ và làm tròn đỉnh trục lên 1-2-5', () => {
    expect(chartScale(32_100_000, 'VND')).toEqual({ divisor: 1e6, unitLabel: 'triệu ₫', top: 50 })
    expect(chartScale(1_940_000_000, 'VND')).toEqual({ divisor: 1e9, unitLabel: 'tỷ ₫', top: 2 })
    expect(chartScale(180, 'tickets')).toEqual({ divisor: 1, unitLabel: 'vé', top: 200 })
    expect(chartScale(0, 'VND').top).toBe(1)
  })
})

describe('StatCards có biểu đồ', () => {
  it('vẽ thẻ và biểu đồ, bảng số liệu mở bằng nút và hiện số đầy đủ', async () => {
    render(<StatCards block={block(dashboard)} />)
    expect(screen.getByText('66,25 triệu ₫')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /DOANH THU THEO NGÀY\. 24\/11: 32\.100\.000/ })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Xem bảng số liệu' }))
    expect(screen.getByRole('table')).toHaveTextContent('1.750.000')
  })

  it('nút chuyển doanh thu/vé đổi biểu đồ; chỉ một chuỗi thì không có nút', async () => {
    const { unmount } = render(<StatCards block={block(withTickets)} />)
    const revenue = screen.getByRole('button', { name: 'Doanh thu' })
    expect(revenue).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Vé đã bán' }))
    expect(screen.getByRole('img', { name: /VÉ ĐÃ BÁN THEO NGÀY\. 24\/11: 20/ })).toBeInTheDocument()
    expect(revenue).toHaveAttribute('aria-pressed', 'false')
    unmount()
    render(<StatCards block={block(dashboard)} />)
    expect(screen.queryByRole('group', { name: 'Chọn số liệu' })).not.toBeInTheDocument()
  })

  it('series rỗng thì báo không có dữ liệu, không vẽ cột', () => {
    render(<StatCards block={block({ ...dashboard, series: [] })} />)
    expect(screen.getByText('Không có dữ liệu trong kỳ đã chọn.')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })
})
