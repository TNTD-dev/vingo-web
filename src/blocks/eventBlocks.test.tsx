import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { expect, it, vi } from 'vitest'
import { BlockView } from '@/blocks/registry'
import type { ChatBlock } from '@/features/chat/chatApi'

vi.mock('@/features/copilot/eventMap', () => ({
  useEventMap: () => ({
    data: { seatCounts: { A: 10 } },
    zones: [
      { code: 'A', stand_code: 'Đông', level: 2 },
      { code: 'B', stand_code: 'Đông', level: 3 },
      { code: 'C', stand_code: 'Tây', level: 3 },
      { code: 'D-VIP', stand_code: 'Tây', level: 4 },
    ],
  }),
}))

const layout = {
  layout_id: 'layout-1',
  venue_id: 'venue-1',
  venue_name: 'Pleiku',
  layout_name: 'Sơ đồ bóng đá',
  layout_type: 'FOOTBALL',
  zone_count: 2,
}
const draftEvent: ChatBlock = {
  type: 'EventForm',
  payload: {
    layout,
    prefill: {
      category: 'FOOTBALL',
      title: 'HAGL vs Nam Định',
      home_team: 'HAGL',
      away_team: 'Nam Định',
      max_tickets_per_order: 6,
    },
  },
}

it('đánh dấu ô được điền sẵn, ghép tên bóng đá đến khi sửa tay và gửi bản soạn sự kiện', async () => {
  const user = userEvent.setup()
  const submit = vi.fn(() => true)
  render(<BlockView block={draftEvent} onEventDraft={submit} />)
  const home = screen.getByRole('textbox', { name: 'Đội nhà *' })
  expect(home.closest('label')).toHaveClass('[&_:is(input,select,textarea)]:border-agent')
  expect(home.closest('label')).toHaveClass('[&_:is(input,select,textarea)]:border-[1.5px]')
  const form = screen.getByRole('form', { name: 'Thông tin sự kiện' })
  expect(form).not.toHaveTextContent('✦')
  expect(within(form).getByRole('button', { name: 'Tăng vé tối đa' })).toBeEnabled()
  const title = screen.getByRole('textbox', { name: 'Tên hiển thị *' })
  await user.type(screen.getByRole('textbox', { name: 'Vòng' }), '14')
  expect(title).toHaveValue('HAGL vs Nam Định · Vòng 14')
  await user.clear(title)
  await user.type(title, 'Derby Pleiku')
  await user.clear(home)
  expect(screen.getByRole('button', { name: 'Xem lại & tạo' })).toBeDisabled()
  await user.type(home, 'HAGL')
  await user.type(screen.getByRole('textbox', { name: 'Vòng' }), 'B')
  expect(title).toHaveValue('Derby Pleiku')
  await user.click(screen.getByRole('button', { name: 'Xem lại & tạo' }))
  expect(submit).toHaveBeenCalledWith('Tạo sự kiện Derby Pleiku', {
    event_draft: {
      category: 'FOOTBALL',
      title: 'Derby Pleiku',
      description: null,
      home_team: 'HAGL',
      away_team: 'Nam Định',
      league: null,
      round: '14B',
      seat_layout_id: 'layout-1',
      max_tickets_per_order: 6,
      poster_mobile_url: null,
      poster_desktop_url: null,
    },
  })
  expect(title).toBeDisabled()
  expect(screen.getByText('Đã gửi để xem lại.')).toBeInTheDocument()
})

it('khoá tạo sự kiện khi chưa có sơ đồ dù đã điền đủ hai đội', () => {
  render(
    <BlockView block={{ ...draftEvent, payload: { ...draftEvent.payload, layout: null } }} onEventDraft={vi.fn()} />,
  )
  expect(screen.getByRole('button', { name: 'Xem lại & tạo' })).toBeDisabled()
})

