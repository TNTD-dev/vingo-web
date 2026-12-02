import { useMemo, useState } from 'react'
import { useEventPreview } from '@/blocks/eventFormUi'
import { readPricingProposal } from '@/blocks/eventPayloads'
import type { EventPreview } from '@/blocks/eventPanelState'
import type { BlockProps } from '@/blocks/types'

export function usePricingProposal(
  block: BlockProps['block'],
  actionId: string | undefined,
  locked: boolean,
  submit: BlockProps['onEventDraft'],
) {
  const initial = useMemo(() => readPricingProposal(block), [block])
  const [activeTier, setActiveTier] = useState<number>()
  const [overrides, setOverrides] = useState<Record<string, string>>({})
  const [submitted, setSubmitted] = useState(false)
  const canEdit = !locked && !submitted && !!actionId && !!submit
  const preview = useMemo((): EventPreview | undefined => {
    if (!initial) return
    const changed = Object.keys(overrides).length
    const zones = initial.zones.map((zone) => ({
      ...zone,
      tierName: overrides[zone.code] ?? zone.tierName,
    }))
    const assign = (code: string, index: number | null) => {
      const tier = initial.tiers[index ?? -1]
      const original = initial.zones.find((zone) => zone.code === code)
      if (!canEdit || !tier || !original?.enabled) return
      setOverrides((current) => {
        const next = { ...current }
        if (original.tierName === tier.name) delete next[code]
        else next[code] = tier.name
        return next
      })
    }
    const valid =
      zones.length > 0 &&
      zones.every((zone) => !zone.enabled || initial.tiers.some((tier) => tier.name === zone.tierName))
    return {
      step: 3,
      pricing: { ...initial, zones },
      locked: !canEdit,
      activeTier,
      setActiveTier,
      toggleZone: (code) => assign(code, activeTier ?? null),
      assign,
      proposal: {
        changed: submitted ? 0 : changed,
        valid,
        discard: () => setOverrides({}),
        update: () => {
          if (!canEdit || !valid || !changed) return
          if (
            submit?.('Cập nhật đề xuất hạng vé và giá cho sự kiện này', {
              pricing_draft: {
                event_id: initial.eventId,
                tiers: initial.tiers.map(({ id, name, price, color }) => ({
                  ...(id ? { price_tier_id: id } : {}),
                  name,
                  price,
                  color,
                })),
                zones: zones.map((zone) => ({ zone_id: zone.id, tier_name: zone.enabled ? zone.tierName! : null })),
              },
            })
          )
            setSubmitted(true)
        },
      },
    }
  }, [initial, overrides, canEdit, activeTier, submitted, submit])
  useEventPreview(actionId, preview)
  return !!initial && Object.keys(overrides).length > 0
}
