import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { normalizeBlock, type ChatBlockType } from '@/features/chat/chatApi'

import { parseStatCards } from './adminPayloads'
import { parseConfirmAction, parseEventList, parseOrderSummary, parseSeatMap } from './payloads'
import { BlockView } from './registry'

const wrap = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>)
const block = (type: string, payload: Record<string, unknown>) => ({ id: 'b', type: type as ChatBlockType, payload })

// Các payload dưới đây có dạng đúng như schemas/blocks.py của vingo-agent (develop).

describe('EventList (payload agent thật)', () => {
  const payload = {
    items: [
      {
        event_id: 'e1',
        title: 'HAGL vs Hà Nội FC',
        city_name: 'Gia Lai',
        venue_name: 'SVĐ Pleiku',
        first_starts_at: '2026-11-21T10:00:00Z',
        price_from: 250000,
        on_sale: true,
      },
      { event_id: 'e2', title: 'Đã đóng bán', on_sale: false },
    ],
  }

  it('đọc items, hiện giờ/sân/giá và badge mở bán', () => {
    const { events } = parseEventList(block('EventList', payload))
    expect(events).toHaveLength(2)
    expect(events[0]).toMatchObject({ eventId: 'e1', title: 'HAGL vs Hà Nội FC', choosable: true, selectable: true })
    expect(events[0].subtitle).toContain('SVĐ Pleiku')
    expect(events[0].priceLine).toMatch(/Từ 250\.000/)
    expect(events[0].badge?.label).toBe('ĐANG MỞ BÁN')
    expect(events[1].selectable).toBe(false)
  })

  it('có nút Chọn cho sự kiện mở bán và gửi block_event; sự kiện đóng bán chỉ có Xem', async () => {
    const onBlockEvent = vi.fn()
    wrap(<BlockView block={block('EventList', payload)} onBlockEvent={onBlockEvent} />)
    const choose = screen.getAllByRole('button', { name: 'Chọn' })
    expect(choose).toHaveLength(1)
    await userEvent.click(choose[0])
    expect(onBlockEvent).toHaveBeenCalledWith(
      'eventlist.select',
      expect.objectContaining({ event_id: 'e1' }),
      expect.any(String),
    )
    expect(screen.getAllByRole('link', { name: 'Xem' })).toHaveLength(2)
  })

  it('dạng cũ (events) vẫn đọc được', () => {
    const { events } = parseEventList(block('EventList', { events: [{ title: 'A', recommended: true }] }))
    expect(events[0]).toMatchObject({ title: 'A', recommended: true, choosable: false })
  })
})

