import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { SeatMap } from '@/blocks/SeatMap'
import type { ChatBlock } from '@/features/chat/chatApi'
import { initialChatState, type ChatItem } from '@/features/chat/chatReducer'
import { MessageList } from '@/features/chat/MessageList'
import { ChatSidePanelProvider } from '@/features/chat/sidePanel'
import { loadSeatLayoutSvg } from '@/seatmap/svgSource'

const seat = '3e90779d-a42c-4fc1-b3b2-9320e0d92cc2'
const standingZone = '01a23078-50be-7f20-859c-602e32fa9c1c'
const second = 'c721824e-cb41-4665-9f80-e0284fe190e8'

vi.mock('@/seatmap/svgSource', () => ({
  loadSeatLayoutSvg: vi
    .fn()
    .mockResolvedValue(
      '<svg xmlns="http://www.w3.org/2000/svg"><g id="ZONE__A-T2-Z06-VIP__SEATED"></g><g id="ZONE__B__SEATED"></g><path id="ZONE__VIP-L__STANDING__350"/><path id="ZONE__VIP-R__STANDING__350"/><path id="ZONE__FLOOR__STANDING__100"/></svg>',
    ),
}))
vi.mock('@/api/generated/endpoints/search/search', () => ({
  useGetEvent: (eventId: string) => ({
    data: eventId
      ? {
          title: 'Đêm nhạc',
          description: 'Đêm nhạc tại sân vận động.',
          venue: { name: 'Sân Hà Tĩnh' },
          max_tickets_per_order: 4,
          showtimes: [{ id: 'showtime', starts_at: '2027-03-01T12:00:00Z' }],
        }
      : undefined,
  }),
  useGetAvailability: () => ({
    data: {
      zones: [
        {
          zone_id: 'zone',
          code: 'A-T2-Z06-VIP',
          name: 'VIP Z06',
          seats_left: 2,
          tier: { name: 'Hạng 1', price: 1200000 },
        },
        { zone_id: 'zone-b', code: 'B', name: 'B', seats_left: 1, tier: { name: 'Hạng 2', price: 200000 } },
        { zone_id: standingZone, code: 'VIP-L', name: 'VIP-L', seats_left: 9, tier: { name: 'VIP', price: 4500000 } },
        { zone_id: 'right', code: 'VIP-R', name: 'VIP-R', seats_left: 2, tier: { name: 'VIP', price: 4500000 } },
        { zone_id: 'floor', code: 'FLOOR', name: 'Sàn', seats_left: 0, tier: { name: 'Sàn', price: 1000000 } },
      ],
    },
  }),
  useGetSeatmap: () => ({
    data: {
      zones: [
        { zone_id: 'zone-b', seats: [{ seat_id: 'seat-b', row: 'R02', number: 1, status: 'AVAILABLE' }] },
        {
          zone_id: 'zone',
          seats: [
            { seat_id: seat, row: 'R01', number: 1, status: 'AVAILABLE' },
            { seat_id: second, row: 'R01', number: 2, status: 'AVAILABLE' },
          ],
        },
      ],
    },
  }),
}))
vi.mock('@/seatmap/SeatMapView', () => ({
  SeatMapView: ({
    onZoneClick,
    onSeatClick,
    selected,
    focus,
  }: {
    onZoneClick: (code: string) => void
    onSeatClick: (id: string) => void
    selected: ReadonlySet<string>
    focus?: string
  }) =>
    focus === 'B' ? (
      <button onClick={() => onSeatClick('SEAT__B__R02__01')}>R02-1</button>
    ) : focus === 'A-T2-Z06-VIP' ? (
      <button
        type="button"
        onClick={() => onSeatClick('SEAT__A-T2-Z06-VIP__R01__02')}
        aria-pressed={selected.has('SEAT__A-T2-Z06-VIP__R01__02')}
      >
        R01-2
      </button>
    ) : (
      <>
        <p>Đang xem {focus ?? 'toàn cảnh'}</p>
        {['A-T2-Z06-VIP', 'B', 'VIP-L', 'VIP-R', 'FLOOR'].map((code) => (
          <button key={code} type="button" onClick={() => onZoneClick(code)}>
            Mở khu {code}
          </button>
        ))}
      </>
    ),
}))

const legacyBlock = { payload: { rows: [[{ id: 's1', label: 'F05' }]] } }

