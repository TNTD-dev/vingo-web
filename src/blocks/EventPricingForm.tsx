import { useCallback, useMemo, useState } from 'react'
import { Button } from '@/design/ui/button'
import {
  eventInputClass,
  EventField,
  EventSelect,
  EventFormHeading,
  eventCardClass,
  eventPrimaryClass,
  eventLabelClass,
  eventVnd,
  useEventPreview,
  OpenEventPanel,
} from '@/blocks/eventFormUi'
import { readPricingForm, tierColors } from '@/blocks/eventPayloads'
import type { Pricing } from '@/blocks/eventPanelState'
import type { BlockProps } from '@/blocks/types'
import { useEventMap } from '@/features/copilot/eventMap'

export function EventPricingForm(props: BlockProps) {
  const pricing = useMemo(() => readPricingForm(props.block), [props.block])
  return pricing ? <PricingFields {...props} initial={pricing} /> : <p>Thông tin giá theo khu không hợp lệ.</p>
}

export function zoneCapacity(zone: Pricing['zones'][number], seatCounts?: Record<string, number>) {
  return zone.kind === 'SEATED' ? (seatCounts?.[zone.code] ?? zone.capacity ?? 0) : (zone.capacity ?? 0)
}

type Tier = Pricing['tiers'][number]

export function ZoneAssignment({
  zone,
  pricing,
  assign,
}: {
  zone: Pricing['zones'][number]
  pricing: Pricing
  assign: (code: string, tierIndex: number | null) => void
}) {
  const current = pricing.tiers.findIndex((tier) => tier.name === zone.tierName)
  return (
    <EventField label={`Hạng vé khu ${zone.code}`}>
      <EventSelect
        value={zone.enabled ? current : 'off'}
        onChange={(e) => {
          assign(zone.code, e.target.value === 'off' ? null : Number(e.target.value))
        }}
      >
        {zone.enabled && current < 0 && (
          <option value={-1} disabled>
            Chọn hạng vé
          </option>
        )}
        {pricing.tiers.map((tier, i) => (
          <option key={i} value={i}>
            {tier.name || 'Hạng chưa đặt tên'}
          </option>
        ))}
        {pricing.eventStatus === 'DRAFT' && <option value="off">Không bán</option>}
      </EventSelect>
    </EventField>
  )
}

