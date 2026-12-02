import { eventOperation, readChecks, readPricingProposal, readPricingSummary } from '@/blocks/eventPayloads'
import { PublishChecks } from '@/blocks/PublishCheck'
import { isRecord, recList, root, str, strList } from '@/blocks/payloads'
import { eventVnd } from '@/blocks/eventFormUi'
import { useVenuePanel } from '@/blocks/venuePanelContext'
import { Button } from '@/design/ui/button'
import { targetForEvent } from '@/features/copilot/eventPanelTarget'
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
  const panel = useVenuePanel()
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
  const proposal = readPricingProposal(block)
  const summary = readPricingSummary(block, proposal)
  const disabledCount =
    proposal?.zones.filter((zone) => !zone.enabled).length ??
    recList(display.changes).find((change) => change.field === 'disabled_zone_ids')?.after
  const off = Array.isArray(disabledCount) ? disabledCount.length : disabledCount
  const target = targetForEvent(block, [])
  return (
    <div className="mt-4 space-y-3">
      {str(display.title) && <p className="type-body-m-strong">{str(display.title)}</p>}
      {summary.length > 0 && (
        <ul aria-label="Tóm tắt hạng vé" className="space-y-2">
          {summary.map(({ name, price, color, zoneCount, seatCount }, i) => (
            <li key={i} className="flex flex-wrap items-baseline gap-x-2 type-caption">
              <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: color }} />
              <span className="font-semibold">{name}</span>
              <span>{eventVnd(price)}</span>
              <span className="text-ink-secondary">
                {zoneCount ?? '—'} khu · {seatCount?.toLocaleString('vi-VN') ?? '—'} ghế
              </span>
            </li>
          ))}
        </ul>
      )}
      {typeof off === 'number' && off > 0 && <p className="type-caption">Không bán: {off} khu</p>}
      {panel && target && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() =>
            panel.open(panel.target?.mode === 'event' && panel.target.block === block ? panel.target : target)
          }
        >
          Xem trên sơ đồ
        </Button>
      )}
      {proposal?.zones.length || runs.length || rows.length ? (
        <details className="space-y-2">
          <summary className="w-fit cursor-pointer type-caption text-ink-secondary">Xem chi tiết khu</summary>
          {proposal?.zones.length ? (
            <ul className="divide-y divide-line type-caption">
              {proposal.zones.map((zone) => (
                <li key={zone.id} className="py-1">
                  {zone.code} · {zone.enabled ? (zone.tierName ?? 'Chưa có hạng') : 'Không bán'}
                </li>
              ))}
            </ul>
          ) : (
            <>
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
            </>
          )}
        </details>
      ) : null}
    </div>
  )
}
