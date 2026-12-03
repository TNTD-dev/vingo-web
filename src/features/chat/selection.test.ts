import { expect, it } from 'vitest'

import { selectionFor } from '@/features/chat/selection'

const first = '3e90779d-a42c-4fc1-b3b2-9320e0d92cc2'
const second = 'c721824e-cb41-4665-9f80-e0284fe190e8'

it.each([
  ['eventlist.select', { event_id: first }, 'EVENT'],
  ['showtimelist.select', { showtime_id: first }, 'SHOWTIME'],
  ['zonelist.select', { zone_id: first }, 'ZONE'],
  ['seatmap.select', { zone_id: first, seats: [second] }, 'ZONE'],
  ['seatmap.select', { zone_id: first, seats: [second], agent_seats: false }, 'ZONE'],
] as const)('%s chuyển payload %j thành %s', (event, payload, type) => {
  expect(selectionFor(event, payload)).toEqual({ type, ids: [first] })
})

it('gửi ghế agent đã cung cấp, bỏ UUID trùng và giữ thứ tự', () => {
  expect(selectionFor('seatmap.select', { agent_seats: true, seats: [first, second, first.toUpperCase()] })).toEqual({
    type: 'SEATS',
    ids: [first, second],
  })
})

it.each([
  ['payment.cancel', { order_id: first }],
  ['eventlist.select', {}],
  ['eventlist.select', { event_id: 'e1' }],
  ['showtimelist.select', {}],
  ['showtimelist.select', { showtime_id: 5 }],
  ['zonelist.select', {}],
  ['zonelist.select', { zone_id: 'z1' }],
  ['seatmap.select', { seats: [first] }],
  ['seatmap.select', { agent_seats: true, seats: [] }],
  ['seatmap.select', { agent_seats: true, seats: first }],
  ['seatmap.select', { agent_seats: true, seats: [first, 'ghế-2'], zone_id: second }],
])('%s bỏ selection khi không hỗ trợ hoặc thiếu UUID hợp lệ', (event, payload) => {
  expect(selectionFor(event, payload)).toBeUndefined()
})

it.each([[undefined], [[]]])('gửi ZONE khi chọn số vé đứng mà không có ghế (%j)', (seats) => {
  expect(selectionFor('seatmap.select', { zone_id: first, quantity: 2, seats, agent_seats: true })).toEqual({
    type: 'ZONE',
    ids: [first],
  })
})

it('gửi dòng theo khu với đúng một loại vé', () => {
  const lines = [
    { zone_id: first, seat_ids: [second] },
    { zone_id: second, quantity: 20 },
  ]
  expect(selectionFor('seatmap.select', { lines })).toEqual({ selection_lines: lines })
})
it.each(
  [
    [],
    Array.from({ length: 11 }, (_, i) => ({ zone_id: first.slice(0, -2) + String(i).padStart(2, '0'), quantity: 1 })),
    [{ zone_id: 'bad', quantity: 1 }],
    [
      { zone_id: first, quantity: 1 },
      { zone_id: first.toUpperCase(), quantity: 2 },
    ],
    [{ zone_id: first }],
    [{ zone_id: first, seat_ids: [], quantity: 1 }],
    [{ zone_id: first, seat_ids: [] }],
    [{ zone_id: first, seat_ids: ['bad'] }],
    [{ zone_id: first, seat_ids: [second, second] }],
    ...[0, 1.1, 21].map((quantity) => [{ zone_id: first, quantity }]),
  ].map((lines) => ({ lines })),
)('từ chối các dòng sai $lines', ({ lines }) => {
  expect(selectionFor('seatmap.select', { zone_id: first, lines })).toBeUndefined()
})
