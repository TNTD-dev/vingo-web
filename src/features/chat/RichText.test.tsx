import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { RichText } from './RichText'

describe('RichText', () => {
  it('đổi **đậm** thành thẻ strong và bỏ dấu sao', () => {
    const { container } = render(
      <p>
        <RichText text="Khu **VIP** còn **2 vé**, giá 500.000đ" />
      </p>,
    )
    expect([...container.querySelectorAll('strong')].map((n) => n.textContent)).toEqual(['VIP', '2 vé'])
    expect(container.textContent).toBe('Khu VIP còn 2 vé, giá 500.000đ')
  })

  it('giữ nguyên dấu sao lẻ và không render HTML', () => {
    const { container } = render(
      <p>
        <RichText text="a * b <b>x</b> **chưa đóng" />
      </p>,
    )
    expect(container.querySelector('strong')).toBeNull()
    expect(container.textContent).toBe('a * b <b>x</b> **chưa đóng')
  })
})