it('chặn giờ sai thứ tự và gửi giờ Việt Nam dưới dạng ISO UTC', async () => {
  const submit = vi.fn(() => true)
  render(
    <BlockView
      block={{
        type: 'ShowtimeDraftForm',
        payload: {
          layout,
          event_id: 'event-1',
          event_title: 'Derby',
          event_status: 'DRAFT',
          showtimes: [],
          prefill: {
            sale_opens_at: '2026-12-07T02:00:00Z',
            sale_closes_at: '2026-12-12T10:00:00Z',
            starts_at: '2026-12-12T12:00:00Z',
            ends_at: '2026-12-12T11:00:00Z',
          },
        },
      }}
      onEventDraft={submit}
    />,
  )
  expect(screen.getByLabelText(/Giờ bắt đầu/)).toHaveValue('19:00')
  expect(
    within(screen.getByRole('list', { name: 'Trục thời gian' }))
      .getAllByRole('listitem')
      .map((item) => item.textContent),
  ).toEqual(['Mở bán07/12, 09:00', 'Đóng bán12/12, 17:00', 'Bắt đầu12/12, 19:00', 'Kết thúc12/12, 18:00'])
  expect(screen.getByRole('alert')).toHaveTextContent('Giờ không đúng thứ tự')
  const button = screen.getByRole('button', { name: 'Xem lại & tạo suất' })
  expect(button).toBeDisabled()
  const end = screen.getByLabelText(/Giờ kết thúc/)
  fireEvent.change(end, { target: { value: '21:30' } })
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  await userEvent.click(button)
  expect(submit).toHaveBeenCalledWith(expect.any(String), {
    showtime_draft: {
      event_id: 'event-1',
      sale_opens_at: '2026-12-07T02:00:00.000Z',
      sale_closes_at: '2026-12-12T10:00:00.000Z',
      starts_at: '2026-12-12T12:00:00.000Z',
      ends_at: '2026-12-12T14:30:00.000Z',
    },
  })
  expect(end).toBeDisabled()
})

const pricing = (status: string, bTier: string | null = null): ChatBlock => ({
  type: 'EventPricingForm',
  payload: {
    layout,
    event_id: 'event-1',
    event_status: status,
    tiers: [
      {
        price_tier_id: 'vip-1',
        name: 'VIP',
        price: 800000,
        color: '#E4572E',
        suggested: true,
        rule_summary: 'VIP · gần sân',
      },
      { price_tier_id: 'general-1', name: 'Phổ thông', price: 450000, color: '#F2B134', suggested: false },
    ],
    zones: [
      {
        zone_id: 'zone-a',
        code: 'A',
        label: 'Khu A',
        kind: 'SEATED',
        capacity: null,
        tier_name: 'VIP',
        sales_enabled: true,
        suggested: false,
      },
      {
        zone_id: 'zone-b',
        code: 'B',
        label: 'Khu B',
        kind: 'STANDING',
        capacity: 100,
        tier_name: bTier,
        sales_enabled: true,
        suggested: false,
      },
    ],
  },
})