it('chỉ tự mở sơ đồ mới nhất và đóng được bằng Escape', async () => {
  const old: ChatBlock = { id: 'old', type: 'SeatMap', ...legacyBlock }
  const fresh: ChatBlock = { id: 'fresh', type: 'SeatMap', payload: { rows: [[{ id: 's2', label: 'F06' }]] } }
  render(
    <ChatSidePanelProvider>
      <MessageList
        state={{
          ...initialChatState,
          items: [
            { kind: 'assistant', id: 'history', text: '', done: true, blocks: [old] },
            { kind: 'assistant', id: 'latest', text: '', done: true, live: true, blocks: [fresh] },
          ],
        }}
        friendlySteps
        readOnly={false}
        onBlockEvent={vi.fn()}
        onDecide={vi.fn()}
        onQuickReply={vi.fn()}
      />
    </ChatSidePanelProvider>,
  )
  expect(screen.getByRole('complementary', { name: 'Panel sơ đồ ghế' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Ghế F06' })).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Ghế F05' })).not.toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: 'Mở sơ đồ' })).toHaveLength(1)
  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('complementary', { name: 'Panel sơ đồ ghế' })).not.toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: 'Mở sơ đồ' })).toHaveLength(2)
})

it('chế độ chỉ đọc mở thủ công và khóa thao tác chọn ghế', async () => {
  render(
    <ChatSidePanelProvider>
      <SeatMap block={legacyBlock} autoOpenSeatMap readOnly />
    </ChatSidePanelProvider>,
  )
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Mở sơ đồ' }))
  expect(screen.getByRole('button', { name: 'Ghế F05' })).toBeDisabled()
})

it('thiếu provider và showtime_id thì hiện lưới ngay trong chat', async () => {
  const send = vi.fn()
  render(<SeatMap block={legacyBlock} onBlockEvent={send} />)
  expect(screen.getByRole('region', { name: 'Lưới ghế' })).toBeVisible()
  expect(loadSeatLayoutSvg).not.toHaveBeenCalled()
  await userEvent.click(screen.getByRole('button', { name: 'Ghế F05' }))
  await userEvent.click(screen.getByRole('button', { name: 'Dùng ghế này' }))
  expect(send).toHaveBeenCalledWith('seatmap.select', { seats: ['s1'] }, 'Mình chọn F05')
})

it.each([true, false])('gửi và khóa thẻ khi agent_seats là %s', async (allFromAgent) => {
  const send = vi.fn()
  const block = {
    payload: {
      showtime_id: 'showtime',
      event_id: 'event',
      zone_id: 'zone',
      seats: [
        { seat_id: seat, row: 'R01', number: 1 },
        ...(allFromAgent ? [{ seat_id: second, row: 'R01', number: 2 }] : []),
      ],
      available_count: 3,
    },
  }
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <ChatSidePanelProvider>
        <SeatMap block={block} autoOpenSeatMap onBlockEvent={send} />
      </ChatSidePanelProvider>
    </QueryClientProvider>,
  )
  const panel = within(screen.getByRole('complementary'))
  expect(await panel.findByRole('heading', { name: 'Đêm nhạc' })).toBeVisible()
  const info = panel.getByRole('region', { name: 'Thông tin sự kiện' })
  expect(info).toHaveTextContent('Sân Hà Tĩnh')
  expect(info).toHaveTextContent('Đêm nhạc tại sân vận động.')
  expect(
    info.compareDocumentPosition(panel.getByRole('heading', { name: 'Chọn ghế' })) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Mở toàn màn hình' })).not.toBeInTheDocument()
  const chips = await panel.findByRole('list', { name: 'Ghế đã chọn' })
  if (!allFromAgent) await userEvent.click(panel.getByRole('button', { name: 'R01-2' }))
  expect(
    within(chips)
      .getAllByRole('listitem')
      .map((chip) => chip.textContent),
  ).toEqual(['R01-1', 'R01-2'])
  expect(panel.getAllByText('Khu VIP Z06')).toHaveLength(1)
  expect(panel.getByText('2 vé')).toBeInTheDocument()
  expect(panel.getByText(/Tạm tính/)).toHaveTextContent(/2\.400\.000/)
  await userEvent.click(panel.getByRole('button', { name: 'Toàn cảnh' }))
  expect(screen.getByRole('heading', { name: 'Sơ đồ ghế · VIP Z06' })).toBeVisible()
  await userEvent.click(panel.getByRole('button', { name: 'Dùng ghế này' }))
  expect(send).toHaveBeenCalledExactlyOnceWith(
    'seatmap.select',
    { seats: [seat, second], showtime_id: 'showtime', zone_id: 'zone', ...(allFromAgent && { agent_seats: true }) },
    'Mình chọn khu VIP Z06, ghế R01-1, R01-2',
  )
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  expect(screen.getByText('ĐÃ GỬI · R01-1, R01-2')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Mở sơ đồ' })).not.toBeInTheDocument()
})

function renderStandingPanel(eventId = 'event') {
  const send = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ChatSidePanelProvider>
        <SeatMap
          block={{ payload: { showtime_id: 'showtime', event_id: eventId } }}
          autoOpenSeatMap
          onBlockEvent={send}
        />
      </ChatSidePanelProvider>
    </QueryClientProvider>,
  )
  return { panel: within(screen.getByRole('complementary')), send }
}

