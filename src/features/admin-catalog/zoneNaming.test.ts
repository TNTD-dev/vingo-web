import { describe, expect, it } from 'vitest'
import { formatZoneTitleWithCode, resolveZoneName } from './zoneNaming'

describe('zoneNaming', () => {
  it('ưu tiên display_name, sau đó dùng label gốc rồi đến mã khu', () => {
    expect(resolveZoneName({ code: 'A1-T1', label: 'Khán đài A1' }, 'Khu VIP Trung Tâm')).toBe('Khu VIP Trung Tâm')
    expect(resolveZoneName({ code: 'A1-T1', label: 'Khán đài A1' }, '   ')).toBe('Khán đài A1')
    expect(resolveZoneName({ code: 'A1-T1', label: '' }, undefined)).toBe('A1-T1')
  })

  it('luôn giữ tên đầy đủ và mã khu trong chuỗi tóm tắt', () => {
    expect(formatZoneTitleWithCode({ code: 'A1-T1', label: 'Khán đài A1' }, 'Khu VIP')).toBe('Khu VIP (A1-T1)')
    expect(formatZoneTitleWithCode({ code: 'A1-T1', label: 'A1-T1' }, undefined)).toBe('A1-T1 (Mã: A1-T1)')
  })
})
