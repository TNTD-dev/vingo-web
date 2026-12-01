import { describe, expect, it } from 'vitest'

import { formatCountdown, paymentTimePercent, remainingSeconds, secondsLeft } from '@/lib/countdown'

describe('remainingSeconds', () => {
  const end = '2026-11-21T10:10:00Z'
  const at = (iso: string) => new Date(iso).getTime()

  it('tính số giây còn lại, làm tròn lên', () => {
    expect(remainingSeconds(end, at('2026-11-21T10:00:00Z'))).toBe(600)
    expect(remainingSeconds(end, at('2026-11-21T10:09:59.400Z'))).toBe(1)
  })

  it('hết hạn hoặc giá trị sai thì bằng 0', () => {
    expect(remainingSeconds(end, at('2026-11-21T10:10:00Z'))).toBe(0)
    expect(remainingSeconds(end, at('2026-11-21T11:00:00Z'))).toBe(0)
    expect(remainingSeconds('khong-phai-ngay', 0)).toBe(0)
  })
})

describe('formatCountdown', () => {
  it('phút:giây hai chữ số', () => {
    expect(formatCountdown(552)).toBe('09:12')
    expect(formatCountdown(522)).toBe('08:42')
    expect(formatCountdown(59)).toBe('00:59')
    expect(formatCountdown(0)).toBe('00:00')
  })

  it('quá một giờ có thêm giờ, số âm coi như 0', () => {
    expect(formatCountdown(3725)).toBe('1:02:05')
    expect(formatCountdown(-5)).toBe('00:00')
  })
})

describe('secondsLeft', () => {
  it('không âm, không có hạn hoặc sai định dạng thì undefined', () => {
    const now = Date.parse('2026-11-13T10:00:00Z')
    expect(secondsLeft('2026-11-13T10:10:00Z', now)).toBe(600)
    expect(secondsLeft('2026-11-13T09:00:00Z', now)).toBe(0)
    expect(secondsLeft(undefined, now)).toBeUndefined()
    expect(secondsLeft('không phải ngày', now)).toBeUndefined()
  })
})

describe('paymentTimePercent', () => {
  it.each([
    [900, 100],
    [600, 100],
    [300, 50],
    [0, 0],
    [-1, 0],
  ])('%s giây còn lại tương ứng %s phần trăm thanh thanh toán', (seconds, percent) =>
    expect(paymentTimePercent(seconds)).toBe(percent),
  )
})