it('mở khu đứng, giới hạn theo sự kiện, tính tiền và gửi số vé', async () => {
  const { panel, send } = renderStandingPanel()
  await userEvent.click(await panel.findByRole('button', { name: 'Mở khu VIP-L' }))
  expect(panel.getByText('Đang xem VIP-L')).toBeVisible()
  expect(panel.getByText('Khu VIP-L · khu đứng')).toBeVisible()
  const minus = panel.getByRole('button', { name: 'Giảm số vé đứng' })
  const plus = panel.getByRole('button', { name: 'Tăng số vé đứng' })
  expect(minus).toBeDisabled()
  for (let i = 0; i < 3; i++) await userEvent.click(plus)
  expect(plus).toBeDisabled()
  expect(panel.getByText(/Tạm tính/)).toHaveTextContent(/18\.000\.000/)
  await userEvent.click(minus)
  expect(panel.getAllByText('3 vé').length).toBeGreaterThan(0)
  await userEvent.click(panel.getByRole('button', { name: 'Dùng chỗ này' }))
  expect(send).toHaveBeenCalledExactlyOnceWith(
    'seatmap.select',
    { showtime_id: 'showtime', zone_id: standingZone, quantity: 3, seats: [] },
    'Mình chọn khu VIP-L, 3 vé đứng',
  )
  expect(screen.getByText(/Đã chọn 3 vé đứng · 13\.500\.000/)).toBeVisible()
})

it('giới hạn theo chỗ còn lại và giữ lựa chọn khi đổi loại vé', async () => {
  const { panel } = renderStandingPanel()
  await userEvent.click(await panel.findByRole('button', { name: 'Mở khu FLOOR' }))
  expect(panel.getByRole('button', { name: 'Dùng chỗ này' })).toBeDisabled()
  await userEvent.click(panel.getByRole('button', { name: 'Mở khu VIP-R' }))
  const plus = panel.getByRole('button', { name: 'Tăng số vé đứng' })
  await userEvent.click(plus)
  expect(plus).toBeDisabled()
  await userEvent.click(panel.getByRole('button', { name: 'Mở khu A-T2-Z06-VIP' }))
  await userEvent.click(panel.getByRole('button', { name: 'R01-2' }))
  expect(panel.getByText('3 vé')).toBeVisible()
  expect(panel.getByRole('list', { name: 'Ghế đã chọn' })).toHaveTextContent('R01-2')
  await userEvent.click(panel.getByRole('button', { name: 'Toàn cảnh' }))
  await userEvent.click(panel.getByRole('button', { name: 'Mở khu VIP-L' }))
  expect(panel.getByText('4 vé')).toBeVisible()
  expect(panel.getByRole('list', { name: 'Ghế đã chọn' })).toHaveTextContent('R01-2')
})

it('dùng giới hạn sáu vé khi thiếu giới hạn từ sự kiện', async () => {
  const { panel } = renderStandingPanel('')
  await userEvent.click(await panel.findByRole('button', { name: 'Mở khu VIP-L' }))
  const plus = panel.getByRole('button', { name: 'Tăng số vé đứng' })
  for (let i = 0; i < 5; i++) await userEvent.click(plus)
  expect(plus).toBeDisabled()
  expect(panel.getByText('6 vé')).toBeVisible()
})

const targetBlock = (zoneId: string, quantity?: number): ChatBlock => ({
  id: 'zone-target',
  type: 'SeatMap',
  payload: { showtime_id: 'showtime', event_id: 'event', zone_id: zoneId, quantity },
})

it.each([
  [standingZone, undefined, 'VIP-L', 1],
  [standingZone, 3, 'VIP-L', 3],
  [standingZone, 9, 'VIP-L', 4],
  ['right', 5, 'VIP-R', 2],
  ['floor', 5, 'FLOOR', 0],
] as const)('tự phóng vào khu %s và kẹp quantity %s', async (zoneId, requested, code, expected) => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ChatSidePanelProvider>
        <SeatMap block={targetBlock(zoneId, requested)} autoOpenSeatMap />
      </ChatSidePanelProvider>
    </QueryClientProvider>,
  )
  const panel = within(screen.getByRole('complementary'))
  expect(await panel.findByText(`Đang xem ${code}`)).toBeVisible()
  expect(panel.getByText(`${expected} vé`)).toBeVisible()
})

