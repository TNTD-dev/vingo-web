import { describe, expect, it } from 'vitest'

import { toE164Phone } from './phone'

describe('toE164Phone', () => {
  it.each([
    ['0901234567', '+84901234567'],
    ['0391 231 231', '+84391231231'],
    ['090.123.4567', '+84901234567'],
    ['84901234567', '+84901234567'],
    ['+84 901 234 567', '+84901234567'],
    ['+84901234567', '+84901234567'],
  ])('%s → %s', (input, expected) => {
    expect(toE164Phone(input)).toBe(expected)
  })

  it('kết quả khớp quy tắc của backend cho số hợp lệ', () => {
    expect(toE164Phone('0391231231')).toMatch(/^\+[1-9][0-9]{8,14}$/)
  })

  it('số không nhận ra thì chỉ bỏ ký tự phân cách, không bịa thêm mã nước', () => {
    expect(toE164Phone('12 34')).toBe('1234')
  })
})
