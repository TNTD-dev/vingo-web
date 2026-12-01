import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { ChatBlockType } from '@/features/chat/chatApi'

import {
  parseAdminTable,
  parsePaymentStatus,
  parseShowtimeList,
  parseTicketList,
  parseZoneAvailability,
} from './listPayloads'
import { BlockView } from './registry'

const wrap = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>)
const block = (type: string, payload: Record<string, unknown>) => ({ id: 'b', type: type as ChatBlockType, payload })

describe('parse payload 5 block danh sách', () => {
  it('payload rỗng hoặc sai kiểu không làm văng lỗi', () => {
    expect(() =>
      [parseShowtimeList, parseZoneAvailability, parsePaymentStatus, parseTicketList, parseAdminTable].forEach((p) =>
        p({}),
      ),
    ).not.toThrow()
    expect(parseShowtimeList({ payload: { items: 'x' } }).items).toEqual([])
    expect(parseZoneAvailability({ payload: { zones: [{ name: 'B', seats_left: -3 }] } }).zones[0].seatsLeft).toBe(0)
    expect(parseAdminTable({ payload: { columns: ['a', 1], rows: [[1], 'x'] } })).toEqual({
      kind: undefined,
      columns: ['a'],
      rows: [[1]],
    })
  })
})

describe('ShowtimeList', () => {
  const payload = {
    items: [
      {
        showtime_id: 's1',
        starts_at: '2026-11-21T10:00:00Z',
        venue_name: 'SVĐ Thống Nhất',
        status: 'ON_SALE',
        sold_out: false,
      },
      { showtime_id: 's2', starts_at: '2026-11-22T12:00:00Z', status: 'ON_SALE', sold_out: true },
      { showtime_id: 's3', starts_at: '2026-11-29T10:00:00Z', status: 'SCHEDULED', sold_out: false },
    ],
  }

  it('khoá suất hết chỗ hoặc chưa mở bán và đánh dấu ô vừa chọn', async () => {
    const onBlockEvent = vi.fn()
    wrap(<BlockView block={block('ShowtimeList', payload)} onBlockEvent={onBlockEvent} />)
    const select = screen.getByRole('button', { name: /ĐANG MỞ BÁN/ })
    expect(screen.getByRole('button', { name: /HẾT CHỖ/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /CHƯA MỞ BÁN/ })).toBeDisabled()
    await userEvent.click(select)
    expect(onBlockEvent).toHaveBeenCalledWith('showtimelist.select', { showtime_id: 's1' }, 'Chọn suất 17:00 21/11')
    expect(screen.getByRole('button', { name: /ĐÃ CHỌN/, pressed: true })).toBe(select)
  })

  it('nhóm suất theo tháng ở Việt Nam và giữ thứ tự thời gian giữa các trạng thái', async () => {
    const upcoming = {
      showtime_id: 's4',
      starts_at: '2026-11-30T18:00:00Z',
      sale_opens_at: '2026-11-27T18:00:00Z',
      status: 'SCHEDULED',
    }
    const data = {
      event_title: 'Đêm nhạc',
      image_url: '/poster.png',
      items: [upcoming, ...[...payload.items].reverse(), { ...upcoming, showtime_id: 's5', status: 'ON_SALE' }],
    }
    const parsed = parseShowtimeList(block('ShowtimeList', data))
    expect(parsed).toMatchObject({ eventTitle: 'Đêm nhạc', imageUrl: '/poster.png' })
    expect(parsed.items[0].saleOpensAt).toBe(upcoming.sale_opens_at)
    expect(parsed.items[1].saleOpensAt).toBeUndefined()
    wrap(<BlockView block={block('ShowtimeList', data)} onBlockEvent={vi.fn()} />)
    expect(screen.getByText('SVĐ Thống Nhất · 5 suất')).toBeInTheDocument()
    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([
      'THÁNG 11 / 2026',
      'THÁNG 12 / 2026',
    ])
    const buttons = screen.getAllByRole('button')
    expect(buttons[0]).toHaveTextContent('21/11')
    expect(buttons[1]).toHaveTextContent('HẾT CHỖ')
    expect(buttons[3]).toHaveTextContent('MỞ BÁN 28/11')
    await userEvent.click(buttons[0])
    expect(buttons[4]).toBeDisabled()
  })
})