it('block mới thay panel đang mở và ghi tên khu dù chưa chọn ghế', async () => {
  const client = new QueryClient()
  const send = vi.fn()
  const old: ChatItem = {
    kind: 'assistant',
    id: 'first',
    text: '',
    done: true,
    live: true,
    blocks: [targetBlock(standingZone, 3)],
  }
  const next = { ...old, id: 'next', blocks: [targetBlock('zone')] }
  const chat = (items: ChatItem[]) => (
    <QueryClientProvider client={client}>
      <ChatSidePanelProvider>
        <MessageList
          state={{ ...initialChatState, items }}
          friendlySteps
          readOnly={false}
          onBlockEvent={send}
          onDecide={vi.fn()}
          onQuickReply={vi.fn()}
        />
      </ChatSidePanelProvider>
    </QueryClientProvider>
  )
  const { rerender } = render(chat([old]))
  let panel = within(screen.getByRole('complementary'))
  expect(await panel.findByText('Đang xem VIP-L')).toBeVisible()
  // Chip hạng giá dùng tên hạng từ availability, khớp trang chọn ghế, không đánh số "Hạng N".
  expect(panel.getByRole('button', { name: /^VIP · / })).toBeVisible()
  expect(panel.getByRole('button', { name: /^Sàn · / })).toBeVisible()
  expect(panel.queryByRole('button', { name: /^Hạng 3/ })).not.toBeInTheDocument()
  rerender(chat([old, next]))
  panel = within(screen.getByRole('complementary'))
  expect(await panel.findByRole('button', { name: 'R01-2' })).toBeVisible()
  expect(panel.queryByText('Đang xem VIP-L')).not.toBeInTheDocument()
  const card = within(screen.getAllByRole('region', { name: 'Sơ đồ ghế' })[1])
  expect(card.getByRole('heading', { name: 'Sơ đồ ghế · VIP Z06' })).toBeVisible()
  expect(card.getByText('Chưa chọn ghế')).toBeVisible()
  await userEvent.click(panel.getByRole('button', { name: 'Toàn cảnh' }))
  expect(card.getByRole('heading', { name: 'Sơ đồ ghế · VIP Z06' })).toBeVisible()

  rerender(chat([old, { ...next, blocks: [targetBlock('right', 8)] }]))
  panel = within(screen.getByRole('complementary'))
  expect(await panel.findByText('Đang xem VIP-R')).toBeVisible()
  expect(panel.getByText('2 vé')).toBeVisible()
})

it('block chỉ đọc hiện tên khu và chờ mở thủ công', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ChatSidePanelProvider>
        <SeatMap block={targetBlock('zone')} autoOpenSeatMap readOnly />
      </ChatSidePanelProvider>
    </QueryClientProvider>,
  )
  expect(screen.getByRole('heading', { name: 'Sơ đồ ghế · VIP Z06' })).toBeVisible()
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Mở sơ đồ' }))
  expect(await screen.findByRole('button', { name: 'R01-2' })).toBeVisible()
})

