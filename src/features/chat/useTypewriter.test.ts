import { describe, expect, it } from 'vitest'

import { nextReveal } from './useTypewriter'

describe('nextReveal', () => {
  it('chữ ít thì chạy với tốc độ tối thiểu', () => {
    expect(nextReveal(0, 40, 0.1)).toBeCloseTo(7, 5)
  })

  it('chữ dồn nhiều thì tăng tốc để đuổi kịp trong khoảng 1 giây', () => {
    let pos = 0
    for (let i = 0; i < 60; i++) pos = nextReveal(pos, 1000, 1 / 60)
    expect(pos).toBeGreaterThan(600)
  })

  it('không vượt quá tổng số ký tự và dừng khi đã hết', () => {
    expect(nextReveal(39.9, 40, 1)).toBe(40)
    expect(nextReveal(40, 40, 1)).toBe(40)
  })
})
