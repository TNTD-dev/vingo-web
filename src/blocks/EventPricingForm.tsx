import { Plus, Zap } from 'lucide-react'
import { zoneLevel, zoneStand } from '@/blocks/zoneTraits'
import { useCallback, useId, useMemo, useState } from 'react'
import type { SeatLayoutZone } from '@/api/generated/model/seatLayoutZone'
import { Button } from '@/design/ui/button'
import {
  eventInputClass,
  EventField,
  EventSelect,
  EventFormHeading,
  eventCardClass,
  eventPrimaryClass,
  eventVnd,
  useEventPreview,
  OpenEventPanel,
} from '@/blocks/eventFormUi'
import { PricingTierColor } from '@/blocks/PricingTierColor'
import { useVenuePanel } from '@/blocks/venuePanelContext'
import { pricingPalette, readPricingForm } from '@/blocks/eventPayloads'
import type { EventPreview, Pricing } from '@/blocks/eventPanelState'
import type { BlockProps } from '@/blocks/types'
import { useEventMap } from '@/features/copilot/eventMap'

export function EventPricingForm(props: BlockProps) {
  const pricing = useMemo(() => readPricingForm(props.block), [props.block])
  const previews = useVenuePanel()?.eventPreviews
  const previousId = props.pricingFormHistory?.previousId
  const previous = previousId ? previews?.get(previousId) : undefined
  return pricing ? (
    <PricingFields key={props.block.id} {...props} initial={pricing} previous={previous} />
  ) : (
    <p>Thông tin giá theo khu không hợp lệ.</p>
  )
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
        {current < 0 && <option value={-1}>Chọn hạng vé</option>}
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

function pricingGroups(zones: Pricing['zones'], layoutZones?: SeatLayoutZone[]) {
  const metadata = new Map(layoutZones?.map((zone) => [zone.code, zone]))
  const stands = new Map<string, number[]>()
  const levels = new Map<number, number[]>()
  const lowest = new Map<string, number>()
  const vip: number[] = []

  zones.forEach(({ code }, index) => {
    if (code.toUpperCase().includes('VIP')) vip.push(index)
    const stand = zoneStand(code, metadata.get(code))
    const level = zoneLevel(code, metadata.get(code))
    if (stand) {
      stands.set(stand, [...(stands.get(stand) ?? []), index])
      if (level !== undefined) lowest.set(stand, Math.min(lowest.get(stand) ?? level, level))
    }
    if (level !== undefined) levels.set(level, [...(levels.get(level) ?? []), index])
  })

  const orderedStands = [...stands].sort(([a], [b]) => a.localeCompare(b, 'vi', { numeric: true }))
  const nearStands = orderedStands.flatMap(([stand, indices]) => {
    const level = lowest.get(stand)
    return level === undefined
      ? []
      : [{ stand, indices: indices.filter((i) => zoneLevel(zones[i].code, metadata.get(zones[i].code)) === level) }]
  })
  return {
    nearStands,
    groups: [
      ...orderedStands.map(([stand, indices]) => ({ label: `Khán đài ${stand}`, indices })),
      ...[...levels].sort(([a], [b]) => a - b).map(([level, indices]) => ({ label: `Tầng ${level}`, indices })),
      { label: 'Gần sân', indices: nearStands.flatMap(({ indices }) => indices) },
      { label: 'Khu có VIP trong mã', indices: vip },
    ],
  }
}

function PricingFields({
  initial,
  block,
  onEventDraft,
  awaiting,
  readOnly,
  pricingFormHistory,
  previous,
}: BlockProps & { initial: Pricing; previous?: EventPreview }) {
  const noChangesId = useId()
  const [originalAssignments] = useState(() =>
    initial.zones.map((zone) => (zone.enabled ? initial.tiers.findIndex((tier) => tier.name === zone.tierName) : null)),
  )
  const [startingDraft] = useState(() => {
    if (initial.tiers.length || previous?.step !== 3 || !previous.unsentEdits) {
      return { tiers: initial.tiers, assignments: originalAssignments }
    }
    const edits = previous.unsentEdits
    const byZone = new Map(previous.pricing.zones.map((zone, i) => [zone.id, edits.assignments[i]]))
    return {
      tiers: previous.pricing.tiers,
      assignments: initial.zones.map((zone, i) => {
        const assignment = byZone.get(zone.id)
        if (initial.eventStatus === 'DRAFT') return assignment === undefined ? originalAssignments[i] : assignment
        return zone.enabled ? (assignment ?? -1) : null
      }),
    }
  })
  const [tiers, setTiers] = useState<Tier[]>(startingDraft.tiers)
  const [assignments, setAssignments] = useState(startingDraft.assignments)
  const [activeTier, setActiveTier] = useState(() => (tiers.length ? 0 : undefined))
  const quickTier = tiers[activeTier ?? -1]
  const [autoResult, setAutoResult] = useState<{ before: typeof assignments; summary: string }>()
  const [onlyMissing, setOnlyMissing] = useState(false)
  const [selectedZone, selectZone] = useState<string>()
  const [sent, setSent] = useState(false)
  const [editingPrice, setEditingPrice] = useState<number>()
  const replaced = pricingFormHistory?.replaced && !sent
  const locked = replaced || !!readOnly || sent || initial.eventStatus === 'CANCELLED'
  const canEdit = !locked && !awaiting
  const toggleZone = useCallback(
    (code: string) => {
      if (!canEdit || activeTier === undefined) return
      setAutoResult(undefined)
      setAssignments((previous) =>
        previous.map((entry, i) => {
          if (initial.zones[i].code !== code || (entry === null && initial.eventStatus !== 'DRAFT')) return entry
          return entry === activeTier ? -1 : activeTier
        }),
      )
    },
    [activeTier, canEdit, initial],
  )
  const assign = useCallback(
    (code: string, tierIndex: number | null) => {
      if (!canEdit || (initial.eventStatus !== 'DRAFT' && tierIndex === null)) return
      setAutoResult(undefined)
      setAssignments((previous) =>
        previous.map((entry, i) =>
          initial.zones[i].code === code && (entry !== null || initial.eventStatus === 'DRAFT') ? tierIndex : entry,
        ),
      )
    },
    [initial, canEdit],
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
  const { data: map, zones: layoutZones } = useEventMap(initial.layout.id)
  const counts = map?.seatCounts
  const selected = pricing.zones.find((zone) => zone.code === selectedZone)
  const enabled = pricing.zones.filter((zone) => zone.enabled)
  const indicesFor = (assignment: number | null) => assignments.flatMap((value, i) => (value === assignment ? [i] : []))
  const missingIndices = indicesFor(-1)
  const missing = missingIndices.length
  const { groups, nearStands } = useMemo(() => pricingGroups(initial.zones, layoutZones), [initial.zones, layoutZones])
  const quickGroups = [...groups, { label: 'Tất cả khu chưa gán', indices: missingIndices }]
  const assignGroup = (indices: number[]) => {
    if (!canEdit || activeTier === undefined) return
    setAutoResult(undefined)
    const group = new Set(indices)
    setAssignments((previous) => previous.map((entry, i) => (entry !== null && group.has(i) ? activeTier : entry)))
  }
  const names = tiers.map((tier) => tier.name.trim().toLocaleLowerCase('vi'))
  const invalidTiers =
    names.some((name) => !name || name.length > 200) ||
    new Set(names).size !== names.length ||
    tiers.some((tier) => !Number.isSafeInteger(tier.price) || tier.price <= 0 || tier.price > 4_611_686_018_427_387)
  const localEdits =
    tiers.some((tier, i) => {
      const original = initial.tiers[i]
      return (
        !original ||
        tier.name.trim() !== original.name.trim() ||
        tier.price !== original.price ||
        tier.color !== original.color
      )
    }) || assignments.some((entry, i) => entry !== originalAssignments[i])
  const hasChanges = localEdits || tiers.some((tier) => tier.suggested) || initial.zones.some((zone) => zone.suggested)
  const preview = useMemo(
    () => ({
      step: 3 as const,
      pricing,
      unsentEdits: localEdits && !sent ? { assignments } : undefined,
      selectedZone,
      selectZone,
      activeTier,
      setActiveTier,
      toggleZone,
      assign,
      locked: !canEdit,
    }),
    [pricing, localEdits, sent, assignments, selectedZone, activeTier, toggleZone, assign, canEdit],
  )
  useEventPreview(block.id, preview)
  const autoAssign = () => {
    const cheapest = tiers.reduce((best, tier, i) => (tier.price < tiers[best].price ? i : best), 0)
    const max = Math.max(...tiers.map((tier) => tier.price))
    const premium = tiers.flatMap((tier, i) => (tier.price === max ? [i] : []))
    const stands = nearStands
      .map(({ stand, indices }) => ({ stand, indices: indices.filter((i) => assignments[i] !== null) }))
      .filter(({ indices }) => indices.length > 0)
    const next = assignments.map((entry) => (entry === null ? null : cheapest))
    const premiumStands = new Map<number, typeof stands>()
    if (tiers.length > 1) {
      const size = Math.floor(stands.length / premium.length)
      const remainder = stands.length % premium.length
      let offset = 0
      premium.forEach((tier, i) => {
        const end = offset + size + Number(i < remainder)
        const slice = stands.slice(offset, end)
        for (const { indices } of slice) {
          for (const index of indices) next[index] = tier
        }
        premiumStands.set(tier, slice)
        offset = end
      })
    }
    const summary = tiers
      .flatMap((tier, i) => {
        const count = next.filter((entry) => entry === i).length
        const assignedStands = premiumStands.get(i) ?? []
        const near = assignedStands.length
          ? `khán đài ${assignedStands.map(({ stand }) => stand).join(', ')} gần sân · `
          : ''
        const nearCount = assignedStands.reduce((sum, { indices }) => sum + indices.length, 0)
        const other = nearCount && count > nearCount ? ' gồm cả khu còn lại' : ''
        return count ? [`${tier.name.trim() || 'Hạng chưa đặt tên'}: ${near}${count} khu${other}`] : []
      })
      .join('; ')
    setAutoResult({ before: assignments, summary })
    setAssignments(next)
  }
  const capacity = (zone: Pricing['zones'][number]) => zoneCapacity(zone, counts)
  const total = enabled.reduce((sum, zone) => sum + capacity(zone), 0)
  const revenue = pricing.zones.reduce(
    (sum, zone, i) => sum + capacity(zone) * (tiers[assignments[i] ?? -1]?.price || 0),
    0,
  )
  const unknownCapacity = (zone: Pricing['zones'][number]) =>
    zone.kind === 'SEATED' && counts?.[zone.code] === undefined && zone.capacity === undefined
  const unknownCount = enabled.some(unknownCapacity)
  const updateTier = (index: number, patch: Partial<Tier>) =>
    setTiers((previous) => previous.map((tier, i) => (i === index ? { ...tier, ...patch } : tier)))
  const chips = (indices: number[]) => (
    <div className="flex flex-wrap gap-1">
      {indices.map((i) => (
        <button
          type="button"
          key={pricing.zones[i].id}
          aria-label={`Chọn khu ${pricing.zones[i].code}`}
          aria-pressed={selectedZone === pricing.zones[i].code}
          className="cursor-pointer rounded-sm bg-muted px-2 py-1 type-mono-small text-ink hover:bg-line aria-pressed:bg-agent-soft"
          onClick={() => selectZone(pricing.zones[i].code)}
        >
          {pricing.zones[i].code}
        </button>
      ))}
    </div>
  )
  const zoneDetails = (indices: number[], label = 'Xem khu') => (
    <details>
      <summary className="w-fit cursor-pointer py-1 type-caption text-ink-secondary">{label}</summary>
      {chips(indices)}
    </details>
  )
  return (
    <form
      aria-label="Hạng vé và giá theo khu"
      className={eventCardClass}
      onSubmit={(e) => {
        e.preventDefault()
        if (!canEdit || missing || invalidTiers || !hasChanges) return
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
      <fieldset disabled={!canEdit} className="min-w-0 space-y-3">
        {!locked && (
          <div className="space-y-2 rounded-md bg-surface p-2">
            <EventField label="Hạng vé gán nhanh">
              <EventSelect
                value={activeTier ?? ''}
                onChange={(e) => setActiveTier(e.target.value === '' ? undefined : Number(e.target.value))}
              >
                <option value="">Chọn hạng vé</option>
                {tiers.map((tier, i) => (
                  <option key={i} value={i}>
                    {tier.name || 'Hạng chưa đặt tên'}
                  </option>
                ))}
              </EventSelect>
            </EventField>
            {quickTier && <p className="type-body-m-strong">Gán vào {quickTier.name || 'Hạng chưa đặt tên'}:</p>}
            <div className="flex flex-wrap gap-1">
              {quickGroups.map(({ label, indices }) => (
                <Button
                  key={label}
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={
                    activeTier === undefined ||
                    !indices.some((i) => assignments[i] !== null && assignments[i] !== activeTier)
                  }
                  className="disabled:bg-canvas disabled:opacity-100"
                  style={{ borderColor: quickTier?.color }}
                  onClick={() => assignGroup(indices)}
                >
                  <Plus aria-hidden className="size-3.5" style={{ color: quickTier?.color }} />
                  {label} · {indices.length}
                </Button>
              ))}
              <Button
                type="button"
                size="sm"
                className="bg-ink text-on-ink hover:bg-ink-raised disabled:opacity-100"
                disabled={!tiers.length || invalidTiers || !enabled.length}
                onClick={autoAssign}
              >
                <Zap aria-hidden className="size-3.5" />
                Tự gán
              </Button>
            </div>
            {autoResult && (
              <div className="flex flex-wrap items-center gap-2">
                <output className="type-caption">{autoResult.summary}</output>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setAssignments(autoResult.before)
                    setAutoResult(undefined)
                  }}
                >
                  Hoàn tác
                </Button>
              </div>
            )}
          </div>
        )}
        {(!onlyMissing || !missing) && (
          <ul aria-label="Hạng vé" className="divide-y divide-line">
            {tiers.map((tier, i) => {
              const indices = indicesFor(i)
              const suggested = tier.suggested && tier === initial.tiers[i]
              const seats = indices.some((index) => unknownCapacity(pricing.zones[index]))
                ? '—'
                : indices.reduce((sum, index) => sum + capacity(pricing.zones[index]), 0).toLocaleString('vi-VN')
              return (
                <li key={i} className="space-y-1 py-2">
                  <div className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2">
                    <PricingTierColor
                      index={i}
                      color={tier.color}
                      used={tiers.filter((_, index) => index !== i).map(({ color }) => color)}
                      disabled={!canEdit}
                      onChange={(color) => updateTier(i, { color })}
                    />
                    <input
                      className={`${eventInputClass} min-w-0 ${suggested ? 'border-[1.5px] border-agent' : ''}`}
                      aria-label={`Tên hạng ${i + 1}`}
                      placeholder="Tên hạng"
                      maxLength={200}
                      value={tier.name}
                      onChange={(e) => updateTier(i, { name: e.target.value })}
                    />
                    <input
                      aria-label={`Giá hạng ${i + 1}`}
                      placeholder="Giá/vé"
                      inputMode="numeric"
                      className={`${eventInputClass} min-w-0 ${suggested ? 'border-[1.5px] border-agent' : ''}`}
                      value={tier.price ? (editingPrice === i ? String(tier.price) : eventVnd(tier.price)) : ''}
                      onFocus={() => setEditingPrice(i)}
                      onBlur={() => setEditingPrice(undefined)}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[. đ\s]/g, '')
                        if (/^\d*$/.test(raw) && Number.isSafeInteger(Number(raw)))
                          updateTier(i, { price: Number(raw) })
                      }}
                    />
                  </div>
                  <p className="type-caption">
                    {indices.length} khu · {seats} ghế
                  </p>
                  {tier.ruleSummary && <p className="type-caption text-ink-secondary">{tier.ruleSummary}</p>}
                  {indices.length > 0 && zoneDetails(indices)}
                </li>
              )
            })}
            {initial.eventStatus === 'DRAFT' && (
              <li className="py-2">{zoneDetails(indicesFor(null), `Không bán · ${indicesFor(null).length} khu`)}</li>
            )}
          </ul>
        )}
        {missing > 0 &&
          (onlyMissing ? chips(missingIndices) : zoneDetails(missingIndices, `Chưa gán · ${missing} khu`))}
        {!locked && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (!tiers.length) setActiveTier(0)
              setTiers([
                ...tiers,
                {
                  id: undefined,
                  name: '',
                  price: 0,
                  color:
                    pricingPalette.find((color) => !tiers.some((tier) => tier.color.toUpperCase() === color)) ??
                    pricingPalette[tiers.length % pricingPalette.length],
                  suggested: false,
                  ruleSummary: undefined,
                },
              ])
            }}
          >
            + Thêm hạng vé
          </Button>
        )}
        {selected && !locked && <ZoneAssignment zone={selected} pricing={pricing} assign={assign} />}
      </fieldset>
      <p className="rounded-md bg-surface p-2 type-caption">
        <button
          type="button"
          className="cursor-pointer underline underline-offset-2 disabled:cursor-default disabled:no-underline"
          disabled={!missing}
          aria-pressed={onlyMissing && missing > 0}
          onClick={() => {
            setOnlyMissing(!onlyMissing)
            selectZone(undefined)
          }}
        >
          {enabled.length - missing}/{pricing.zones.length} khu đã gán · {missing} khu chưa gán
        </button>
        {' · '}
        {unknownCount ? '—' : total.toLocaleString('vi-VN')} ghế mở bán · Doanh thu tối đa{' '}
        {unknownCount ? '—' : eventVnd(revenue)}
      </p>
      <p className="type-mono-small">
        SẼ GỬI: {tiers.length} hạng vé · {pricing.zones.length} khu
      </p>
      {missing > 0 && (
        <p role="alert" className="type-caption text-danger">
          Còn {missing} khu bật bán chưa được gán hạng vé.
        </p>
      )}
      {invalidTiers && (
        <p role="alert" className="type-caption text-danger">
          Tên hạng vé phải khác nhau, tối đa 200 ký tự. Giá phải là số nguyên dương hợp lệ.
        </p>
      )}
      {!locked && (
        <div className="space-y-1">
          <Button
            className={eventPrimaryClass}
            disabled={missing > 0 || invalidTiers || awaiting || !onEventDraft || !hasChanges}
            aria-describedby={!hasChanges ? noChangesId : undefined}
          >
            Xem lại &amp; lưu
          </Button>
          {!hasChanges && (
            <p id={noChangesId} className="type-caption text-ink-secondary">
              Chưa có thay đổi để lưu.
            </p>
          )}
        </div>
      )}
      {replaced && <output className="block type-caption text-ink-secondary">Đã thay bằng form mới</output>}
      {sent && <output className="block type-caption text-ink-secondary">Đã gửi để xem lại.</output>}
    </form>
  )
}