describe('ZoneAvailability', () => {
  it('khu hết chỗ không có nút, khu sắp hết có cảnh báo', async () => {
    const onBlockEvent = vi.fn()
    wrap(
      <BlockView
        onBlockEvent={onBlockEvent}
        block={block('ZoneAvailability', {
          showtime_id: 's1',
          zones: [
            { zone_id: 'z1', name: 'VIP', seating: 'SEATED', price: 1200000, seats_left: 12 },
            { zone_id: 'z2', name: 'Khu C', seating: 'STANDING', price: 250000, seats_left: 0 },
          ],
        })}
      />,
    )
    expect(screen.getByText('SẮP HẾT')).toBeInTheDocument()
    expect(screen.getByText('HẾT CHỖ')).toBeInTheDocument()
    const buttons = screen.getAllByRole('button', { name: 'Chọn khu' })
    expect(buttons).toHaveLength(1)
    await userEvent.click(buttons[0])
    expect(onBlockEvent).toHaveBeenCalledWith('zonelist.select', { showtime_id: 's1', zone_id: 'z1' }, 'Chọn khu VIP')
  })
})

describe('PaymentStatus', () => {
  it('chỉ SUCCEEDED mới nói đã nhận thanh toán; trạng thái khác thì không', () => {
    const { unmount } = wrap(<BlockView block={block('PaymentStatus', { status: 'OPEN', amount: 1200000 })} />)
    expect(screen.queryByText(/đã nhận thanh toán/i)).not.toBeInTheDocument()
    unmount()
    wrap(<BlockView block={block('PaymentStatus', { status: 'SUCCEEDED', amount: 1200000 })} />)
    expect(screen.getAllByText(/đã nhận thanh toán/i).length).toBeGreaterThan(0)
  })

  it('NEEDS_REVIEW dặn không thanh toán lại, REJECTED là không thành công', () => {
    const { unmount } = wrap(<BlockView block={block('PaymentStatus', { status: 'NEEDS_REVIEW', amount: 1 })} />)
    expect(screen.getByText(/không thanh toán lại/i)).toBeInTheDocument()
    unmount()
    wrap(<BlockView block={block('PaymentStatus', { status: 'REJECTED', amount: 1 })} />)
    expect(screen.getByText('KHÔNG THÀNH CÔNG')).toBeInTheDocument()
  })
})

