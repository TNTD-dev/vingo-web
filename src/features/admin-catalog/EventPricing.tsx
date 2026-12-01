import { useEffect, useId, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, X } from 'lucide-react'
import {
  getAdminEvent,
  putPriceTiers,
  putZonePrices,
  updateZoneSales,
} from '@/api/generated/endpoints/admin-catalog/admin-catalog'
import type { EventDetail, PriceTierInput } from '@/api/generated/model'
import { AdminAction } from '@/design/admin/AdminAction'
import { ErrorNotice, Panel, QueryState } from '@/design/admin/AdminUi'
import { LightButton } from '@/design/admin/wizard'
import { Button } from '@/design/ui/button'
import { formatVnd } from '@/lib/money'
import { toast } from 'sonner'
import { dateText } from '@/design/admin/data'
import { useLayoutSvg } from './catalog'
import { getVenueOverview } from '@/api/generated/endpoints/venue-imports/venue-imports'
import { mergeLayers } from './LayoutPreview'
import { PricingZoneMap } from './PricingZoneMap'
import { activeShowtimes, stepLabels, useEventLayouts, useZoneAssignments } from './eventSetup'
import { formatVndShort } from './readiness'
import { saveZoneAssignments } from './zoneAssignments'
import { formatZoneTitleWithCode, resolveZoneName, ZONE_SALE_STATUS_LABELS, type ZoneSaleStatus } from './zoneNaming'
import { stepItems, WizardShell } from './WizardShell'

type Tier = { key: string; id?: string; name: string; price: number; color?: string }
const palette = ['#86BDF6', '#A4CC83', '#F5BF70', '#B6A1E5', '#F49CAB', '#70C8C1']
const fallbackColor = (price: number) => {
  const hash = (Math.trunc(price) | 0) ^ (Math.trunc(price / 2 ** 32) | 0)
  return palette[((hash % palette.length) + palette.length) % palette.length]
}

const MISSING_PRICE_FILL = 'color-mix(in srgb, var(--vg-status-warning) 28%, var(--vg-bg-surface))'
const DISABLED_ZONE_FILL = 'var(--vg-bg-muted)'

/** Bước 3 của wizard sự kiện: hạng giá + gán khu + bật/tắt bán khu trên sơ đồ và danh sách. */
export default function EventPricing({ event, goStep }: { event: EventDetail; goStep: (step: number) => void }) {
  const layouts = useEventLayouts(event),
    saved = useZoneAssignments(event)
  const ordered = !!event.seat_layout_id
  const hasLayout = ordered || activeShowtimes(event).some((s) => !!s.seat_layout_id)
  if (layouts.data && saved.data !== undefined && hasLayout)
    return (
      <PricingBody key={event.id} event={event} layouts={layouts.data} initial={saved.data ?? {}} goStep={goStep} />
    )
  return (
    <WizardShell
      title="Giá theo khu"
      caption={`// ${event.title?.toUpperCase()} · BƯỚC ${ordered ? '2/5' : '3/4'}`}
      steps={stepItems(stepLabels(event), ordered ? 1 : 2)}
      onSelectStep={(i) => goStep(i + 1)}
      actions={
        <>
          <LightButton back onClick={() => goStep(ordered ? 1 : 2)}>
            Quay lại
          </LightButton>
        </>
      }
    >
      {!hasLayout ? (
        <Panel>
          <p className="admin-notice">Thêm suất diễn có sơ đồ trước để gán giá theo khu.</p>
          <Button className="admin-small-button mt-4" onClick={() => goStep(ordered ? 1 : 2)}>
            Về bước Suất diễn
          </Button>
        </Panel>
      ) : (
        <QueryState query={layouts}>
          <QueryState query={saved}>{null}</QueryState>
        </QueryState>
      )}
    </WizardShell>
  )
}