it('đổi hạng, tắt bán, thêm hạng và gửi giá kèm toàn bộ khu', async () => {
  const user = userEvent.setup()
  const submit = vi.fn(() => true)
  render(<BlockView block={pricing('DRAFT')} onEventDraft={submit} />)
  const review = () => screen.getByRole('button', { name: 'Xem lại & lưu' })
  expect(review()).toBeDisabled()
  expect(screen.getByRole('textbox', { name: 'Giá hạng 1' })).toHaveValue('800.000 đ')
  expect(screen.getByText('VIP · gần sân')).toBeInTheDocument()
  await user.click(screen.getAllByText('Xem khu', { selector: 'summary' })[0])
  await user.click(screen.getByRole('button', { name: 'Chọn khu A' }))
  await user.selectOptions(screen.getByRole('combobox', { name: 'Hạng vé khu A' }), '1')
  await user.click(screen.getByRole('button', { name: '1/2 khu đã gán · 1 khu chưa gán' }))
  expect(screen.queryByRole('textbox', { name: 'Tên hạng 1' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Chọn khu B' }))
  await user.selectOptions(screen.getByRole('combobox', { name: 'Hạng vé khu B' }), 'off')
  expect(screen.getByText(/10 ghế mở bán · Doanh thu tối đa 4.500.000 đ/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '+ Thêm hạng vé' }))
  expect(review()).toBeDisabled()
  await user.type(screen.getByRole('textbox', { name: 'Tên hạng 3' }), 'Hạng C')
  fireEvent.change(screen.getByRole('textbox', { name: 'Giá hạng 3' }), { target: { value: '220000' } })
  await user.click(review())
  expect(submit).toHaveBeenCalledWith('Cấu hình hạng vé và giá cho sự kiện này', {
    pricing_draft: {
      event_id: 'event-1',
      tiers: [
        { price_tier_id: 'vip-1', name: 'VIP', price: 800000, color: '#E4572E' },
        { price_tier_id: 'general-1', name: 'Phổ thông', price: 450000, color: '#F2B134' },
        { name: 'Hạng C', price: 220000, color: '#4EA8DE' },
      ],
      zones: [
        { zone_id: 'zone-a', tier_name: 'Phổ thông' },
        { zone_id: 'zone-b', tier_name: null },
      ],
    },
  })
  expect(screen.getByRole('textbox', { name: 'Tên hạng 3' })).toBeDisabled()
})

it('gán nhanh theo khán đài, tầng, khu gần sân, mã VIP và các khu còn thiếu', async () => {
  const user = userEvent.setup()
  const submit = vi.fn()
  const block = pricing('DRAFT')
  const payload = block.payload as { tiers: { suggested: boolean }[]; zones: { zone_id: string }[] }
  payload.tiers.forEach((tier) => {
    tier.suggested = false
  })
  payload.zones.push(
    ...['C', 'D-VIP', 'E', 'F'].map((code) => ({
      zone_id: code,
      code,
      label: `Khu ${code}`,
      kind: 'STANDING',
      capacity: 50,
      tier_name: null,
      sales_enabled: code !== 'F',
    })),
  )
  render(<BlockView block={block} onEventDraft={submit} />)

  const expectMissing = (assigned: number, missing: number) => {
    expect(
      screen.getByRole('button', { name: `${assigned}/6 khu đã gán · ${missing} khu chưa gán` }),
    ).toBeInTheDocument()
    if (missing)
      expect(screen.getByRole('alert')).toHaveTextContent(`Còn ${missing} khu bật bán chưa được gán hạng vé.`)
  }
  const tier = screen.getByRole('combobox', { name: 'Hạng vé gán nhanh' })
  const group = (name: string) => screen.getByRole('button', { name })
  expectMissing(1, 4)
  expect(tier).toHaveValue('0')
  expect(screen.getByText('Gán vào VIP:')).toBeInTheDocument()
  await user.click(group('Khán đài Đông · 2'))
  expectMissing(2, 3)
  await user.selectOptions(tier, '1')
  expect(screen.getByText('Gán vào Phổ thông:')).toBeInTheDocument()
  await user.click(group('Tầng 3 · 2'))
  expectMissing(3, 2)
  await user.click(group('Gần sân · 2'))
  await user.click(group('Khu có VIP trong mã · 1'))
  expectMissing(4, 1)
  await user.selectOptions(tier, '0')
  await user.click(group('Tất cả khu chưa gán · 1'))
  expectMissing(5, 0)
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  await user.click(group('Xem lại & lưu'))
  expect(submit).toHaveBeenCalledWith(expect.any(String), {
    pricing_draft: {
      event_id: 'event-1',
      tiers: [
        { price_tier_id: 'vip-1', name: 'VIP', price: 800000, color: '#E4572E' },
        { price_tier_id: 'general-1', name: 'Phổ thông', price: 450000, color: '#F2B134' },
      ],
      zones: [
        { zone_id: 'zone-a', tier_name: 'Phổ thông' },
        { zone_id: 'zone-b', tier_name: 'Phổ thông' },
        { zone_id: 'C', tier_name: 'Phổ thông' },
        { zone_id: 'D-VIP', tier_name: 'Phổ thông' },
        { zone_id: 'E', tier_name: 'VIP' },
        { zone_id: 'F', tier_name: null },
      ],
    },
  })
})

it('chia đều khán đài gần sân Mỹ Đình cho hai hạng VIP cùng giá và hoàn tác', async () => {
  const user = userEvent.setup()
  const submit = vi.fn()
  const block = pricing('DRAFT')
  const codes = ['D', 'B', 'C', 'A'].flatMap((stand) => [`${stand}-T5-Z01`, `${stand}-T2-Z01`])
  const disabledCode = 'A-T2-Z02'
  const allCodes = [...codes, disabledCode]
  block.payload = {
    ...block.payload,
    tiers: [
      { price_tier_id: null, name: 'VIP 1', price: 800000 },
      { price_tier_id: null, name: 'VIP 2', price: 800000 },
      { price_tier_id: null, name: 'NORMAL', price: 300000 },
    ],
    zones: allCodes.map((code) => ({
      zone_id: code,
      code,
      label: code,
      kind: 'STANDING',
      capacity: 50,
      tier_name: null,
      sales_enabled: code !== disabledCode,
    })),
  }
  render(<BlockView block={block} onEventDraft={submit} />)

  const auto = screen.getByRole('button', { name: 'Tự gán' })
  const review = screen.getByRole('button', { name: 'Xem lại & lưu' })
  await user.click(auto)
  expect(screen.getByRole('status')).toHaveTextContent(
    'VIP 1: khán đài A, B gần sân · 2 khu; VIP 2: khán đài C, D gần sân · 2 khu; NORMAL: 4 khu',
  )
  expect(review).toBeEnabled()
  await user.click(screen.getByRole('button', { name: 'Hoàn tác' }))
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  expect(review).toBeDisabled()
  await user.click(auto)
  await user.click(review)
  expect(submit).toHaveBeenCalledWith(expect.any(String), {
    pricing_draft: expect.objectContaining({
      zones: allCodes.map((code) => ({
        zone_id: code,
        tier_name:
          code === disabledCode ? null : code.includes('-T5-') ? 'NORMAL' : /^[AB]/.test(code) ? 'VIP 1' : 'VIP 2',
      })),
    }),
  })
})

it('gán mọi khu bật bán khi chỉ có một hạng vé', async () => {
  const user = userEvent.setup()
  const block = pricing('DRAFT')
  const payload = block.payload as { tiers: unknown[] }
  payload.tiers = payload.tiers.slice(0, 1)
  render(<BlockView block={block} onEventDraft={vi.fn()} />)
  await user.click(screen.getByRole('button', { name: 'Tự gán' }))
  expect(screen.getByRole('status')).toHaveTextContent('VIP: 2 khu')
  expect(screen.getByRole('button', { name: 'Xem lại & lưu' })).toBeEnabled()
})

it('cho lưu khi chỉ đổi màu và chặn màu trùng với hạng khác', async () => {
  const user = userEvent.setup()
  const submit = vi.fn()
  const block = pricing('DRAFT', 'Phổ thông')
  const payload = block.payload as { tiers: { suggested: boolean }[] }
  payload.tiers[0].suggested = false
  render(<BlockView block={block} onEventDraft={submit} />)

  const review = screen.getByRole('button', { name: 'Xem lại & lưu' })
  expect(review).toBeDisabled()
  await user.click(screen.getByRole('button', { name: 'Chọn màu hạng 1' }))
  expect(screen.getByRole('button', { name: '#F2B134' })).toBeDisabled()
  fireEvent.change(screen.getByLabelText('Màu tuỳ chỉnh'), { target: { value: '#f2b134' } })
  expect(review).toBeDisabled()
  await user.click(screen.getByRole('button', { name: '#4EA8DE' }))
  expect(screen.getByRole('button', { name: '#4EA8DE' })).toHaveAttribute('aria-pressed', 'true')
  await user.keyboard('{Escape}')
  await user.click(review)
  expect(submit).toHaveBeenCalledWith(expect.any(String), {
    pricing_draft: expect.objectContaining({
      tiers: [
        { price_tier_id: 'vip-1', name: 'VIP', price: 800000, color: '#4EA8DE' },
        { price_tier_id: 'general-1', name: 'Phổ thông', price: 450000, color: '#F2B134' },
      ],
    }),
  })
})

it('khóa xem lại khi chưa sửa hoặc khi trả giá về giá ban đầu', () => {
  const block = pricing('DRAFT', 'Phổ thông')
  const payload = block.payload as { tiers: { suggested: boolean }[] }
  payload.tiers[0].suggested = false
  render(<BlockView block={block} onEventDraft={vi.fn()} />)
  const review = screen.getByRole('button', { name: 'Xem lại & lưu' })
  const price = screen.getByRole('textbox', { name: 'Giá hạng 1' })
  expect(review).toBeDisabled()
  expect(review).toHaveAccessibleDescription('Chưa có thay đổi để lưu.')
  fireEvent.change(price, { target: { value: '810000' } })
  expect(review).toBeEnabled()
  fireEvent.change(price, { target: { value: '800000' } })
  expect(review).toBeDisabled()
})

it('không hiện thao tác tắt bán trên sự kiện đã công bố', async () => {
  render(<BlockView block={pricing('PUBLISHED', 'Phổ thông')} onEventDraft={vi.fn()} />)
  await userEvent.click(screen.getAllByText('Xem khu', { selector: 'summary' })[0])
  await userEvent.click(screen.getByRole('button', { name: 'Chọn khu A' }))
  expect(screen.getByRole('combobox', { name: 'Hạng vé khu A' })).toBeEnabled()
  expect(screen.queryByText('Không bán')).not.toBeInTheDocument()
})

const pass = { key: 'SHOWTIMES', state: 'PASS', label: 'Suất diễn', detail: 'Có một suất còn hạn bán' }
const warn = { key: 'POSTER', state: 'WARN', label: 'Poster', detail: 'Thiếu poster desktop' }

it('gửi câu làm tiếp tương ứng với từng điều kiện công bố bị thiếu', async () => {
  const reply = vi.fn()
  render(
    <BlockView
      block={{
        type: 'PublishCheck',
        payload: {
          event_id: 'event-1',
          title: 'Derby',
          checks: [
            { ...pass, state: 'FAIL', detail: 'Chưa có suất' },
            { key: 'PRICES', state: 'FAIL', label: 'Giá', detail: 'Khu B thiếu giá' },
            warn,
          ],
        },
      }}
      onQuickReply={reply}
    />,
  )
  expect(screen.getByText('2 VIỆC CÒN THIẾU')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Thêm suất cho sự kiện này' }))
  await userEvent.click(screen.getByRole('button', { name: 'Cấu hình hạng vé và giá cho sự kiện này' }))
  expect(reply.mock.calls).toEqual([['Thêm suất cho sự kiện này'], ['Cấu hình hạng vé và giá cho sự kiện này']])
})

it('hiện PASS, WARN và ghi chú trong xác nhận công bố', () => {
  render(
    <BlockView
      block={{
        type: 'ConfirmAction',
        payload: {
          operation: 'PUBLISH_EVENT',
          action_id: 'publish',
          display: {
            checks: [pass, warn],
            note: 'Sau khi công bố, người mua thấy sự kiện ngay.',
          },
        },
      }}
    />,
  )
  expect(screen.getByLabelText('PASS')).toBeInTheDocument()
  expect(screen.getByLabelText('WARN')).toBeInTheDocument()
  expect(screen.getByText(warn.detail)).toBeInTheDocument()
  expect(screen.getByText('Sau khi công bố, người mua thấy sự kiện ngay.')).toBeInTheDocument()
})

it('thu gọn bảng trước/sau của đề xuất giá cũ', async () => {
  render(
    <BlockView
      block={{
        type: 'ConfirmAction',
        payload: {
          operation: 'UPDATE_EVENT_PRICING',
          display: { title: 'Derby', steps: ['PRICE_TIERS', 'ZONE_PRICES'] },
          rows: [{ label: 'Hạng VIP', value: '450.000 đ → 800.000 đ' }],
        },
      }}
    />,
  )
  expect(screen.getByRole('heading', { name: 'Lưu hạng vé & giá' })).toBeInTheDocument()
  const details = screen.getByText('Xem chi tiết khu')
  expect(details.closest('details')).not.toHaveAttribute('open')
  await userEvent.click(details)
  expect(screen.getByRole('list', { name: 'Các bước sẽ chạy' })).toHaveTextContent('Gán giá theo khu')
  const table = within(screen.getByRole('table'))
  expect(table.getByRole('cell', { name: '450.000 đ' })).toBeInTheDocument()
  expect(table.getByRole('cell', { name: '800.000 đ' })).toBeInTheDocument()
})

it('liên kết đến trang người mua và quản trị khi công bố thành công', () => {
  render(
    <MemoryRouter>
      <BlockView
        block={{
          type: 'ActionResult',
          payload: {
            operation: 'PUBLISH_EVENT',
            status: 'SUCCEEDED',
            result: { event_id: 'event-1' },
          },
        }}
      />
    </MemoryRouter>,
  )
  expect(screen.getByRole('link', { name: 'Mở trang sự kiện' })).toHaveAttribute('href', '/events/event-1')
  expect(screen.getByRole('link', { name: 'Mở trong Quản trị' })).toHaveAttribute('href', '/admin/events/event-1')
})

it('lấy khán đài và tầng từ mã khu khi sơ đồ không trả các trường này', async () => {
  const { zoneLevel, zoneStand } = await import('@/blocks/zoneTraits')
  expect(zoneStand('A-T2-Z05-VIP')).toBe('A')
  expect(zoneLevel('A-T2-Z05-VIP')).toBe(2)
  expect(zoneLevel('B-T5-Z09')).toBe(5)
  expect(zoneLevel('GA')).toBeUndefined()
})

it('hiển thị tóm tắt dạng mảng khi đề xuất thiếu sơ đồ và số ghế', () => {
  render(
    <BlockView
      block={{
        type: 'ConfirmAction',
        payload: {
          operation: 'UPDATE_EVENT_PRICING',
          display: { summary: [{ name: 'VIP', price: 800000, zone_count: 2 }] },
        },
      }}
    />,
  )
  const summary = screen.getByRole('list', { name: 'Tóm tắt hạng vé' })
  expect(summary).toHaveTextContent('VIP')
  expect(summary).toHaveTextContent('2 khu · — ghế')
})