function PricingFields({ initial, block, onEventDraft, awaiting, readOnly }: BlockProps & { initial: Pricing }) {
  const [tiers, setTiers] = useState<Tier[]>(initial.tiers)
  const [assignments, setAssignments] = useState(() =>
    initial.zones.map((zone) => (zone.enabled ? initial.tiers.findIndex((tier) => tier.name === zone.tierName) : null)),
  )
  const [selectedZone, selectZone] = useState<string>()
  const [sent, setSent] = useState(false)
  const [editingPrice, setEditingPrice] = useState<number>()
  const locked = !!readOnly || sent || initial.eventStatus === 'CANCELLED'
  const assign = useCallback(
    (code: string, tierIndex: number | null) => {
      if (locked || awaiting || (initial.eventStatus !== 'DRAFT' && tierIndex === null)) return
      setAssignments((previous) =>
        previous.map((entry, i) =>
          initial.zones[i].code === code && (entry !== null || initial.eventStatus === 'DRAFT') ? tierIndex : entry,
        ),
      )
    },
    [initial, locked, awaiting],
  )
  const pricing = useMemo(
    () => ({
      ...initial,
      tiers,
      zones: initial.zones.map((zone, i) => ({
        ...zone,
        enabled: assignments[i] !== null,
        tierName: tiers[assignments[i] ?? -1]?.name,
      })),
    }),
    [initial, tiers, assignments],
  )
  const preview = useMemo(
    () => ({ step: 3 as const, pricing, selectedZone, selectZone, assign, locked: locked || !!awaiting }),
    [pricing, selectedZone, assign, locked, awaiting],
  )
  useEventPreview(block.id, preview)
  const { data: map } = useEventMap(initial.layout.id)
  const counts = map?.seatCounts
  const selected = pricing.zones.find((zone) => zone.code === selectedZone)
  const enabled = pricing.zones.filter((zone) => zone.enabled)
  const missing = enabled.some((zone) => !zone.tierName?.trim())
  const names = tiers.map((tier) => tier.name.trim().toLocaleLowerCase('vi'))
  const invalidTiers =
    names.some((name) => !name || name.length > 200) ||
    new Set(names).size !== names.length ||
    tiers.some((tier) => !Number.isSafeInteger(tier.price) || tier.price <= 0 || tier.price > 4_611_686_018_427_387)
  const changedTiers = tiers.filter((tier, i) => tier.suggested || tier !== initial.tiers[i]).length
  const changedZones = pricing.zones.filter((zone, i) => {
    const previous = initial.zones[i]
    return zone.suggested || zone.enabled !== previous.enabled || (zone.enabled && zone.tierName !== previous.tierName)
  }).length
  const capacity = (zone: Pricing['zones'][number]) => zoneCapacity(zone, counts)
  const total = enabled.reduce((sum, zone) => sum + capacity(zone), 0)
  const revenue = pricing.zones.reduce(
    (sum, zone, i) => sum + capacity(zone) * (tiers[assignments[i] ?? -1]?.price || 0),
    0,
  )
  const unknownCount = !counts && enabled.some((zone) => zone.kind === 'SEATED' && zone.capacity === undefined)
  const updateTier = (index: number, patch: Partial<Tier>) =>
    setTiers((previous) => previous.map((tier, i) => (i === index ? { ...tier, ...patch } : tier)))
  const chips = (indices: number[]) => (
    <div className="flex flex-wrap gap-1">
      {indices.map((i) => (
        <Button
          type="button"
          variant="outline"
          size="sm"
          key={pricing.zones[i].id}
          aria-label={`Chọn khu ${pricing.zones[i].code}`}
          aria-pressed={selectedZone === pricing.zones[i].code}
          className={pricing.zones[i].suggested ? 'border-[1.5px] border-agent' : undefined}
          onClick={() => selectZone(pricing.zones[i].code)}
        >
          {pricing.zones[i].code}
        </Button>
      ))}
    </div>
  )
  const indicesFor = (assignment: number | null) => assignments.flatMap((value, i) => (value === assignment ? [i] : []))
  return (
    <form
      aria-label="Hạng vé và giá theo khu"
      className={eventCardClass}
      onSubmit={(e) => {
        e.preventDefault()
        if (locked || awaiting || missing || invalidTiers) return
        if (
          onEventDraft?.('Cấu hình hạng vé và giá cho sự kiện này', {
            pricing_draft: {
              event_id: initial.eventId,
              tiers: tiers.map(({ id, name, price, color }) => ({
                ...(id ? { price_tier_id: id } : {}),
                name: name.trim(),
                price,
                color,
              })),
              zones: pricing.zones.map((zone) => ({
                zone_id: zone.id,
                tier_name: zone.enabled ? zone.tierName!.trim() : null,
              })),
            },
          })
        )
          setSent(true)
      }}
    >
      <EventFormHeading title="Hạng vé &amp; giá theo khu" step={3} />
      <OpenEventPanel block={block} />
      <fieldset disabled={locked} className="min-w-0 space-y-3">
        <div className="overflow-x-auto">
          <table className="w-full text-left type-caption">
            <thead>
              <tr>
                <th>
                  <span className={eventLabelClass}>Hạng</span>
                </th>
                <th>
                  <span className={eventLabelClass}>Giá/vé</span>
                </th>
                <th>
                  <span className={eventLabelClass}>Khu</span>
                </th>
                <th>
                  <span className={eventLabelClass}>Ghế</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {tiers.map((tier, i) => {
                const indices = indicesFor(i)
                const suggested = tier.suggested && tier === initial.tiers[i]
                return (
                  <tr key={i} className="border-t border-line">
                    <td className="p-1 align-top">
                      <EventField label={`Tên hạng ${i + 1}`} suggested={suggested}>
                        <input
                          className={`${eventInputClass} min-w-20`}
                          aria-label={`Tên hạng ${i + 1}`}
                          maxLength={200}
                          value={tier.name}
                          onChange={(e) => updateTier(i, { name: e.target.value })}
                        />
                      </EventField>
                    </td>
                    <td className="p-1 align-top">
                      <EventField label={`Giá hạng ${i + 1}`} suggested={suggested}>
                        <input
                          aria-label={`Giá hạng ${i + 1}`}
                          inputMode="numeric"
                          className={`${eventInputClass} min-w-24`}
                          value={tier.price ? (editingPrice === i ? String(tier.price) : eventVnd(tier.price)) : ''}
                          onFocus={() => setEditingPrice(i)}
                          onBlur={() => setEditingPrice(undefined)}
                          onChange={(e) => {
                            const raw = e.target.value.replace(/[. đ\s]/g, '')
                            if (/^\d*$/.test(raw) && Number.isSafeInteger(Number(raw)))
                              updateTier(i, { price: Number(raw) })
                          }}
                        />
                      </EventField>
                    </td>
                    <td className="p-1">{chips(indices)}</td>
                    <td className="p-1">
                      {indices.some(
                        (index) =>
                          !counts &&
                          pricing.zones[index].kind === 'SEATED' &&
                          pricing.zones[index].capacity === undefined,
                      )
                        ? '—'
                        : indices
                            .reduce((sum, index) => sum + capacity(pricing.zones[index]), 0)
                            .toLocaleString('vi-VN')}
                    </td>
                  </tr>
                )
              })}
              {indicesFor(-1).length > 0 && (
                <tr>
                  <th colSpan={2}>Chưa có hạng</th>
                  <td colSpan={2}>{chips(indicesFor(-1))}</td>
                </tr>
              )}
              {initial.eventStatus === 'DRAFT' && (
                <tr>
                  <th colSpan={2}>Không bán</th>
                  <td colSpan={2}>{chips(indicesFor(null))}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {!locked && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setTiers([
                ...tiers,
                {
                  id: undefined,
                  name: '',
                  price: 0,
                  color: tierColors[tiers.length % tierColors.length],
                  suggested: false,
                },
              ])
            }
          >
            + Thêm hạng vé
          </Button>
        )}
        {selected && !locked && <ZoneAssignment zone={selected} pricing={pricing} assign={assign} />}
      </fieldset>
      <p className="rounded-md bg-surface p-2 type-caption">
        {enabled.length}/{pricing.zones.length} khu bật bán · {unknownCount ? '—' : total.toLocaleString('vi-VN')} ghế
        mở bán · Doanh thu tối đa {unknownCount ? '—' : eventVnd(revenue)}
      </p>
      <p className="type-mono-small">
        SẼ GỬI: {tiers.length} hạng vé · {pricing.zones.length} khu
      </p>
      {missing && (
        <p role="alert" className="type-caption text-danger">
          Mỗi khu bật bán cần được gán hạng vé.
        </p>
      )}
      {invalidTiers && (
        <p role="alert" className="type-caption text-danger">
          Tên hạng vé phải khác nhau, tối đa 200 ký tự. Giá phải là số nguyên dương hợp lệ.
        </p>
      )}
      {!locked && (
        <Button className={eventPrimaryClass} disabled={missing || invalidTiers || awaiting || !onEventDraft}>
          Xem lại {changedTiers + changedZones} thay đổi
        </Button>
      )}
      {sent && <output className="block type-caption text-ink-secondary">Đã gửi để xem lại.</output>}
    </form>
  )
}