describe('SeatMap (payload agent thật)', () => {
  const seats = [
    { seat_id: 's-b2', row: 'B', number: '2', price: 600000 },
    { seat_id: 's-a10', row: 'A', number: '10', price: 600000 },
    { seat_id: 's-a2', row: 'A', number: '2', price: 600000 },
  ]

  it('gom ghế theo hàng, sắp xếp tự nhiên, không có status thì coi là còn trống', () => {
    const p = parseSeatMap(block('SeatMap', { showtime_id: 'st', zone_id: 'z', available_count: 3, seats }))
    expect(p.rows.map((r) => r.map((c) => c.label))).toEqual([['A-2', 'A-10'], ['B-2']])
    expect(p.rows.flat().every((c) => c.state === 'available')).toBe(true)
    expect(p.priceLabel).toMatch(/600\.000/)
    expect(p.remainingLabel).toBe('Còn 3 ghế')
    expect(p.showtimeId).toBe('st')
    expect(p.selected).toEqual([])
  })

  it('ít ghế hơn available_count là ghế đề xuất: chọn sẵn', () => {
    const p = parseSeatMap(
      block('SeatMap', { showtime_id: 'st', zone_id: 'z', available_count: 40, seats: seats.slice(0, 2) }),
    )
    expect(p.selected).toHaveLength(2)
  })

  it('Admin có status: ghế khóa/đã bán không chọn được', () => {
    const p = parseSeatMap(
      block('SeatMap', {
        showtime_id: 'st',
        zone_id: 'z',
        available_count: 1,
        seats: [
          { seat_id: 'a', row: 'A', number: '1', status: 'AVAILABLE' },
          { seat_id: 'b', row: 'A', number: '2', status: 'BLOCKED' },
          { seat_id: 'c', row: 'A', number: '3', status: 'HELD' },
        ],
      }),
    )
    expect(p.rows[0].map((c) => c.state)).toEqual(['available', 'sold', 'held'])
    expect(p.selected).toEqual([])
  })

  it('đổi ghế gửi kèm showtime_id và zone_id', async () => {
    const onBlockEvent = vi.fn()
    wrap(
      <BlockView
        block={block('SeatMap', { showtime_id: 'st', zone_id: 'z', available_count: 3, seats })}
        onBlockEvent={onBlockEvent}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Ghế A-2' }))
    await userEvent.click(screen.getByRole('button', { name: 'Dùng ghế này' }))
    expect(onBlockEvent).toHaveBeenCalledWith(
      'seatmap.select',
      { seats: ['s-a2'], showtime_id: 'st', zone_id: 'z' },
      expect.any(String),
    )
  })
})

describe('OrderSummary (payload agent thật)', () => {
  it('đọc code, items và starts_at', () => {
    const p = parseOrderSummary(
      block('OrderSummary', {
        order_id: 'o1',
        code: 'VG-1042',
        status: 'PENDING',
        event_title: 'HAGL vs Hà Nội FC',
        starts_at: '2026-11-21T10:00:00Z',
        items: [
          { zone: 'B', row: 'D', number: '14', price: 600000, quantity: 1 },
          { zone: 'B', row: 'D', number: '15', price: 600000, quantity: 1 },
        ],
        total_amount: 1200000,
      }),
    )
    expect(p).toMatchObject({
      orderCode: 'VG-1042',
      zone: 'B',
      seats: ['D-14', 'D-15'],
      quantity: 2,
      status: 'PENDING',
    })
    expect(p.subtitle).toContain('21/11/2026')
    expect(p.totalAmount).toBe(1200000)
  })

  it('khu đứng không có ghế thì hiện số lượng', () => {
    wrap(
      <BlockView
        block={block('OrderSummary', {
          code: 'VG-2',
          event_title: 'Concert',
          items: [{ zone: 'Đứng', price: 250000, quantity: 3 }],
          total_amount: 750000,
        })}
      />,
    )
    expect(screen.getByText('Số lượng')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
  })
})

describe('StatCards (payload agent thật)', () => {
  it('một số liệu {metric, unit, value} thành một thẻ, web chỉ định dạng', () => {
    const { cards } = parseStatCards(
      block('StatCards', {
        metric: 'revenue',
        unit: 'VND',
        from: '2026-11-01T00:00:00Z',
        to: '2026-11-30T00:00:00Z',
        timezone: 'Asia/Ho_Chi_Minh',
        computed_at: '2026-11-30T03:00:00Z',
        value: 1500000000,
      }),
    )
    expect(cards).toHaveLength(1)
    expect(cards[0].label).toBe('DOANH THU')
    expect(cards[0].display).toBe('1,5 tỷ ₫')
  })

  it('thiếu value thì không có thẻ, dạng cũ cards vẫn đọc được', () => {
    expect(parseStatCards(block('StatCards', { metric: 'revenue', unit: 'VND' })).cards).toEqual([])
    expect(parseStatCards(block('StatCards', { cards: [{ label: 'VÉ', value: 5 }] })).cards).toHaveLength(1)
  })
})

describe('ConfirmAction (payload agent thật)', () => {
  const hold = {
    action_id: 'a1',
    version: 2,
    operation: 'HOLD_SEATS',
    expires_at: '2026-11-21T10:05:00Z',
    display: {
      zone: 'B',
      quantity: 2,
      unit_price: 600000,
      total: 1200000,
      currency: 'VND',
      seats: ['D-14', 'D-15'],
      event: 'HAGL vs Hà Nội FC',
      showtime: '2026-11-21T10:00:00Z',
    },
  }

  it('tiêu đề theo thao tác, các dòng tóm tắt lấy từ display, tổng tiền lấy từ agent', () => {
    const p = parseConfirmAction(block('ConfirmAction', hold))
    expect(p.title).toBe('Giữ chỗ')
    expect(p.kind).toBe('HOLD_SEATS')
    const byLabel = Object.fromEntries(p.rows.map((r) => [r.label, r]))
    expect(byLabel['Ghế'].value).toBe('D-14, D-15')
    expect(byLabel['Sự kiện'].value).toBe('HAGL vs Hà Nội FC')
    expect(byLabel['Tổng tiền'].value).toMatch(/1\.200\.000/)
    expect(byLabel['Tổng tiền'].strong).toBe(true)
  })

  it('rows do agent gửi (thay đổi catalog) được ưu tiên', () => {
    const p = parseConfirmAction(
      block('ConfirmAction', { ...hold, operation: 'UPDATE_EVENT', rows: [{ label: 'Tên', value: 'A → B' }] }),
    )
    expect(p.rows).toEqual([{ label: 'Tên', value: 'A → B', strong: false }])
    expect(p.title).toBe('Sửa sự kiện')
  })

  it('không lộ UUID thô trong display', () => {
    const p = parseConfirmAction(
      block('ConfirmAction', {
        action_id: 'a',
        operation: 'BLOCK_SEATS',
        display: {
          showtime_id: '11111111-1111-1111-1111-111111111111',
          seat_ids: ['22222222-2222-2222-2222-222222222222'],
        },
      }),
    )
    expect(p.rows).toEqual([])
    expect(p.title).toBe('Khóa ghế')
  })

  it('bấm Đồng ý gửi action_id và version', async () => {
    const onDecide = vi.fn()
    wrap(<BlockView block={block('ConfirmAction', hold)} onDecide={onDecide} />)
    await userEvent.click(screen.getByRole('button', { name: 'Đồng ý' }))
    expect(onDecide).toHaveBeenCalledWith('a1', 'confirm', { version: 2, confirmPhrase: undefined })
  })
})

describe('PaymentLink và ActionResult', () => {
  it('normalizeBlock quy PaymentLink về PaymentQR, loại khác giữ nguyên', () => {
    expect(normalizeBlock({ type: 'PaymentLink', id: 'x' }).type).toBe('PaymentQR')
    const other = { type: 'SeatMap', id: 'y' }
    expect(normalizeBlock(other)).toBe(other)
  })

  it('PaymentLink hiện nút sang VNPay chỉ với https', () => {
    wrap(
      <BlockView
        block={block('PaymentLink', {
          order_id: 'o1',
          payment_url: 'https://sandbox.vnpayment.vn/pay',
          expires_at: '2099-01-01T00:00:00Z',
        })}
      />,
    )
    expect(screen.getByRole('link', { name: /VNPay/ })).toHaveAttribute('href', 'https://sandbox.vnpayment.vn/pay')
  })

  it('PaymentLink với URL không phải https thì không có liên kết', () => {
    wrap(
      <BlockView
        block={block('PaymentLink', {
          order_id: 'o1',
          payment_url: 'javascript:alert(1)',
          expires_at: '2099-01-01T00:00:00Z',
        })}
      />,
    )
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it.each([
    ['SUCCEEDED', 'THÀNH CÔNG'],
    ['FAILED', 'KHÔNG THÀNH CÔNG'],
    ['UNKNOWN', 'CHƯA RÕ KẾT QUẢ'],
  ])('ActionResult %s hiện nhãn %s kèm thông điệp', (status, label) => {
    wrap(
      <BlockView
        block={block('ActionResult', { action_id: 'a', operation: 'HOLD_SEATS', status, message: 'Thông điệp' })}
      />,
    )
    expect(screen.getByText(label)).toBeInTheDocument()
    expect(screen.getByText('Thông điệp')).toBeInTheDocument()
  })
})