function PricingBody({
  event,
  layouts,
  initial,
  goStep,
}: {
  event: EventDetail
  layouts: NonNullable<ReturnType<typeof useEventLayouts>['data']>
  initial: Record<string, string>
  goStep: (step: number) => void
}) {
  const client = useQueryClient()
  const ordered = !!event.seat_layout_id
  const draft = event.status === 'DRAFT'
  const layoutList = Object.values(layouts)
  const [tiers, setTiers] = useState<Tier[]>(() =>
    event.price_tiers?.length
      ? event.price_tiers.map((t) => ({ key: t.id!, id: t.id, name: t.name, price: t.price, color: t.color }))
      : [{ key: 'new-0', name: '', price: 0 }],
  )
  // zone_id → key của hạng (giữ cả cấu hình đã lưu của khu tắt bán để dùng lại khi bật bán lại)
  const [assign, setAssign] = useState<Record<string, string>>(initial)
  const [savedDisabledIds, setSavedDisabledIds] = useState<string[]>(() => event.disabled_zone_ids ?? [])
  const [salesSavedNotice, setSalesSavedNotice] = useState<string | null>(null)

  useEffect(() => {
    setSavedDisabledIds(event.disabled_zone_ids ?? [])
  }, [event.disabled_zone_ids])

  const disabledSet = useMemo(() => new Set(savedDisabledIds), [savedDisabledIds])

  const [active, setActive] = useState(tiers[0].key),
    [layoutId, setLayoutId] = useState(layoutList[0]?.id ?? ''),
    [counter, setCounter] = useState(1)
  const [viewedAt] = useState(() => Date.now())
  const firstOpen = activeShowtimes(event)
    .map((s) => s.sale_opens_at)
    .filter((v): v is string => !!v)
    .sort()[0]
  const locked =
    event.status === 'CANCELLED' || (event.status === 'PUBLISHED' && !!firstOpen && Date.parse(firstOpen) <= viewedAt)
  const layout = layouts[layoutId] ?? layoutList[0]
  const svg = useLayoutSvg(layout?.id ?? '')
  const zones = [...new Map(layoutList.flatMap((l) => l.zones.map((z) => [z.id, z] as const))).values()]
  const tierKeys = new Set(tiers.map((t) => t.key))
  const assigned = (zoneId: string) => (tierKeys.has(assign[zoneId]) ? assign[zoneId] : undefined)
  const statusOf = (zoneId: string): ZoneSaleStatus =>
    disabledSet.has(zoneId) ? 'off' : assigned(zoneId) ? 'on' : 'missing'
  const enabledZones = zones.filter((z) => !disabledSet.has(z.id))
  const unpriced = enabledZones.filter((z) => !assigned(z.id))
  const names = tiers.map((t) => t.name.trim().toLowerCase())
  const [displayNames, setDisplayNames] = useState(() =>
    Object.fromEntries((event.zone_prices ?? []).map((zone) => [zone.zone_id, zone.display_name ?? ''])),
  )
  const [picked, setPicked] = useState<string[]>([])
  const [bulk, setBulk] = useState(true)
  const colorOf = (tier: Tier) => tier.color ?? fallbackColor(tier.price)
  const overview = useQuery({
    queryKey: ['venue-overview', layout?.overview_id],
    queryFn: ({ signal }) => getVenueOverview(layout!.overview_id!, { signal }),
    enabled: !!layout?.overview_id,
  })
  const mapId = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const mapSvg = useMemo(() => {
    if (!svg.data || !overview.data?.svg_content) return svg.data
    const merged = mergeLayers(overview.data.svg_content, [svg.data], `pricing-${mapId}`)
    return merged.skipped ? svg.data : merged.svg || svg.data
  }, [svg.data, overview.data?.svg_content, mapId])
  const tiersValid =
    tiers.length > 0 &&
    tiers.every((t) => t.name.trim() && Number.isSafeInteger(t.price) && t.price >= 0) &&
    new Set(names).size === names.length

  const layoutZones = layout?.zones ?? []
  const enabledLayoutZones = layoutZones.filter((z) => !disabledSet.has(z.id))
  const pickedEnabledIds = picked.filter((id) => !disabledSet.has(id))
  const pickedDisabledIds = picked.filter((id) => disabledSet.has(id))
  const pickedPrices = new Set(pickedEnabledIds.map((id) => tiers.find((tier) => tier.key === assigned(id))?.price))
  const estimate = enabledLayoutZones.reduce(
    (sum, z) => sum + z.capacity * (tiers.find((t) => t.key === assigned(z.id))?.price ?? 0),
    0,
  )
  const pricedHere = enabledLayoutZones.filter((z) => assigned(z.id)).length

  const salesMutation = useMutation({
    mutationFn: async ({ zoneIds, salesEnabled }: { zoneIds: string[]; salesEnabled: boolean }) =>
      updateZoneSales(event.id!, { zone_ids: zoneIds, sales_enabled: salesEnabled }),
    onSuccess: async (updated, variables) => {
      const nextDisabled = updated.disabled_zone_ids ?? []
      setSavedDisabledIds(nextDisabled)
      // Đồng bộ lại cấu hình giá đã lưu từ server khi bật bán lại khu
      if (updated.zone_prices?.length) {
        setAssign((prev) => {
          const next = { ...prev }
          for (const row of updated.zone_prices ?? []) {
            const tierId = row.price_tier_id ?? row.ticket_type_id
            if (tierId && tiers.some((t) => t.key === tierId || t.id === tierId)) {
              const matched = tiers.find((t) => t.id === tierId || t.key === tierId)
              if (matched) next[row.zone_id] = matched.key
            }
          }
          return next
        })
      }
      const message = variables.salesEnabled
        ? `Đã lưu: bật bán lại ${variables.zoneIds.length} khu`
        : `Đã lưu: tắt bán ${variables.zoneIds.length} khu`
      setSalesSavedNotice(message)
      toast.success(message)
      await client.invalidateQueries()
    },
  })

  const save = useMutation({
    mutationFn: async () => {
      if (locked) return
      const body: PriceTierInput[] = tiers.map((t) => ({
        ...(t.id ? { id: t.id } : {}),
        name: t.name.trim(),
        price: t.price,
        color: colorOf(t),
      }))
      await putPriceTiers(event.id!, body)
      const fresh = tiers.some((t) => !t.id) ? await getAdminEvent(event.id!) : event
      const idOf = (t: Tier) => t.id ?? fresh.price_tiers?.find((x) => x.name === t.name.trim())?.id
      const keyToId = Object.fromEntries(tiers.map((t) => [t.key, idOf(t)]))
      // Gửi danh sách giá của các khu đang bật bán; backend giữ nguyên cấu hình & trạng thái các khu tắt bán bị bỏ qua.
      const rows = enabledZones.flatMap((z) => {
        const tierId = keyToId[assigned(z.id) ?? '']
        return tierId
          ? [{ zone_id: z.id, price_tier_id: tierId, display_name: displayNames[z.id]?.trim() || undefined }]
          : []
      })
      await putZonePrices(event.id!, rows)
      const allSaved = Object.fromEntries(
        zones.flatMap((z) => {
          const tierId = keyToId[assigned(z.id) ?? '']
          return tierId ? [[z.id, tierId] as const] : []
        }),
      )
      saveZoneAssignments(event.id!, allSaved)
    },
    onSuccess: async () => {
      await client.invalidateQueries()
      toast.success(locked ? 'Giá đã khóa, không thay đổi' : 'Đã lưu giá theo khu')
      goStep(ordered ? 3 : 4)
    },
  })

  function toggleZone(code: string) {
    if (locked) return
    const zone = layoutZones.find((z) => z.code === code)
    if (!zone) return
    if (bulk) {
      setPicked((current) =>
        current.includes(zone.id) ? current.filter((id) => id !== zone.id) : [...current, zone.id],
      )
      return
    }
    if (disabledSet.has(zone.id)) {
      toast.info('Khu này đang tắt bán. Hãy bật bán lại trước khi gán hạng giá.')
      return
    }
    setAssign((a) => {
      const next = { ...a }
      if (next[zone.id] === active) delete next[zone.id]
      else next[zone.id] = active
      return next
    })
  }

  const activeIndex = Math.max(
    0,
    tiers.findIndex((t) => t.key === active),
  )

  return (
    <WizardShell
      title="Giá theo khu"
      caption={`// ${event.title?.toUpperCase()} · BƯỚC ${ordered ? '2/5' : '3/4'}`}
      steps={stepItems(stepLabels(event), ordered ? 1 : 2)}
      onSelectStep={(i) => goStep(i + 1)}
      actions={
        <>
          <LightButton back onClick={() => goStep(ordered ? 1 : 2)}>
            Quay lại
          </LightButton>
          <AdminAction
            disabled={!tiersValid || save.isPending || salesMutation.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending ? 'Đang lưu…' : ordered ? 'Tiếp: Thông tin' : 'Tiếp: Xem lại'}
          </AdminAction>
        </>
      }
    >
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,440px)]">
        <Panel className="wz-panel order-2 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2>Hạng giá</h2>
              <p className="wz-panel-hint">Áp cho mọi suất · VND · số nguyên</p>
            </div>
            <span
              className="wz-chip"
              data-tone={!enabledZones.length ? 'danger' : unpriced.length ? 'warning' : 'success'}
            >
              {!enabledZones.length
                ? '0 khu bật bán'
                : disabledSet.size > 0
                  ? `${enabledZones.length - unpriced.length}/${enabledZones.length} khu bật bán có giá`
                  : `${enabledZones.length - unpriced.length}/${enabledZones.length} khu có giá`}
            </span>
          </div>
          <fieldset disabled={locked || save.isPending} className="mt-4">
            {tiers.map((t, i) => {
              return (
                <div
                  key={t.key}
                  role="group"
                  aria-label={`Hạng giá ${i + 1}`}
                  className="wz-tier pricing-tier"
                  aria-current={t.key === active}
                  onClick={() => setActive(t.key)}
                >
                  <div className="min-w-0">
                    <div className="wz-tier-name">
                      <input
                        type="color"
                        aria-label={`Màu hạng ${i + 1}`}
                        value={colorOf(t)}
                        onChange={(e) =>
                          setTiers((current) =>
                            current.map((tier) => (tier.key === t.key ? { ...tier, color: e.target.value } : tier)),
                          )
                        }
                      />
                      <input
                        aria-label={`Tên hạng ${i + 1}`}
                        required
                        maxLength={200}
                        placeholder="Tên hạng, VD: VIP"
                        value={t.name}
                        onFocus={() => setActive(t.key)}
                        onChange={(e) =>
                          setTiers(tiers.map((v) => (v.key === t.key ? { ...v, name: e.target.value } : v)))
                        }
                      />
                    </div>
                  </div>
                  <label className="wz-tier-price">
                    <input
                      aria-label={`Giá ${t.name || `hạng ${i + 1}`}`}
                      required
                      type="number"
                      min={0}
                      step={1}
                      value={t.price}
                      onFocus={() => setActive(t.key)}
                      onChange={(e) =>
                        setTiers(tiers.map((v) => (v.key === t.key ? { ...v, price: Number(e.target.value) } : v)))
                      }
                    />
                    <span aria-hidden>₫</span>
                  </label>

                  <button
                    type="button"
                    aria-label={`Xóa ${t.name || `hạng ${i + 1}`}`}
                    disabled={tiers.length === 1}
                    onClick={(e) => {
                      e.stopPropagation()
                      const rest = tiers.filter((v) => v.key !== t.key)
                      setTiers(rest)
                      if (active === t.key) setActive(rest[0].key)
                    }}
                  >
                    <X size={16} aria-hidden />
                  </button>
                </div>
              )
            })}
            <button
              type="button"
              className="wz-dashed"
              onClick={() => {
                const key = `new-${counter}`
                setCounter(counter + 1)
                setTiers([...tiers, { key, name: '', price: 0 }])
                setActive(key)
              }}
            >
              + Thêm hạng giá
            </button>
          </fieldset>

          {zones.length > 0 && enabledZones.length === 0 && (
            <div className="wz-callout mt-4" data-tone="warning">
              <AlertTriangle className="wz-warn-text" aria-hidden />
              <div className="flex-1">
                <strong>Tất cả các khu đang tắt bán</strong>
                <small>Cần bật bán ít nhất 1 khu và gán hạng giá trước khi công bố sự kiện.</small>
              </div>
            </div>
          )}

          {!!unpriced.length && (
            <div className="wz-callout mt-4" data-tone="warning">
              <AlertTriangle className="wz-warn-text" aria-hidden />
              <div className="flex-1">
                <strong>
                  {unpriced.length} khu chưa có giá:{' '}
                  {unpriced
                    .slice(0, 4)
                    .map((z) => z.code)
                    .join(', ')}
                  {unpriced.length > 4 ? '…' : ''}
                </strong>
                <small>
                  {unpriced.reduce((s, z) => s + z.capacity, 0).toLocaleString('vi-VN')} ghế sẽ không bán được. Bắt buộc
                  gán trước khi công bố.
                </small>
              </div>
              {!locked && (
                <button
                  type="button"
                  className="wz-link"
                  onClick={() =>
                    setAssign((a) => ({ ...a, ...Object.fromEntries(unpriced.map((z) => [z.id, active])) }))
                  }
                >
                  Gán vào hạng
                </button>
              )}
            </div>
          )}

          <div
            className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary"
            aria-live="polite"
          >
            <span>
              Trạng thái đã lưu: <strong>{enabledZones.length}</strong> khu bật bán ·{' '}
              <strong>{disabledSet.size}</strong> khu không bán
            </span>
            {salesSavedNotice && <span className="font-medium text-success">{salesSavedNotice}</span>}
          </div>
          <ErrorNotice error={salesMutation.error} />

          <details className="mt-4" open>
            <summary className="cursor-pointer font-medium">Danh sách khu & trạng thái mở bán</summary>
            <div className="mt-3 grid max-h-80 gap-2.5 overflow-auto">
              {zones.map((z) => {
                const status = statusOf(z.id)
                const isOff = status === 'off'
                const fullName = resolveZoneName(z, displayNames[z.id])
                const savedTier = tiers.find((t) => t.key === assigned(z.id))
                return (
                  <div
                    key={z.id}
                    data-zone-row={z.code}
                    data-sale-status={status}
                    className="rounded-lg border border-line bg-canvas/50 p-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="block font-semibold break-words text-ink">{fullName}</span>
                        <span className="block type-mono-small text-ink-secondary">
                          Mã: {z.code} · {z.capacity.toLocaleString('vi-VN')} chỗ
                        </span>
                      </div>
                      <span
                        className="wz-chip shrink-0"
                        data-tone={isOff ? 'dark' : status === 'missing' ? 'warning' : 'success'}
                      >
                        {ZONE_SALE_STATUS_LABELS[status]}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <input
                        className="admin-input min-w-0 flex-1 basis-36"
                        value={displayNames[z.id] ?? ''}
                        maxLength={200}
                        aria-label={`Tên khu ${z.code}`}
                        placeholder="Dùng tên gốc"
                        disabled={locked}
                        onChange={(e) => setDisplayNames({ ...displayNames, [z.id]: e.target.value })}
                      />
                      <select
                        className="admin-input min-w-0 flex-1 basis-36"
                        aria-label={`Hạng giá khu ${z.label || z.code}`}
                        disabled={locked || isOff}
                        value={assigned(z.id) ?? ''}
                        onChange={(e) =>
                          setAssign((a) => {
                            const next = { ...a }
                            if (e.target.value) next[z.id] = e.target.value
                            else delete next[z.id]
                            return next
                          })
                        }
                      >
                        <option value="">{isOff && !savedTier ? 'Không bán' : 'Chưa gán'}</option>
                        {tiers.map((t) => (
                          <option key={t.key} value={t.key}>
                            {t.name || 'Hạng chưa đặt tên'}
                          </option>
                        ))}
                      </select>
                      {draft && (
                        <Button
                          type="button"
                          variant="outline"
                          className="min-h-9 shrink-0"
                          aria-label={`${isOff ? 'Bật bán lại' : 'Không bán'} khu ${z.code}`}
                          disabled={salesMutation.isPending}
                          onClick={() => {
                            setSalesSavedNotice(null)
                            salesMutation.mutate({ zoneIds: [z.id], salesEnabled: isOff })
                          }}
                        >
                          {isOff ? 'Bật bán lại' : 'Không bán'}
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </details>

          <p className="wz-total mt-4">
            Doanh thu tối đa ước tính ({pricedHere}/{enabledLayoutZones.length} khu bật bán): ≈{' '}
            {formatVndShort(estimate)} / suất
          </p>
          <p className="wz-note mt-3">
            {locked
              ? 'Giá đã khóa vì suất đầu tiên đã mở bán, hoặc sự kiện đã kết thúc/hủy. Đơn đang giữ chỗ giữ nguyên mức giá cũ.'
              : event.status === 'DRAFT' && firstOpen && Date.parse(firstOpen) <= viewedAt
                ? 'Giờ mở bán trong bản nháp đã qua. Bạn vẫn có thể đặt giá, bật/tắt bán khu và đổi lịch ở bước Suất diễn.'
                : firstOpen
                  ? `Giá bị khóa khi suất đầu tiên mở bán (${dateText(firstOpen)}) nếu sự kiện đã công bố. Bật/tắt bán khu chỉ áp dụng khi sự kiện còn DRAFT.`
                  : 'Bật/tắt bán khu áp dụng khi sự kiện còn DRAFT. Giá bị khóa khi suất đầu tiên mở bán.'}
          </p>
          <ErrorNotice error={save.error} />
          {!tiersValid && <p className="admin-notice mt-3">Mỗi hạng cần tên không trùng nhau và giá không âm.</p>}
        </Panel>

        <Panel className="wz-panel order-1 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2>Gán khu & mở bán trên sơ đồ</h2>
              <p className="wz-panel-hint">
                {bulk
                  ? 'Chọn một hoặc nhiều khu trên sơ đồ để gán hạng hoặc bật/tắt bán cùng lúc.'
                  : `Bấm khu đang bật bán để gán vào hạng đang chọn${tiers[activeIndex]?.name ? ` (${tiers[activeIndex].name})` : ''}.`}
              </p>
            </div>
            {layoutList.length > 1 ? (
              <select
                aria-label="Sơ đồ"
                className="wz-select"
                value={layout?.id}
                onChange={(e) => setLayoutId(e.target.value)}
              >
                {layoutList.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} · v{l.version}
                  </option>
                ))}
              </select>
            ) : (
              <span className="wz-chip">Sơ đồ v{layout?.version}</span>
            )}
          </div>
          {!locked && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-9"
                aria-pressed={bulk}
                onClick={() => {
                  setBulk(!bulk)
                  setPicked([])
                }}
              >
                Chọn nhiều khu
              </Button>
              {bulk && (
                <>
                  <Button
                    type="button"
                    className="min-h-9"
                    disabled={!pickedEnabledIds.length}
                    onClick={() => {
                      setAssign((current) => ({
                        ...current,
                        ...Object.fromEntries(pickedEnabledIds.map((id) => [id, active])),
                      }))
                      setPicked([])
                    }}
                  >
                    Gán hạng cho {pickedEnabledIds.length} khu
                  </Button>
                  {draft && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-9"
                        disabled={!pickedEnabledIds.length || salesMutation.isPending}
                        onClick={() => {
                          setSalesSavedNotice(null)
                          salesMutation.mutate({ zoneIds: picked, salesEnabled: false })
                        }}
                      >
                        Không bán
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-9"
                        disabled={!pickedDisabledIds.length || salesMutation.isPending}
                        onClick={() => {
                          setSalesSavedNotice(null)
                          salesMutation.mutate({ zoneIds: picked, salesEnabled: true })
                        }}
                      >
                        Bật bán lại
                      </Button>
                    </>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    className="min-h-9"
                    disabled={!picked.length}
                    onClick={() => setPicked([])}
                  >
                    Bỏ chọn
                  </Button>
                  {picked.length > 0 && (
                    <div className="w-full rounded-md border border-line bg-canvas/60 p-2.5 text-sm" aria-live="polite">
                      <p className="font-medium">Đã chọn {picked.length} khu:</p>
                      <ul className="mt-1 grid gap-1 text-xs">
                        {zones
                          .filter((zone) => picked.includes(zone.id))
                          .map((zone) => {
                            const st = statusOf(zone.id)
                            return (
                              <li key={zone.id} className="flex flex-wrap items-baseline justify-between gap-2">
                                <span className="min-w-0 break-words">
                                  <strong>{resolveZoneName(zone, displayNames[zone.id])}</strong>{' '}
                                  <span className="text-ink-secondary">({zone.code})</span>
                                </span>
                                <span className="shrink-0 text-ink-secondary">{ZONE_SALE_STATUS_LABELS[st]}</span>
                              </li>
                            )
                          })}
                      </ul>
                      {pickedPrices.size > 1 && <p className="wz-sub mt-1">Các khu đang có mức giá khác nhau.</p>}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          {overview.isError && <ErrorNotice error={overview.error} />}
          <div className="pricing-zone-map mt-4 h-[380px] overflow-hidden rounded-xl bg-canvas">
            {mapSvg && (!layout?.overview_id || !overview.isPending) ? (
              <PricingZoneMap
                svg={mapSvg}
                zones={layoutZones.map((zone) => {
                  const status = statusOf(zone.id)
                  const isOff = status === 'off'
                  const tier = tiers.find((entry) => entry.key === assigned(zone.id))
                  const label = resolveZoneName(zone, displayNames[zone.id])
                  const fullWithCode = formatZoneTitleWithCode(zone, displayNames[zone.id])
                  return {
                    code: zone.code,
                    label,
                    status,
                    fill: isOff ? DISABLED_ZONE_FILL : tier ? colorOf(tier) : MISSING_PRICE_FILL,
                    title: `${fullWithCode} · ${
                      isOff
                        ? tier
                          ? `Không bán (đã lưu ${tier.name} · ${formatVnd(tier.price)})`
                          : 'Không bán'
                        : tier
                          ? `${tier.name} · ${formatVnd(tier.price)}`
                          : 'Chưa có giá'
                    }`,
                  }
                })}
                tooltip={(code) => {
                  const zone = layoutZones.find((z) => z.code === code)
                  if (!zone) return null
                  const status = statusOf(zone.id)
                  const isOff = status === 'off'
                  const tier = tiers.find((entry) => entry.key === assigned(zone.id))
                  const fullName = resolveZoneName(zone, displayNames[zone.id])
                  return (
                    <div className="space-y-0.5">
                      <p className="font-semibold break-words">{fullName}</p>
                      <p className="type-mono-small text-ink-secondary">Mã khu: {zone.code}</p>
                      <p className="text-ink-secondary">
                        {isOff
                          ? tier
                            ? `Không bán · Giá đã lưu: ${tier.name} (${formatVnd(tier.price)})`
                            : 'Không bán'
                          : tier
                            ? `${tier.name || 'Hạng giá'} · ${formatVnd(tier.price)}`
                            : 'Chưa có giá'}
                      </p>
                    </div>
                  )
                }}
                selectedZones={new Set(layoutZones.filter((zone) => picked.includes(zone.id)).map((zone) => zone.code))}
                onZoneClick={toggleZone}
              />
            ) : (
              <p className="grid h-full place-items-center text-ink-tertiary">
                {svg.isError ? 'Không tải được sơ đồ. Dùng danh sách khu bên phải.' : 'Đang tải sơ đồ…'}
              </p>
            )}
          </div>
          <div className="wz-legend">
            {tiers.map((t) => (
              <p key={t.key}>
                <input
                  type="color"
                  aria-label={`Màu hạng ${t.name || 'chưa đặt tên'}`}
                  value={colorOf(t)}
                  onChange={(e) =>
                    setTiers((current) =>
                      current.map((tier) => (tier.key === t.key ? { ...tier, color: e.target.value } : tier)),
                    )
                  }
                />
                <span>{t.name || 'Hạng chưa đặt tên'}</span>
                <span>{formatVnd(t.price)}</span>
              </p>
            ))}
            <p>
              <span className="wz-tier-swatch" style={{ background: MISSING_PRICE_FILL }} />
              <span>Chưa có giá</span>
            </p>
            <p>
              <span
                className="wz-tier-swatch border border-dashed border-ink-tertiary"
                style={{ background: DISABLED_ZONE_FILL }}
              />
              <span>Không bán</span>
            </p>
          </div>
        </Panel>
      </div>
    </WizardShell>
  )
}
