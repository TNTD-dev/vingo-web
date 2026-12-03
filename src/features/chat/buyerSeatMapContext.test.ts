import { expect, it } from 'vitest'
import { buyerSeatMapContext } from './buyerSeatMapContext'
import type { ChatBlock } from './chatApi'
import type { ChatItem } from './chatReducer'

const map: ChatBlock = { type: 'SeatMap', payload: { showtime_id: 'show-1' } }
const list = (items: object[]): ChatBlock => ({ type: 'EventList', payload: { items } })
const message = (blocks: ChatBlock[]): ChatItem => ({
  kind: 'assistant',
  id: crypto.randomUUID(),
  text: '',
  done: true,
  blocks,
})

it('bổ sung sự kiện từ thẻ chi tiết cùng lượt cho map thiếu event_id', () => {
  const current = message([map, list([{ event_id: 'event-1', title: 'Trận đấu' }])])
  expect(buyerSeatMapContext(map, current, [current]).payload).toMatchObject({
    event_id: 'event-1',
    showtime_id: 'show-1',
  })
  expect(map.payload).not.toHaveProperty('event_id')
})

it('chỉ dùng sự kiện ở lượt trước khi showtime_id khớp chính xác', () => {
  const previous = message([
    list([
      { event_id: 'wrong', showtime_id: 'other' },
      { event_id: 'right', showtime_id: 'show-1' },
    ]),
  ])
  const current = message([map])
  expect(buyerSeatMapContext(map, current, [previous, current]).payload).toMatchObject({ event_id: 'right' })
  const unrelated = message([list([{ event_id: 'wrong' }])])
  expect(buyerSeatMapContext(map, current, [unrelated, current])).toBe(map)
})

it('không đoán sự kiện từ danh sách nhiều kết quả hoặc suất khác', () => {
  const current = message([map, list([{ event_id: 'a' }, { event_id: 'b' }])])
  expect(buyerSeatMapContext(map, current, [current])).toBe(map)
  const different = message([map, list([{ event_id: 'a', showtime_id: 'other' }])])
  expect(buyerSeatMapContext(map, different, [different])).toBe(map)
})
