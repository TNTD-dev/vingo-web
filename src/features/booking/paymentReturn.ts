/** Mô tả mã phản hồi VNPay (vnp_ResponseCode) bằng tiếng Việt cho trang trở về. */
const MESSAGES: Record<string, string> = {
  '07': 'Giao dịch bị nghi ngờ gian lận',
  '09': 'Thẻ/tài khoản chưa đăng ký dịch vụ',
  '10': 'Xác thực thẻ sai quá số lần',
  '11': 'Hết hạn chờ thanh toán',
  '12': 'Thẻ/tài khoản bị khoá',
  '13': 'Sai mật khẩu xác thực (OTP)',
  '24': 'Khách huỷ giao dịch',
  '51': 'Tài khoản không đủ số dư',
  '65': 'Vượt hạn mức giao dịch trong ngày',
  '75': 'Ngân hàng đang bảo trì',
  '79': 'Nhập sai mật khẩu thanh toán quá số lần',
  '99': 'Lỗi khác',
}

export function responseMessage(code: string | null | undefined): string {
  if (!code) return 'Chưa nhận được phản hồi'
  return MESSAGES[code] ?? 'Giao dịch không thành công'
}

export type ReturnKind = 'confirming' | 'failed'

/** Mã 00 = VNPay báo thành công (vẫn phải chờ IPN chốt đơn); mã khác = chưa thành công. */
export function returnKind(code: string | null | undefined): ReturnKind {
  return code === '00' ? 'confirming' : 'failed'
}

/**
 * Backend chỉ redirect về web kèm `?txn_ref=<mã đơn>-<lần thử>` (vd. VG123-1), không kèm order_id.
 * Mã đơn là phần trước hậu tố lần thử.
 */
export function orderCodeFromTxnRef(txnRef: string | null | undefined): string | undefined {
  if (!txnRef) return undefined
  const code = txnRef.replace(/-\d+$/, '')
  return code || undefined
}

const PAYING_KEY = 'vingo:paying-order'

/** Nhớ đơn đang sang VNPay để trang trả về tìm lại nhanh (không chứa token hay dữ liệu cá nhân). */
export function rememberPayingOrder(order: { id: string; code?: string }): void {
  try {
    sessionStorage.setItem(PAYING_KEY, JSON.stringify({ id: order.id, code: order.code }))
  } catch {
    /* trình duyệt chặn storage: trang trả về sẽ tìm đơn qua danh sách đơn */
  }
}

export function recallPayingOrder(code: string | undefined): string | undefined {
  try {
    const raw = sessionStorage.getItem(PAYING_KEY)
    if (!raw) return undefined
    const saved = JSON.parse(raw) as { id?: string; code?: string }
    return saved.id && saved.code && saved.code === code ? saved.id : undefined
  } catch {
    return undefined
  }
}

/** Kiểm tra `txn_ref` trên URL có lệch với lần thanh toán mới nhất mà API trả về hay không. */
export function isPaymentTxnRefMismatch(
  expectedTxnRef: string | null | undefined,
  payment: { txn_ref?: string } | undefined,
): boolean {
  if (!expectedTxnRef || !payment) return false
  return !payment.txn_ref || payment.txn_ref !== expectedTxnRef
}

export type ReturnView = 'confirming' | 'failed' | 'paid' | 'review' | 'superseded'

/**
 * Trang trả về chỉ hiển thị, quyết định theo trạng thái đơn và lần thanh toán đọc từ API.
 * - Nếu có `expectedTxnRef` trên URL: đợi đọc được `payment` để đối chiếu `payment.txn_ref`; lệch mã → `'superseded'`
 *   để không hiển thị nhầm kết quả của lần thanh toán khác khi khách mở lại link cũ.
 * - PAID → thành công; NEEDS_REVIEW → xem đơn; EXPIRED/CANCELLED/REJECTED hoặc lần thanh toán FAILED/EXPIRED → chưa thành công;
 * - còn lại (đơn PENDING, lần thanh toán OPEN/SUCCEEDED) → đang chờ IPN/đối soát chốt đơn.
 * `vnp_ResponseCode` (nếu có trên URL) chỉ dùng khi chưa đọc được gì từ API và không cần đối chiếu `txn_ref`.
 */
export function returnView(
  order: { status?: string } | undefined,
  payment: { status?: string; txn_ref?: string } | undefined,
  urlCode?: string | null,
  expectedTxnRef?: string | null,
): ReturnView {
  if (expectedTxnRef) {
    if (!payment) return 'confirming'
    if (isPaymentTxnRefMismatch(expectedTxnRef, payment)) return 'superseded'
  }
  if (order?.status === 'PAID') return 'paid'
  if (order?.status === 'NEEDS_REVIEW') return 'review'
  if (order?.status === 'EXPIRED' || order?.status === 'CANCELLED' || order?.status === 'REJECTED') return 'failed'
  if (payment?.status === 'FAILED' || payment?.status === 'EXPIRED') return 'failed'
  if (!order && !payment && urlCode) return returnKind(urlCode)
  return 'confirming'
}

/** Quá mốc này mà đơn vẫn chưa chốt thì báo "lâu hơn bình thường" (job đối soát chạy mỗi phút sẽ chốt sau). */
export const SLOW_CONFIRM_MS = 30_000

export function isConfirmSlow(startedAt: number, now: number): boolean {
  return now - startedAt >= SLOW_CONFIRM_MS
}
