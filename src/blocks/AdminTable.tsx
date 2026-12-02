import { StatusPill, type PillTone } from '@/design/StatusPill'
import { formatVnd } from '@/lib/money'
import { formatDateTime } from '@/lib/time'

import { parseAdminTable } from './listPayloads'
import { VenueCards } from '@/blocks/VenueCards'
import type { BlockProps } from './types'

/** Nhãn cột tiếng Việt cho các khóa API hay gặp; khóa lạ thì viết hoa nguyên khóa. */
const LABELS: Record<string, string> = {
  title: 'Tên',
  name: 'Tên',
  code: 'Mã',
  status: 'Trạng thái',
  event_title: 'Sự kiện',
  venue_name: 'Sân',
  city_name: 'Thành phố',
  starts_at: 'Bắt đầu',
  first_starts_at: 'Ngày',
  zone: 'Khu',
  row: 'Hàng',
  number: 'Ghế',
  hall_count: 'Số hội trường',
  capacity: 'Sức chứa',
  price: 'Giá',
  total_amount: 'Tổng tiền',
  city: 'Thành phố',
  layout_type: 'Loại sơ đồ',
  version: 'Phiên bản',
  overview_name: 'Sơ đồ tổng quan',
  // Đơn (ORDERS): đơn NEEDS_REVIEW chỉ có `message` hướng dẫn dùng Admin Portal.
  created_at: 'Đặt lúc',
  message: 'Ghi chú',
  // Quét vé (CHECKINS)
  ticket_code: 'Mã vé',
  result: 'Kết quả quét',
  at: 'Thời gian',
  // Nhật ký (AUDIT_LOGS)
  action: 'Hành động',
  entity: 'Đối tượng',
  actor_name: 'Người thực hiện',
  via_agent: 'Qua Vingo',
}

const label = (key: string) => LABELS[key] ?? key.replace(/_/g, ' ').toUpperCase()
const isIdColumn = (key: string) => key === 'id' || key.endsWith('_id')
const isIso = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)

// `OK` là kết quả quét vé hợp lệ; ALREADY_USED là cảnh báo, các mã còn lại là quét không được.
const SUCCESS = new Set(['ON_SALE', 'ISSUED', 'PAID', 'PUBLISHED', 'ACTIVE', 'OK'])
const DANGER = new Set(['CANCELLED', 'FAILED', 'REJECTED', 'EXPIRED', 'TICKET_VOID', 'WRONG_SHOWTIME', 'INVALID_QR'])
const WARNING = new Set(['PENDING', 'NEEDS_REVIEW', 'ALREADY_USED'])
const statusTone = (s: string): PillTone =>
  SUCCESS.has(s) ? 'success' : DANGER.has(s) ? 'danger' : WARNING.has(s) ? 'warning' : 'neutral'
const PILL_COLUMNS = new Set(['status', 'result'])

function Cell({ column, value }: { column: string; value: unknown }) {
  if (value === null || value === undefined || value === '') return <span className="text-ink-tertiary">—</span>
  if (PILL_COLUMNS.has(column) && typeof value === 'string')
    return <StatusPill label={value} tone={statusTone(value)} />
  if (isIso(value)) return <>{formatDateTime(value)}</>
  if (typeof value === 'number')
    return <>{/price|amount|revenue/.test(column) ? formatVnd(value) : value.toLocaleString('vi-VN')}</>
  if (typeof value === 'boolean') return <>{value ? 'Có' : 'Không'}</>
  if (typeof value === 'string') return <>{value}</>
  return <span className="text-ink-tertiary">—</span>
}

/** Block `AdminTable` (Figma Block/AdminTable): kết quả các tool liệt kê của Admin Copilot. Chỉ đọc. */
export function AdminTable({ block }: BlockProps) {
  const { kind, columns, rows } = parseAdminTable(block)
  if (kind === 'VENUES') return <VenueCards columns={columns} rows={rows} />
  const shown = columns.map((key, index) => ({ key, index })).filter((c) => !isIdColumn(c.key))
  if (shown.length === 0 || rows.length === 0) return null
  return (
    <div className="w-full max-w-[750px] rounded-lg bg-muted/60 p-1.5">
      <div className="overflow-x-auto rounded-md bg-surface px-4 py-1.5">
        <table className="w-full min-w-[480px] border-collapse text-left">
          <thead>
            <tr>
              {shown.map((c) => (
                <th key={c.key} scope="col" className="py-2.5 pr-3 type-mono-small font-normal text-ink-tertiary">
                  {label(c.key)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r} className="border-t border-line">
                {shown.map((c, i) => (
                  <td key={c.key} className={i === 0 ? 'py-3 pr-3 type-body-m-strong' : 'py-3 pr-3 type-body-m'}>
                    <Cell column={c.key} value={row[c.index]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="px-2.5 pt-2 pb-1 type-mono-small text-ink-tertiary">{rows.length} MỤC</p>
    </div>
  )
}