it('đồng bộ đề xuất từ chat với panel đang mở, cập nhật và khóa sau khi giữ', async () => {
  const client = new QueryClient()
  const send = vi.fn()
  const maps: ChatItem[] = [
    { kind: 'assistant', id: 'older', text: '', done: true, blocks: [targetBlock('right', 2)] },
    { kind: 'assistant', id: 'map', text: '', done: true, live: true, blocks: [targetBlock(standingZone, 1)] },
  ]
  const hold = (id: string, quantity: number, total: number): ChatItem => ({
    kind: 'assistant',
    id,
    text: '',
    done: true,
    live: true,
    blocks: [
      {
        id,
        type: 'ConfirmAction',
        payload: {
          action_id: id,
          operation: 'HOLD_SEATS',
          display: {
            showtime_id: 'showtime',
            zone_id: standingZone,
            zone: 'VIP-L',
            quantity,
            total,
          },
        },
      },
    ],
  })
  const old: ChatItem = {
    kind: 'assistant',
    id: 'legacy-hold',
    text: '',
    done: true,
    blocks: [
      { type: 'ConfirmAction', payload: { action_id: 'legacy-hold', kind: 'HOLD_SEATS', display: { quantity: 8 } } },
    ],
  }
  const chat = (items: ChatItem[], confirmed?: string) => (
    <QueryClientProvider client={client}>
      <ChatSidePanelProvider>
        <MessageList
          state={{
            ...initialChatState,
            items,
            ...(confirmed && {
              actions: { [confirmed]: 'confirmed' },
              actionHoldExpires: { [confirmed]: new Date(Date.now() + 5 * 60 * 1000).toISOString() },
            }),
          }}
          friendlySteps
          readOnly={false}
          onBlockEvent={send}
          onDecide={vi.fn()}
          onQuickReply={vi.fn()}
        />
      </ChatSidePanelProvider>
    </QueryClientProvider>
  )
  const { rerender } = render(chat(maps))
  const panel = within(screen.getByRole('complementary'))
  const stepper = await panel.findByRole('button', { name: 'Tăng số vé đứng' })
  expect(panel.getByText('1 vé')).toBeVisible()
  rerender(chat([...maps, old]))
  expect(panel.getByText('1 vé')).toBeVisible()

  const three = hold('hold-three', 3, 13200000)
  rerender(chat([...maps, old, three]))
  expect(panel.getByRole('button', { name: 'Tăng số vé đứng' })).toBe(stepper)
  expect(panel.getByText('3 vé')).toBeVisible()
  expect(panel.getByText(/Tạm tính/)).toHaveTextContent(/13\.200\.000/)
  expect(panel.getByText(/Đang chờ bạn xác nhận giữ 3 vé · VIP-L/)).toBeVisible()
  expect(screen.getAllByText(/Đề xuất giữ 3 vé đứng · 13\.200\.000/)).toHaveLength(2)
  expect(panel.getByRole('button', { name: 'Cập nhật đề xuất' })).toBeDisabled()

  await userEvent.click(stepper)
  expect(panel.getByText('4 vé')).toBeVisible()
  expect(screen.getAllByText(/Đã chọn 4 vé đứng · 18\.000\.000/)).toHaveLength(2)
  await userEvent.click(panel.getByRole('button', { name: 'Cập nhật đề xuất' }))
  expect(send).toHaveBeenCalledWith(
    'zone-target',
    'seatmap.select',
    { showtime_id: 'showtime', zone_id: standingZone, seats: [], quantity: 4 },
    'Mình chọn khu VIP-L, 4 vé đứng',
  )
  expect(panel.getByRole('button', { name: 'Cập nhật đề xuất' })).toBeDisabled()

  const four = hold('hold-four', 4, 18000000)
  rerender(chat([...maps, old, three, four], 'hold-four'))
  expect(panel.getByText(/Đã giữ 4 vé · VIP-L · còn 0[45]:/)).toBeVisible()
  expect(screen.getAllByText('Đã giữ 4 vé đứng')).toHaveLength(2)
  expect(panel.getByRole('button', { name: 'Tăng số vé đứng' })).toBeDisabled()
  expect(panel.getByRole('button', { name: 'Giảm số vé đứng' })).toBeDisabled()
  expect(panel.getByRole('button', { name: 'Dùng chỗ này' })).toBeDisabled()
})

it('gửi ghế hai khu và vé đứng một lần, áp giới hạn chung của sự kiện', async () => {
  const { panel, send } = renderStandingPanel()
  const click = async (name: string) => userEvent.click(await panel.findByRole('button', { name }))
  await click('Mở khu A-T2-Z06-VIP')
  await click('R01-2')
  await click('Toàn cảnh')
  await click('Mở khu B')
  await click('R02-1')
  await click('Toàn cảnh')
  await click('Mở khu VIP-L')
  await click('Tăng số vé đứng')
  expect(panel.getByText('4 vé')).toBeVisible()
  expect(panel.getByText(/Tạm tính/)).toHaveTextContent('10.400.000')
  await click('Mở khu VIP-R')
  expect(panel.getByRole('alert')).toHaveTextContent('Chọn tối đa 4 vé')
  await click('Dùng lựa chọn này')
  expect(send).toHaveBeenCalledExactlyOnceWith(
    'seatmap.select',
    {
      showtime_id: 'showtime',
      lines: [
        { zone_id: 'zone', seat_ids: [second] },
        { zone_id: 'zone-b', seat_ids: ['seat-b'] },
        { zone_id: standingZone, quantity: 2 },
      ],
    },
    'Mình chọn: VIP Z06 R01-2; B R02-1; VIP-L 2 vé đứng',
  )
  expect(screen.queryByRole('button', { name: 'Mở sơ đồ' })).not.toBeInTheDocument()
})
