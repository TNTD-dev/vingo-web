import { eventOperation, readChecks } from '@/blocks/eventPayloads'
import { PublishChecks } from '@/blocks/PublishCheck'
import { isRecord, recList, root, str, strList } from '@/blocks/payloads'
import type { ChatBlock } from '@/features/chat/chatApi'

const steps: Record<string, string> = {
  PRICE_TIERS: 'Lưu danh sách hạng vé',
  ZONE_PRICES: 'Gán giá theo khu',
  ZONE_SALES: 'Cập nhật bật/tắt bán theo khu',
}
const fieldLabels: Record<string, string> = {
  price_tiers: 'Hạng vé',
  zone_prices: 'Giá theo khu',
  disabled_zone_ids: 'Khu không bán',
}
function displayValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(displayValue).join(', ') || '—'
  if (isRecord(value)) {
    return (
      [
        str(value.display_name) ?? str(value.zone_code) ?? str(value.zone_id),
        str(value.name) ?? str(value.tier_name) ?? str(value.price_tier_id),
        typeof value.price === 'number' ? value.price.toLocaleString('vi-VN') + ' đ' : undefined,
        str(value.color),
      ]
        .filter(Boolean)
        .join(' · ') || '—'
    )
  }
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return str(value) ?? '—'
}

export function EventConfirmation({ block }: { block: ChatBlock }) {
  const { operation, display } = eventOperation(block)
  if (operation === 'PUBLISH_EVENT') {
    const checks = readChecks(display.checks)
    const note = str(display.note)
    return (
      <div className="mt-4 space-y-3">
        {checks.length > 0 && <PublishChecks checks={checks} />}
        {note && <p className="rounded-md bg-warning/15 p-3 type-caption">{note}</p>}
      </div>
    )
  }
  const runs = strList(display.steps).filter((step) => Object.hasOwn(steps, step))
  const projected = recList(root(block).rows).flatMap((row) => {
    const label = str(row.label),
      value = str(row.value)
    if (!label || !value?.includes(' → ')) return []
    const [before, after] = value.split(' → ', 2)
    return [{ label, before, after }]
  })
  const rows = projected.length
    ? projected
    : recList(display.changes).flatMap((change) => {
        const field = str(change.field)
        if (!field) return []
        return [
          {
            label: str(change.label) ?? (Object.hasOwn(fieldLabels, field) ? fieldLabels[field] : field),
            before: displayValue(change.before),
            after: displayValue(change.after),
          },
        ]
      })
  return (
    <div className="mt-4 space-y-3">
      {str(display.title) && <p className="type-body-m-strong">{str(display.title)}</p>}
      {runs.length > 0 && (
        <ol aria-label="Các bước sẽ chạy" className="list-decimal space-y-1 pl-5 type-body-m">
          {runs.map((step) => (
            <li key={step}>{steps[step]}</li>
          ))}
        </ol>
      )}
      {rows.length > 0 && (
        <table className="w-full table-fixed text-left type-caption">
          <thead>
            <tr>
              <th>Thay đổi</th>
              <th>Trước</th>
              <th>Sau</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ label, before, after }, index) => (
              <tr key={index} className="border-t border-line align-top wrap-anywhere">
                <th scope="row" className="py-2 pr-2">
                  {label}
                </th>
                <td className="py-2 pr-2">{before}</td>
                <td className="py-2">{after}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
