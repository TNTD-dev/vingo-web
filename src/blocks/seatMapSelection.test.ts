import { describe, expect, it } from 'vitest'

import {
  indexSeatPicks,
  pickedSeatLabel,
  seatMapCardLabel,
  seatMapTotal,
  suggestedPicks,
} from '@/blocks/seatMapSelection'

describe('Lựa chọn sơ đồ ghế trong chat', () => {
  it('khớp ghế gợi ý với id SVG theo UUID và chỉ chọn ghế API còn trống', () => {
    const picks = indexSeatPicks(
      'A1-T1',
      { zone_id: 'zone', kind: 'SEATED', tier: { name: 'Hạng 1', price: 1200000 } },
      [
        { seat_id: 'available', row: 'F', number: 5, status: 'AVAILABLE' },
        { seat_id: 'held', row: 'F', number: 6, status: 'HELD' },
      ],
    )
    const matches = suggestedPicks(['held', 'available', 'missing', 'available'], picks)
    expect(matches).toMatchObject([{ seatId: 'available', svgId: 'SEAT__A1-T1__F__05', zoneId: 'zone' }])
    expect(pickedSeatLabel(matches[0])).toBe('F-5')
  })

  it('chặn gợi ý vượt quá sáu vé và cộng đúng giá API', () => {
    const picks = indexSeatPicks(
      'A1-T1',
      { zone_id: 'zone', kind: 'SEATED', tier: { name: 'Hạng 1', price: 1200000 } },
      Array.from({ length: 7 }, (_, i) => ({ seat_id: `seat-${i}`, row: 'F', number: i + 1, status: 'AVAILABLE' })),
    )
    const matches = suggestedPicks([...picks.keys()], picks)
    expect(matches).toHaveLength(6)
    expect(seatMapTotal(matches)).toBe(7200000)
  })

  it('hiện nhãn có ghế và tạm tính khi có giá', () => {
    expect(seatMapCardLabel([])).toBe('Chưa chọn ghế')
    expect(seatMapCardLabel(['F05'])).toBe('Đã chọn F05')
    expect(seatMapCardLabel(['F05', 'F06'], 2400000)).toMatch(/^Đã chọn F05, F06 · 2\.400\.000\s₫$/)
  })
})
