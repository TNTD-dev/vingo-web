/**
 * Gợi ý bước tiếp theo cho Admin Copilot theo luồng vận hành từ đầu tới cuối:
 *   sân → sơ đồ ghế → sự kiện → suất diễn → hạng vé/giá → công bố → vận hành (đơn, vé, soát vé) → báo cáo.
 * Mỗi gợi ý là câu Admin sẽ gửi nguyên văn cho agent, nên viết như lời Admin nói.
 */

/** Sau một thao tác ghi thành công (theo `ActionResult.operation`). */
const AFTER_OPERATION: Record<string, string[]> = {
  CREATE_VENUE: ['Nhập sơ đồ ghế cho sân vừa tạo', 'Tạo sự kiện tại sân này', 'Xem danh sách sân'],
  UPDATE_VENUE: ['Xem lại thông tin sân vừa sửa', 'Xem sơ đồ ghế của sân'],
  SEAT_LAYOUT: ['Tạo sự kiện dùng sơ đồ ghế này', 'Xem các sơ đồ ghế của sân'],
  CREATE_EVENT: ['Thêm suất diễn cho sự kiện này', 'Cấu hình hạng vé và giá', 'Xem sự kiện vừa tạo'],
  UPDATE_EVENT: ['Kiểm tra sự kiện đã đủ điều kiện công bố chưa', 'Xem lại sự kiện vừa sửa'],
  CREATE_SHOWTIME: ['Cấu hình hạng vé và giá', 'Thêm suất diễn khác', 'Kiểm tra sự kiện đã đủ điều kiện công bố chưa'],
  UPDATE_SHOWTIME: ['Xem lại suất vừa sửa', 'Kiểm tra sự kiện đã đủ điều kiện công bố chưa'],
  UPDATE_PRICE_TIERS: ['Gán hạng vé cho từng khu', 'Xem lại bảng giá'],
  ADD_TIER_PRICE: ['Xem lại bảng giá', 'Gán hạng vé cho từng khu'],
  UPDATE_EVENT_PRICING: ['Kiểm tra sự kiện đã đủ điều kiện công bố chưa', 'Công bố sự kiện'],
  UPDATE_ZONE_PRICES: ['Kiểm tra sự kiện đã đủ điều kiện công bố chưa', 'Công bố sự kiện'],
  UPDATE_EVENT_VISIBILITY: ['Xem lại sự kiện vừa đổi', 'Xem sự kiện đang hiển thị'],
  PUBLISH_EVENT: ['Xem doanh thu của sự kiện', 'Xem các suất đang mở bán', 'Tạo sự kiện mới'],
  CANCEL_EVENT: ['Xem đơn bị ảnh hưởng', 'Xem danh sách sự kiện'],
  CANCEL_SHOWTIME: ['Xem đơn bị ảnh hưởng', 'Xem các suất còn lại của sự kiện'],
  BLOCK_SEATS: ['Xem tình trạng ghế của suất', 'Khoá thêm ghế khác'],
  UNBLOCK_SEATS: ['Xem tình trạng ghế của suất'],
  ADMIN_RESEND_TICKET: ['Xem lại vé của đơn này', 'Xem đơn cần duyệt'],
}

/** Sau khi agent trả bảng dữ liệu (`AdminTable.kind`). */
const AFTER_TABLE: Record<string, string[]> = {
  VENUES: ['Tạo sân mới', 'Xem sơ đồ ghế của các sân'],
  LAYOUTS: ['Tạo sự kiện dùng sơ đồ này', 'Nhập sơ đồ ghế mới'],
  EVENTS: ['Tạo sự kiện mới', 'Kiểm tra sự kiện nháp đã đủ điều kiện công bố chưa', 'Xem doanh thu theo sự kiện'],
  ORDERS: ['Xử lý các đơn NEEDS_REVIEW', 'Xem đơn thanh toán thất bại'],
  TICKETS: ['Gửi lại vé cho khách', 'Xem lượt soát vé của suất'],
  CHECKINS: ['Xem vé chưa được soát', 'Báo cáo lượng khách vào cổng'],
  AUDIT_LOGS: ['Xem thao tác hôm nay', 'Xem thao tác của một người cụ thể'],
}

/** Sau số liệu / báo cáo. */
const AFTER_STATS = ['Doanh thu theo khu', 'So với tuần trước', 'Xem đơn cần duyệt']

export type AdminTurnInfo = {
  /** `ActionResult` thành công trong lượt: thao tác vừa chạy xong. */
  successOperation?: string
  /** Block cuối cùng agent gửi trong lượt. */
  lastBlockType?: string
  /** `AdminTable.kind` của bảng cuối cùng, nếu có. */
  tableKind?: string
  /** Có thẻ ConfirmAction đang chờ Admin duyệt: không gợi ý để khỏi lấn nút Đồng ý. */
  confirming?: boolean
}

/** Form của bước kế tiếp đã mở sẵn trong lượt: gợi ý thêm chỉ làm rối đường đi tiếp. */
const NEXT_FORM_BLOCKS = new Set(['EventForm', 'ShowtimeDraftForm', 'EventPricingForm', 'PublishCheck'])

export function adminNextSteps(info: AdminTurnInfo): string[] {
  if (info.confirming || info.lastBlockType === 'ConfirmAction') return []
  if (info.lastBlockType && NEXT_FORM_BLOCKS.has(info.lastBlockType)) return []
  if (info.successOperation) return AFTER_OPERATION[info.successOperation] ?? []
  if (info.lastBlockType === 'AdminTable') return (info.tableKind && AFTER_TABLE[info.tableKind]) || []
  if (info.lastBlockType === 'StatCards') return AFTER_STATS
  return []
}
