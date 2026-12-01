/**
 * Đưa số điện thoại Việt Nam về dạng E.164 (+84...) mà API chat/thanh toán yêu cầu (`^\+[1-9][0-9]{8,14}$`).
 * "0901 234 567", "84901234567", "+84 901 234 567" đều thành "+84901234567". Số không nhận ra thì chỉ bỏ ký tự phân cách.
 */
export function toE164Phone(value: string): string {
  const digits = value.replace(/[\s.\-()]/g, '')
  if (digits.startsWith('+')) return digits
  if (/^0\d{9}$/.test(digits)) return `+84${digits.slice(1)}`
  if (/^84\d{9}$/.test(digits)) return `+${digits}`
  return digits
}
