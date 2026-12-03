import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Maximize2, Minimize2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { useGetAvailability, useGetEvent, useGetSeatmap } from '@/api/generated/endpoints/search/search'
import type { GetAvailability200ZonesItem } from '@/api/generated/model'
import type { SeatMapPayload } from '@/blocks/payloads'
import { SeatMapGrid } from '@/blocks/SeatMapGrid'
import { indexSeatPicks, pickedSeatLabel, seatSelectionMessage, suggestedPicks } from '@/blocks/seatMapSelection'
import type { BlockProps } from '@/blocks/types'
import { Skeleton } from '@/design/ui/skeleton'
import {
  buildMapModel,
  DEFAULT_MAX_TICKETS,
  previewTotal,
  standingLimit,
  toggleSeat,
  type PickedSeat,
  type Standing,
} from '@/features/booking/seatSelection'
import { sameSeatChoice, type ChatSeatSelection } from '@/features/chat/seatSelectionSync'
import { useChatSidePanel } from '@/features/chat/sidePanel'
import { formatCountdown, useCountdown } from '@/lib/countdown'
import { cn } from '@/lib/cn'
import { formatVnd } from '@/lib/money'
import { formatEventDateTime } from '@/lib/time'
import { SeatMapView, type SeatState } from '@/seatmap/SeatMapView'
import { indexSvg, seatSvgId } from '@/seatmap/svg'
import { loadSeatLayoutSvg } from '@/seatmap/svgSource'

const TIER_SWATCHES = ['bg-tier-1', 'bg-tier-2', 'bg-tier-3', 'bg-tier-4']

type Props = {
  payload: SeatMapPayload
  picks?: PickedSeat[]
  onPicks: (picks: PickedSeat[]) => void
  standing: Standing | null
  onStanding: (standing: Standing | null) => void
  gridIds: string[]
  onGridSelection: (ids: string[]) => void
  onZoneName: (name: string | undefined) => void
  onSubmit?: BlockProps['onBlockEvent']
  readOnly: boolean
  onClose?: () => void
  expanded?: boolean
  onExpand?: () => void
}