describe('TicketList', () => {
  it('tách vé sắp diễn ra và đã qua, link tới trang vé', () => {
    const future = new Date(Date.now() + 7 * 86400000).toISOString()
    const past = new Date(Date.now() - 7 * 86400000).toISOString()
    wrap(
      <BlockView
        block={block('TicketList', {
          items: [
            {
              ticket_id: 't1',
              code: 'VG-8F2K',
              status: 'ISSUED',
              event_title: 'HAGL vs Hà Nội FC',
              starts_at: future,
              zone: 'B',
              row: 'D',
              number: '14',
            },
            {
              ticket_id: 't2',
              code: 'VG-71AC',
              status: 'USED',
              event_title: 'TP.HCM vs Bình Dương',
              starts_at: past,
              zone: 'A',
            },
          ],
        })}
      />,
    )
    expect(screen.getByText(/SẮP DIỄN RA · 1 VÉ/)).toBeInTheDocument()
    expect(screen.getByText(/ĐÃ QUA · 1 VÉ/)).toBeInTheDocument()
    expect(screen.getByText('Khu B · Ghế D-14 · #VG-8F2K')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Xem vé' })[0]).toHaveAttribute('href', '/tickets/t1')
  })
})

describe('AdminTable', () => {
  it('ẩn cột ID, định dạng ngày và hiện pill trạng thái', () => {
    wrap(
      <BlockView
        block={block('AdminTable', {
          kind: 'EVENTS',
          columns: ['event_id', 'title', 'first_starts_at', 'status'],
          rows: [['e1', 'HAGL vs Hà Nội FC', '2026-11-21T10:00:00Z', 'ON_SALE']],
        })}
      />,
    )
    expect(screen.queryByText('e1')).not.toBeInTheDocument()
    expect(screen.getByText('HAGL vs Hà Nội FC')).toBeInTheDocument()
    expect(screen.getByText('17:00 21/11/2026')).toBeInTheDocument()
    expect(screen.getByText('ON_SALE')).toBeInTheDocument()
    expect(screen.getByText('1 MỤC')).toBeInTheDocument()
  })

  it('ORDERS: đơn NEEDS_REVIEW chỉ có ghi chú, ô thiếu hiện dấu gạch và số tiền theo VND', () => {
    wrap(
      <BlockView
        block={block('AdminTable', {
          kind: 'ORDERS',
          columns: ['order_id', 'code', 'status', 'event_title', 'starts_at', 'total_amount', 'created_at', 'message'],
          rows: [
            ['o1', 'VG-1', 'PAID', 'HAGL vs Hà Nội FC', '2026-11-21T10:00:00Z', 1200000, '2026-11-10T03:00:00Z', null],
            ['o2', 'VG-2', 'NEEDS_REVIEW', null, null, null, null, 'Xử lý trong Admin Portal.'],
          ],
        })}
      />,
    )
    expect(screen.getByText('Đặt lúc')).toBeInTheDocument()
    expect(screen.getByText('PAID')).toBeInTheDocument()
    expect(screen.getByText('NEEDS_REVIEW')).toBeInTheDocument()
    expect(screen.getByText('Xử lý trong Admin Portal.')).toBeInTheDocument()
    expect(screen.getByText(/1\.200\.000/)).toBeInTheDocument()
    expect(screen.getAllByText('—').length).toBeGreaterThan(0)
    expect(screen.getByText('2 MỤC')).toBeInTheDocument()
  })

  it('CHECKINS: nhãn tiếng Việt và pill kết quả quét', () => {
    wrap(
      <BlockView
        block={block('AdminTable', {
          kind: 'CHECKINS',
          columns: ['ticket_code', 'result', 'at'],
          rows: [
            ['VG-8F2K', 'OK', '2026-11-21T10:00:00Z'],
            ['VG-8F2K', 'ALREADY_USED', '2026-11-21T10:01:00Z'],
            [null, 'INVALID_QR', '2026-11-21T10:02:00Z'],
          ],
        })}
      />,
    )
    expect(screen.getByText('Mã vé')).toBeInTheDocument()
    expect(screen.getByText('Kết quả quét')).toBeInTheDocument()
    expect(screen.getByText('OK')).toBeInTheDocument()
    expect(screen.getByText('ALREADY_USED')).toBeInTheDocument()
    expect(screen.getByText('INVALID_QR')).toBeInTheDocument()
    expect(screen.getByText('17:00 21/11/2026')).toBeInTheDocument()
  })

  it('AUDIT_LOGS: ẩn entity_id, via_agent hiện Có/Không', () => {
    wrap(
      <BlockView
        block={block('AdminTable', {
          kind: 'AUDIT_LOGS',
          columns: ['action', 'entity', 'entity_id', 'actor_name', 'via_agent', 'at'],
          rows: [
            ['PUBLISH_EVENT', 'EVENT', 'e1', 'Admin A', true, '2026-11-21T10:00:00Z'],
            ['UPDATE_VENUE', 'VENUE', null, null, false, '2026-11-21T11:00:00Z'],
          ],
        })}
      />,
    )
    expect(screen.queryByText('e1')).not.toBeInTheDocument()
    expect(screen.queryByText('ENTITY ID')).not.toBeInTheDocument()
    expect(screen.getByText('Qua Vingo')).toBeInTheDocument()
    expect(screen.getByText('Có')).toBeInTheDocument()
    expect(screen.getByText('Không')).toBeInTheDocument()
    expect(screen.getByText('Admin A')).toBeInTheDocument()
  })
})
