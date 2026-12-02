import { describe, expect, it } from 'vitest'

import { adminNextSteps } from './adminNextSteps'

describe('adminNextSteps', () => {
  it('sau khi tạo sân gợi ý nhập sơ đồ ghế rồi tạo sự kiện', () => {
    const steps = adminNextSteps({ successOperation: 'CREATE_VENUE', lastBlockType: 'ActionResult' })
    expect(steps[0]).toMatch(/sơ đồ ghế/)
    expect(steps.some((s) => /sự kiện/.test(s))).toBe(true)
  })

  it('đi hết luồng: sự kiện → suất → giá → công bố đều có bước kế tiếp', () => {
    for (const op of ['CREATE_EVENT', 'CREATE_SHOWTIME', 'UPDATE_PRICE_TIERS', 'UPDATE_ZONE_PRICES', 'PUBLISH_EVENT']) {
      expect(adminNextSteps({ successOperation: op }).length, op).toBeGreaterThan(0)
    }
  })

  it('bảng dữ liệu gợi ý theo loại bảng', () => {
    expect(adminNextSteps({ lastBlockType: 'AdminTable', tableKind: 'VENUES' })).toContain('Tạo sân mới')
    expect(adminNextSteps({ lastBlockType: 'AdminTable', tableKind: 'ORDERS' }).join(' ')).toMatch(/NEEDS_REVIEW/)
  })

  it('số liệu gợi ý xem tiếp báo cáo', () => {
    expect(adminNextSteps({ lastBlockType: 'StatCards' }).length).toBeGreaterThan(0)
  })

  it('đang chờ duyệt thì không gợi ý, thao tác lạ hoặc tin thường cũng không', () => {
    expect(adminNextSteps({ lastBlockType: 'ConfirmAction' })).toEqual([])
    expect(adminNextSteps({ successOperation: 'CREATE_VENUE', confirming: true })).toEqual([])
    expect(adminNextSteps({ successOperation: 'KHONG_CO' })).toEqual([])
    expect(adminNextSteps({})).toEqual([])
  })
  it('form bước kế tiếp đã tự mở thì không gợi ý thêm', () => {
    expect(adminNextSteps({ successOperation: 'CREATE_EVENT', lastBlockType: 'ShowtimeDraftForm' })).toEqual([])
    expect(adminNextSteps({ successOperation: 'CREATE_SHOWTIME', lastBlockType: 'EventPricingForm' })).toEqual([])
    expect(adminNextSteps({ successOperation: 'UPDATE_EVENT_PRICING', lastBlockType: 'PublishCheck' })).toEqual([])
  })
})
