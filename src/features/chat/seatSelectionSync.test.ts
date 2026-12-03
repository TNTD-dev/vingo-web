import { describe, expect, it } from 'vitest'

import {
  sameSeatChoice,
  seatSelectionReducer as reduce,
  selectionFromBlock,
  type ChatSeatSelection,
} from '@/features/chat/seatSelectionSync'

const agent: ChatSeatSelection = {
  showtimeId: 'show',
  lines: [{ zoneId: 'vip', zoneName: 'VIP-L', kind: 'STANDING', seatIds: [], quantity: 1 }],
  source: 'agent',
}
const proposal: ChatSeatSelection = {
  ...agent,
  source: 'proposal',
  lines: [{ ...agent.lines[0], quantity: 3 }],
  actionId: 'hold',
  total: 13500000,
}
const user: ChatSeatSelection = { ...agent, source: 'user', lines: [{ ...agent.lines[0], quantity: 4 }] }
const accept = { type: 'result', actionId: 'hold', status: 'confirmed', expiresAt: '2099-01-01T01:00:00Z' } as const
const pending = () => reduce(reduce({}, { type: 'choose', value: agent }), { type: 'choose', value: proposal })

describe('lựa chọn ghế dùng chung', () => {
  it('áp dụng agent, đề xuất và người dùng theo thứ tự cập nhật', () => {
    const state = reduce(pending(), { type: 'choose', value: user })
    expect(state).toEqual({ current: user, proposal, previous: agent })
    expect(reduce(state, { type: 'choose', value: agent })).toEqual({ current: agent })
  })

  it('khôi phục lựa chọn trước đề xuất khi từ chối và giữ bản sửa khi hết hạn', () => {
    expect(reduce(pending(), { type: 'result', actionId: 'hold', status: 'rejected' })).toEqual({ current: agent })
    const edited = reduce(pending(), { type: 'choose', value: user })
    expect(reduce(edited, { type: 'result', actionId: 'hold', status: 'expired' })).toEqual({ current: user })
  })

  it('chỉ giữ theo đúng action, cập nhật hạn giữ và khóa chỉnh sửa sau khi giữ', () => {
    const state = pending()
    expect(reduce(state, { ...accept, actionId: 'old' })).toBe(state)
    const held = reduce(state, accept)
    expect(held.current).toEqual({ ...proposal, source: 'held', expiresAt: accept.expiresAt })
    expect(reduce(held, { type: 'choose', value: user })).toBe(held)
    expect(reduce(held, { type: 'reset' })).toEqual({})
  })

  it('coi cùng tập ghế là cùng lựa chọn và khôi phục đề xuất khi đổi về như cũ', () => {
    const a: ChatSeatSelection = {
      ...proposal,
      lines: [
        { ...agent.lines[0], zoneId: 'floor' },
        { ...agent.lines[0], kind: 'SEATED', seatIds: ['a', 'b'], quantity: 2 },
      ],
    }
    const b: ChatSeatSelection = {
      ...a,
      source: 'user',
      lines: [{ ...a.lines[1], seatIds: ['b', 'a'] }, a.lines[0]],
      total: 1,
    }
    expect(sameSeatChoice(a, b)).toBe(true)
    expect(reduce({ ...pending(), proposal: a }, { type: 'choose', value: b }).current).toBe(a)
  })

  it('đọc khu đứng, ghế đề xuất và bỏ qua đề xuất cũ thiếu id', () => {
    expect(
      selectionFromBlock({ type: 'SeatMap', payload: { showtime_id: 'show', zone_id: 'vip', quantity: 2 } }),
    ).toMatchObject({
      lines: [{ kind: 'STANDING', quantity: 2 }],
      source: 'agent',
    })
    const block = {
      type: 'ConfirmAction',
      payload: {
        operation: 'HOLD_SEATS',
        action_id: 'hold',
        display: { showtime_id: 'show', zone_id: 'a', seat_ids: ['a1', 'a1', 'a2'], quantity: 2, total: 10 },
      },
    } as const
    expect(selectionFromBlock(block)).toMatchObject({
      lines: [{ kind: 'SEATED', seatIds: ['a1', 'a2'], quantity: 2 }],
      total: 10,
    })
    expect(selectionFromBlock({ ...block, payload: { ...block.payload, display: { quantity: 2 } } })).toBeUndefined()
  })
})

it('giữ toàn bộ dòng của đề xuất nhiều khu', () => {
  const value = selectionFromBlock({
    type: 'ConfirmAction',
    payload: {
      action_id: 'hold',
      kind: 'HOLD_SEATS',
      display: {
        showtime_id: 'show',
        total: 200,
        lines: [
          { zone_id: 'vip', zone: 'VIP', seating: 'SEATED', seat_ids: ['s1'], seats: ['R1-1'], quantity: 1 },
          { zone_id: 'ga', zone: 'GA', seating: 'STANDING', quantity: 3 },
        ],
      },
    },
  })
  expect(value?.lines).toMatchObject([
    { kind: 'SEATED', seatIds: ['s1'] },
    { kind: 'STANDING', quantity: 3 },
  ])
  if (!value) throw new Error('Thiếu đề xuất')
  const held = reduce(reduce({}, { type: 'choose', value }), accept)
  expect(held.current).toEqual({ ...value, source: 'held', expiresAt: accept.expiresAt })
})