export function SeatMapPanel(props: Props) {
  const { payload, onClose, expanded, onExpand } = props
  const selection = useChatSidePanel()?.seatSelection.current
  const showtimeId = selection?.showtimeId ?? payload.showtimeId
  const chrome = (title: string, startsAt?: string) => (
    <header className="shrink-0 space-y-2 border-b border-line px-4 pt-2 pb-3 sm:px-5">
      {onClose && <div className="mx-auto h-1 w-9 rounded-pill bg-line lg:hidden" aria-hidden />}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 wrap-anywhere">
          <h2 className="type-h4">{title}</h2>
          {startsAt && <p className="type-caption text-ink-secondary">{formatEventDateTime(startsAt)}</p>}
        </div>
        <div className="flex shrink-0 gap-1">
          {onExpand && (
            <button
              type="button"
              aria-label={expanded ? 'Thu nhỏ panel' : 'Mở toàn màn hình'}
              onClick={onExpand}
              className="hidden size-9 place-items-center rounded-pill bg-canvas lg:grid"
            >
              {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </button>
          )}
          {onClose && (
            <button
              type="button"
              aria-label="Đóng panel sơ đồ"
              onClick={onClose}
              className="grid size-9 place-items-center rounded-pill bg-canvas"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>
    </header>
  )

  return (
    <div className={cn('flex flex-col overflow-y-auto bg-surface', 'min-w-0 rounded-lg border border-line')}>
      {showtimeId ? (
        <LiveMap {...props} showtimeId={showtimeId} header={chrome} />
      ) : (
        <>
          {payload.eventId ? (
            <EventHeader eventId={payload.eventId} header={chrome} startsAt={payload.startsAt} />
          ) : (
            chrome('Sơ đồ ghế', payload.startsAt)
          )}
          <Fallback {...props} />
        </>
      )}
    </div>
  )
}

function EventHeader({
  eventId,
  header,
  startsAt,
}: {
  eventId: string
  header: (title: string, startsAt?: string) => React.ReactNode
  startsAt?: string
}) {
  const event = useGetEvent(eventId)
  return header(event.data?.title ?? 'Sơ đồ ghế', startsAt)
}

function Fallback({ payload, readOnly, gridIds, onGridSelection, onSubmit }: Props) {
  return (
    <div className="overflow-y-auto p-3">
      {payload.rows.some((row) => row.length > 0) ? (
        <SeatMapGrid
          payload={payload}
          readOnly={readOnly}
          selection={gridIds}
          onSelection={onGridSelection}
          onBlockEvent={onSubmit}
        />
      ) : (
        <p className="type-body-m text-ink-secondary">Chưa có dữ liệu sơ đồ ghế.</p>
      )}
    </div>
  )
}

function LiveMap({
  showtimeId,
  header,
  ...props
}: Props & { showtimeId: string; header: (title: string, startsAt?: string) => React.ReactNode }) {
  const { payload, picks, onPicks, standing: standingChoice, onStanding, onZoneName, onSubmit } = props
  const sync = useChatSidePanel()
  const selection = sync?.seatSelection.current
  const proposal = sync?.seatSelection.proposal
  const held = selection?.source === 'held'
  const readOnly = props.readOnly || held
  const [focusChoice, setFocusChoice] = useState<{ code: string | null; selection?: ChatSeatSelection }>()
  const focusOverride = focusChoice?.selection === selection ? focusChoice?.code : undefined
  const setFocus = (code: string | null) => setFocusChoice({ code, selection })
  const [tierFilter, setTierFilter] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  const [seatDetailVisible, setSeatDetailVisible] = useState(false)
  const [submitted, setSubmitted] = useState<ChatSeatSelection>()
  const eventId = showtimeId === payload.showtimeId ? payload.eventId : undefined
  const event = useGetEvent(eventId ?? '', { query: { enabled: !!eventId } })
  const maxStanding = event.data?.max_tickets_per_order ?? DEFAULT_MAX_TICKETS
  const svg = useQuery({
    queryKey: ['seat-layout-svg', showtimeId],
    queryFn: () => loadSeatLayoutSvg(showtimeId),
    staleTime: Infinity,
    retry: false,
  })
  const availability = useGetAvailability(showtimeId)
  const index = useMemo(() => (svg.data ? indexSvg(svg.data) : undefined), [svg.data])
  const model = useMemo(
    () => index && availability.data?.zones && buildMapModel(index.zones, availability.data.zones),
    [index, availability.data],
  )
  const targetZone = selection?.zoneId ?? payload.zoneId
  const initialZone =
    targetZone && model && Object.keys(model.byCode).find((code) => model.byCode[code].zone_id === targetZone)
  const focus =
    focusOverride === undefined
      ? selection
        ? initialZone || undefined
        : (standingChoice?.zoneCode ?? picks?.[0]?.zoneCode ?? initialZone ?? undefined)
      : (focusOverride ?? undefined)
  const zone = focus && model ? model.byCode[focus] : undefined
  const zoneId = zone?.zone_id
  const isStanding = index?.zones.find((entry) => entry.code === focus)?.kind === 'STANDING'
  const standingCode = selection
    ? selection.kind === 'STANDING' || index?.zones.find((entry) => entry.code === initialZone)?.kind === 'STANDING'
      ? initialZone
      : undefined
    : isStanding
      ? focus
      : standingChoice?.zoneCode
  const standingAvailability =
    selection?.kind === 'STANDING'
      ? availability.data?.zones?.find((item) => item.zone_id === selection.zoneId)
      : undefined
  const standingZone = (standingCode ? model?.byCode[standingCode] : undefined) ?? standingAvailability
  const requested = selection?.quantity || (standingZone?.zone_id === payload.zoneId ? payload.quantity : undefined)
  const standingDraft = standingZone
    ? standingForZone(
        standingCode ?? standingZone.code ?? standingZone.name ?? '',
        standingZone,
        maxStanding,
        selection ? null : standingChoice,
        requested,
      )
    : null
  const standing =
    standingDraft && selection && (selection.source === 'proposal' || held)
      ? { ...standingDraft, quantity: selection.quantity }
      : standingDraft
  const seatmap = useGetSeatmap(showtimeId, undefined, {
    query: { enabled: seatDetailVisible || (!!zoneId && !isStanding) },
  })
  const selectedFromAgent = useMemo(() => new Set(selection?.seatIds), [selection?.seatIds])
  const available = useMemo(() => {
    const result = new Map<string, PickedSeat>()
    for (const apiZone of seatmap.data?.zones ?? []) {
      const entry = Object.entries(model?.byCode ?? {}).find(([, value]) => value.zone_id === apiZone.zone_id)
      if (!entry) continue
      const [code, metadata] = entry
      for (const [id, pick] of indexSeatPicks(
        code,
        { ...metadata, tier: apiZone.tier ?? metadata.tier },
        apiZone.seats ?? [],
        selectedFromAgent,
      ))
        result.set(id, pick)
    }
    return result
  }, [seatmap.data, model, selectedFromAgent])
  const seatStates = useMemo(() => {
    const result: Record<string, SeatState> = {}
    for (const apiZone of seatmap.data?.zones ?? []) {
      const entry = Object.entries(model?.byCode ?? {}).find(([, value]) => value.zone_id === apiZone.zone_id)
      if (!entry) continue
      for (const seat of apiZone.seats ?? [])
        if (seat.row && seat.number !== undefined && seat.status)
          result[seatSvgId(entry[0], seat.row, seat.number)] = seat.status
    }
    return result
  }, [seatmap.data, model])
  const suggested = useMemo(() => suggestedPicks(payload.selected, available), [payload.selected, available])
  const resolvedSeats = selection
    ? selection.seatIds.flatMap((id) => available.get(id) ?? picks?.find((pick) => pick.seatId === id) ?? [])
    : undefined
  const selected = standing ? [] : (resolvedSeats ?? picks ?? suggested)
  const selectedIds = new Set(selected.map((seat) => seat.svgId))
  const bySvg = new Map([...available.values()].map((seat) => [seat.svgId, seat]))
  const changedProposal = !!proposal && !sameSeatChoice(selection, proposal) && selection !== submitted
  const total = selection?.total ?? previewTotal(selected, standing)

  function choose(value: Omit<ChatSeatSelection, 'showtimeId' | 'source'>) {
    sync?.dispatchSelection({ type: 'choose', value: { ...value, showtimeId, source: 'user' } })
  }

  function changeStanding(value: Standing) {
    onStanding(value)
    choose({
      kind: 'STANDING',
      zoneId: value.zoneId,
      zoneName: value.zoneName,
      seatIds: [],
      quantity: value.quantity,
      total: previewTotal([], value),
    })
  }
  const startsAt = event.data?.showtimes?.find((showtime) => showtime.id === showtimeId)?.starts_at ?? payload.startsAt

  useEffect(() => {
    if (!selection && !standing && !picks && suggested.length) onPicks(suggested)
  }, [selection, standing, picks, suggested, onPicks])

  const dispatchSelection = sync?.dispatchSelection
  useEffect(() => {
    if (selection?.source !== 'agent' || !standing || (eventId && event.isPending)) return
    const total = previewTotal([], standing)
    if (
      selection.kind !== 'STANDING' ||
      selection.quantity !== standing.quantity ||
      selection.zoneName !== standing.zoneName ||
      selection.total !== total
    ) {
      dispatchSelection?.({
        type: 'resolve',
        from: selection,
        value: { ...selection, kind: 'STANDING', zoneName: standing.zoneName, quantity: standing.quantity, total },
      })
    }
  }, [selection, standing, dispatchSelection, eventId, event.isPending])

  useEffect(() => {
    if (
      !selection &&
      !readOnly &&
      (!payload.eventId || !event.isPending || standingChoice) &&
      standing &&
      (standing.zoneId !== standingChoice?.zoneId ||
        standing.zoneCode !== standingChoice.zoneCode ||
        standing.quantity !== standingChoice.quantity ||
        standing.left !== standingChoice.left ||
        standing.price !== standingChoice.price ||
        standing.zoneName !== standingChoice.zoneName)
    ) {
      onStanding(standing)
    }
  }, [selection, standing, standingChoice, onStanding, readOnly, payload.eventId, event.isPending])

  useEffect(() => {
    onZoneName(focus ? (zone?.name ?? focus.replace(/-T\d+$/, '')) : undefined)
  }, [focus, zone?.name, onZoneName])

  function focusZone(code: string) {
    setFocus(code)
    setNotice('')
    if (readOnly) return
    const chosen = model?.byCode[code]
    if (index?.zones.find((entry) => entry.code === code)?.kind !== 'STANDING') {
      if (!standing && chosen?.zone_id && chosen.zone_id !== selection?.zoneId) {
        if (selected.length) setNotice('Đã bỏ ghế khi chuyển sang khu khác.')
        onPicks([])
        choose({ kind: 'SEATED', zoneId: chosen.zone_id, zoneName: chosen.name ?? code, seatIds: [], quantity: 0 })
      }
      return
    }
    const next = standingForZone(
      code,
      chosen,
      maxStanding,
      standing,
      chosen?.zone_id === payload.zoneId ? payload.quantity : undefined,
    )
    if (!next) return
    if (selected.length) setNotice('Đã bỏ ghế đang chọn khi chuyển sang khu đứng.')
    onPicks([])
    changeStanding(next)
  }

  function edit(seat: PickedSeat) {
    if (readOnly) return
    if (selected.some((entry) => entry.zoneId !== seat.zoneId)) {
      setNotice('Bỏ các ghế đang chọn trước khi chọn ở khu khác.')
      return
    }
    const partner = selected.find((entry) => entry.seatId === seat.pairSeatId) ?? available.get(seat.pairSeatId ?? '')
    const next = toggleSeat(selected, seat, partner, DEFAULT_MAX_TICKETS)
    if (next.error) {
      setNotice(`Chọn tối đa ${DEFAULT_MAX_TICKETS} ghế.`)
      return
    }
    setNotice(standing?.quantity ? 'Đã bỏ vé đứng khi chọn ghế ngồi.' : '')
    if (standingChoice) onStanding(null)
    onPicks(next.picks)
    if (seat.zoneId)
      choose({
        kind: 'SEATED',
        zoneId: seat.zoneId,
        zoneName: seat.zoneName,
        seatIds: next.picks.map((pick) => pick.seatId),
        quantity: next.picks.length,
        total: previewTotal(next.picks, null),
      })
  }

  function submit() {
    if (readOnly || !onSubmit || (proposal && !changedProposal)) return
    if (standing) {
      if (!standing.quantity) return
      if (proposal) setSubmitted(selection)
      onSubmit(
        'seatmap.select',
        { showtime_id: showtimeId, zone_id: standing.zoneId, quantity: standing.quantity, seats: [] },
        `Mình chọn khu ${standing.zoneName.replace(/^khu\s+/i, '')}, ${standing.quantity} vé đứng`,
      )
      return
    }
    const first = selected[0]
    if (!first?.zoneId || isStanding) return
    if (proposal) setSubmitted(selection)
    onSubmit(
      'seatmap.select',
      { seats: selected.map((seat) => seat.seatId), showtime_id: showtimeId, zone_id: first.zoneId },
      seatSelectionMessage(selected.map(pickedSeatLabel), first.zoneName),
    )
  }

  const failed = svg.isError || availability.isError || (index && index.zones.length === 0)
  const usableMap = !failed && model && svg.data
  return (
    <>
      {header(payload.eventId ? 'Chọn ghế' : (event.data?.title ?? 'Sơ đồ ghế'), startsAt)}
      {failed ? (
        standing ? (
          <p className="p-4 type-caption text-ink-secondary">Chưa tải được sơ đồ khu đứng.</p>
        ) : (
          <Fallback {...props} readOnly={readOnly || !!proposal} />
        )
      ) : usableMap ? (
        <>
          <div className="flex shrink-0 gap-2 overflow-x-auto px-4 py-3">
            <button
              type="button"
              onClick={() => setTierFilter(null)}
              aria-pressed={tierFilter === null}
              className={tierChip(tierFilter === null)}
            >
              Tất cả
            </button>
            {model.tiers.map((tier) => (
              <button
                key={tier.key}
                type="button"
                onClick={() => setTierFilter(tier.key)}
                aria-pressed={tierFilter === tier.key}
                className={tierChip(tierFilter === tier.key)}
              >
                <span
                  className={cn(
                    'size-2 shrink-0 rounded-full',
                    tier.standingOnly
                      ? 'border border-dashed border-ink-tertiary bg-surface'
                      : TIER_SWATCHES[Math.min(tier.key, 4) - 1],
                  )}
                  style={{ backgroundColor: tier.color }}
                  aria-hidden
                />
                {tier.label} · {formatVnd(tier.price)}
              </button>
            ))}
          </div>
          <div className={cn('relative mx-3 overflow-hidden rounded-md bg-canvas', 'h-[340px] sm:h-[440px]')}>
            <SeatMapView
              svg={usableMap}
              zones={model.zones}
              focus={focus}
              selected={selectedIds}
              seats={seatStates}
              tierFilter={tierFilter}
              minimap={false}
              revealSeatsOnZoom
              onSeatDetailChange={setSeatDetailVisible}
              onZoneClick={focusZone}
              onSeatClick={(id) => {
                const seat = bySvg.get(id)
                if (seat) edit(seat)
              }}
            />
            {focus && (
              <button
                type="button"
                onClick={() => {
                  setFocus(null)
                  setNotice('')
                }}
                className="absolute top-3 left-3 z-10 flex items-center gap-1.5 rounded-pill bg-surface px-3 py-2 type-caption shadow-float"
              >
                <ArrowLeft className="size-4" aria-hidden /> Toàn cảnh
              </button>
            )}
            {focus && !isStanding && seatmap.isPending && zoneId && (
              <Skeleton className="absolute inset-x-3 top-14 h-5" aria-label="Đang tải ghế" />
            )}
            {focus && !isStanding && (seatmap.isError || !zoneId) && (
              <p className="absolute inset-x-3 top-14 rounded-md bg-surface p-2 type-caption">
                Chưa tải được ghế khu này.
              </p>
            )}
          </div>
        </>
      ) : (
        <Skeleton className="m-3 min-h-[220px] flex-1" aria-busy="true" aria-label="Đang tải sơ đồ" />
      )}
      {(usableMap || (failed && (standing || proposal || held))) && (
        <footer className="shrink-0 space-y-2 p-4">
          {!isStanding && <Legend />}
          {proposal && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-agent-soft p-3 type-caption">
              <p>
                Đang chờ bạn xác nhận giữ {proposal.quantity} vé{proposal.zoneName ? ` · ${proposal.zoneName}` : ''}{' '}
                trên thẻ trong chat
              </p>
              <button
                type="button"
                className="underline"
                onClick={() => {
                  const card = document.getElementById(`seat-hold-${proposal.actionId}`)
                  card?.scrollIntoView?.({ block: 'center' })
                  if (window.matchMedia?.('(max-width: 1023px)')?.matches) props.onClose?.()
                }}
              >
                Tới thẻ xác nhận
              </button>
            </div>
          )}
          {held && <HeldNotice key={selection.expiresAt} selection={selection} />}
          {standing && (
            <StandingQuantity
              standing={standing}
              max={maxStanding}
              readOnly={readOnly}
              onQuantity={(quantity) => changeStanding({ ...standing, quantity })}
            />
          )}
          {isStanding && !standing && <p className="type-caption text-ink-secondary">Chưa có thông tin vé khu đứng.</p>}
          {!!selected.length && (
            <div className="space-y-1.5">
              <p className="type-caption text-ink-secondary">Khu {selected[0].zoneName.replace(/^khu\s+/i, '')}</p>
              <ul className="flex flex-wrap gap-1.5" aria-label="Ghế đã chọn">
                {selected.map((seat) => (
                  <li
                    key={seat.seatId}
                    className="flex items-center gap-1 rounded-pill bg-canvas py-1 pl-2.5 type-caption"
                  >
                    {pickedSeatLabel(seat)}
                    <button
                      type="button"
                      disabled={readOnly}
                      onClick={() => edit(seat)}
                      aria-label={`Bỏ ghế ${pickedSeatLabel(seat)}`}
                      className="grid size-6 place-items-center rounded-pill hover:bg-muted disabled:opacity-40"
                    >
                      <X className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {notice && (
            <p role="alert" className="type-caption text-ink-secondary">
              {notice}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 type-caption">
            <span>
              {standing
                ? `${standing.quantity} vé`
                : `${selection?.kind === 'SEATED' ? selection.quantity : selected.length} / ${DEFAULT_MAX_TICKETS} ghế`}
            </span>
            <span>
              Tạm tính <strong>{formatVnd(total)}</strong>
            </span>
          </div>
          <button
            type="button"
            disabled={
              readOnly ||
              !onSubmit ||
              (!!proposal && !changedProposal) ||
              (standing ? !standing.quantity : isStanding || !selected.length)
            }
            onClick={submit}
            className="w-full rounded-pill bg-ink px-4 py-2.5 type-body-m-strong text-on-ink disabled:opacity-40"
          >
            {proposal ? 'Cập nhật đề xuất' : standing || isStanding ? 'Dùng chỗ này' : 'Dùng ghế này'}
          </button>
          {!held && <p className="text-center type-caption text-ink-secondary">Vingo hỏi lại trước khi giữ ghế</p>}
        </footer>
      )}
    </>
  )
}

function HeldNotice({ selection }: { selection: ChatSeatSelection }) {
  const left = useCountdown(selection.expiresAt)
  return (
    <output className="block rounded-md bg-agent-soft p-3 type-caption">
      Đã giữ {selection.quantity} vé{selection.zoneName ? ` · ${selection.zoneName}` : ''}
      {left !== undefined ? ` · còn ${formatCountdown(left)}` : ''}
    </output>
  )
}

function standingForZone(
  code: string,
  zone: GetAvailability200ZonesItem | undefined,
  max: number,
  previous: Standing | null,
  requested?: number,
): Standing | null {
  if (!zone?.zone_id || !zone.tier) return null
  const left = zone.seats_left ?? 0
  const quantity = previous?.zoneId === zone.zone_id ? previous.quantity : (requested ?? 1)
  return {
    zoneId: zone.zone_id,
    zoneCode: code,
    zoneName: zone.name ?? code,
    price: zone.tier.price,
    left,
    quantity: Math.min(Math.max(1, Math.floor(quantity)), standingLimit(max, left)),
  }
}

function StandingQuantity({
  standing,
  max,
  readOnly,
  onQuantity,
}: {
  standing: Standing
  max: number
  readOnly: boolean
  onQuantity: (quantity: number) => void
}) {
  const { quantity, zoneName, price } = standing
  const limit = standingLimit(max, standing.left)
  const stepClass = 'size-8 rounded-pill bg-canvas type-body-m-strong disabled:opacity-40'
  return (
    <div className="flex items-center justify-between gap-2 rounded-md bg-canvas p-3">
      <div className="min-w-0 wrap-anywhere">
        <p className="type-body-m-strong">Khu {zoneName.replace(/^khu\s+/i, '')} · khu đứng</p>
        <p className="type-caption text-ink-secondary">{limit ? `${formatVnd(price)} / vé` : 'Hết chỗ'}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1 rounded-pill bg-surface p-1">
        <button
          type="button"
          aria-label="Giảm số vé đứng"
          disabled={readOnly || quantity <= 1}
          onClick={() => onQuantity(quantity - 1)}
          className={stepClass}
        >
          −
        </button>
        <span className="min-w-6 text-center type-body-m-strong" aria-live="polite">
          {quantity}
        </span>
        <button
          type="button"
          aria-label="Tăng số vé đứng"
          disabled={readOnly || quantity >= limit}
          onClick={() => onQuantity(quantity + 1)}
          className={stepClass}
        >
          +
        </button>
      </div>
    </div>
  )
}

function tierChip(active: boolean) {
  return cn(
    'flex shrink-0 items-center gap-1.5 rounded-pill px-3 py-2 type-caption',
    active ? 'bg-ink text-on-ink' : 'bg-canvas',
  )
}

const LEGEND = [
  ['border border-line bg-seat-available', 'Trống'],
  ['bg-seat-selected', 'Bạn chọn'],
  ['bg-warning/70', 'Đang được giữ'],
  ['bg-map-sold', 'Đã bán'],
]

function Legend() {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 rounded-md bg-canvas px-3 py-2 type-caption">
      {LEGEND.map(([swatch, label]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span className={cn('size-2.5 rounded-full', swatch)} aria-hidden /> {label}
        </li>
      ))}
    </ul>
  )
}
