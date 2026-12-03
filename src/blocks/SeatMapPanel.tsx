import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Maximize2, Minimize2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { useGetAvailability, useGetEvent, useGetSeatmap } from '@/api/generated/endpoints/search/search'
import type { GetAvailability200ZonesItem } from '@/api/generated/model'
import type { SeatMapPayload } from '@/blocks/payloads'
import { SeatMapGrid } from '@/blocks/SeatMapGrid'
import {
  indexSeatPicks,
  pickedSeatLabel,
  seatSelectionMessage,
  suggestedPicks,
} from '@/blocks/seatMapSelection'
import type { BlockProps } from '@/blocks/types'
import { Skeleton } from '@/design/ui/skeleton'
import {
  buildMapModel,
  DEFAULT_MAX_TICKETS,
  standingLimit,
  type Standing,
  type PickedSeat,
} from '@/features/booking/seatSelection'
import {
  sameSeatChoice,
  type ChatSeatSelection,
  type SeatSelectionLine,
} from '@/features/chat/seatSelectionSync'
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
  selection?: ChatSeatSelection
  onChoice: (selection: ChatSeatSelection) => void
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
  const selection = props.selection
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

function Fallback({
  payload,
  readOnly,
  gridIds,
  onGridSelection,
  onSubmit,
  maxTickets,
}: Props & { maxTickets?: number }) {
  return (
    <div className="overflow-y-auto p-3">
      {payload.rows.some((row) => row.length > 0) ? (
        <SeatMapGrid
          payload={payload}
          readOnly={readOnly}
          maxTickets={maxTickets}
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
  const { payload, selection, onChoice, onZoneName, onSubmit } = props
  const sync = useChatSidePanel()
  const proposal = sync?.seatSelection.proposal
  const held = selection?.source === 'held'
  const readOnly = props.readOnly || held
  const [focusChoice, setFocusChoice] = useState<{ code: string | null; selection?: ChatSeatSelection }>()
  const focusOverride =
    selection?.source === 'user' || focusChoice?.selection === selection ? focusChoice?.code : undefined
  const setFocus = (code: string | null) => setFocusChoice({ code, selection })
  const [tierFilter, setTierFilter] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  const [seatDetailVisible, setSeatDetailVisible] = useState(false)
  const [submitted, setSubmitted] = useState<ChatSeatSelection>()
  const eventId = showtimeId === payload.showtimeId ? payload.eventId : undefined
  const event = useGetEvent(eventId ?? '', { query: { enabled: !!eventId } })
  const maxTickets = event.data?.max_tickets_per_order ?? DEFAULT_MAX_TICKETS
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
  const targetZone = selection?.lines[0]?.zoneId ?? payload.zoneId
  const initialZone =
    targetZone && model && Object.keys(model.byCode).find((code) => model.byCode[code].zone_id === targetZone)
  const focus = focusOverride === undefined ? initialZone || undefined : (focusOverride ?? undefined)
  const zone =
    focus && model
      ? model.byCode[focus]
      : availability.data?.zones?.find(
          (item) => item.zone_id === targetZone && selection?.lines[0]?.kind === 'STANDING',
        )
  const zoneId = zone?.zone_id
  const isStanding =
    index?.zones.find((entry) => entry.code === focus)?.kind === 'STANDING' ||
    zone?.kind === 'STANDING' ||
    (!index && selection?.lines[0]?.kind === 'STANDING')
  const seatmap = useGetSeatmap(showtimeId, undefined, {
    query: { enabled: seatDetailVisible || (!!zoneId && !isStanding) },
  })
  const allowedIds = useMemo(() => new Set(selection?.lines.flatMap((line) => line.seatIds)), [selection])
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
        allowedIds,
      ))
        result.set(id, pick)
    }
    return result
  }, [seatmap.data, model, allowedIds])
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
  const startsAt =
    event.data?.showtimes?.find((show) => show.id === showtimeId)?.starts_at ?? payload.startsAt
  const dispatch = sync?.dispatchSelection
  const lines = selection?.lines.filter((line) => line.quantity > 0) ?? []
  const count = lines.reduce((sum, line) => sum + line.quantity, 0)
  const total =
    selection?.total ?? lines.reduce((sum, line) => sum + line.quantity * (line.unitPrice ?? 0), 0)
  const changedProposal = !!proposal && !sameSeatChoice(selection, proposal) && selection !== submitted
  const selectedIds = new Set(
    [...available.values()]
      .filter((seat) => lines.some((line) => line.seatIds.includes(seat.seatId)))
      .map((seat) => seat.svgId),
  )
  const labelFor = (line: SeatSelectionLine, id: string) =>
    line.labels?.[line.seatIds.indexOf(id)] ?? (available.has(id) ? pickedSeatLabel(available.get(id)!) : id)
  const zoneFor = (id: string) => availability.data?.zones?.find((item) => item.zone_id === id)
  const focusedStanding =
    isStanding && focus
      ? standingForZone(focus, zone, maxTickets, payload.zoneId === zoneId ? payload.quantity : undefined)
      : null
  useEffect(() => {
    if ((selection && selection.source !== 'agent') || (eventId && event.isPending)) return
    const current = selection?.lines[0]
    const target = current?.zoneId ?? payload.zoneId
    if (!target || target !== zoneId) return
    let line: SeatSelectionLine | undefined
    if (zone && isStanding) {
      const value = standingForZone(
        focus ?? zone.code ?? target,
        zone,
        maxTickets,
        current?.quantity || payload.quantity,
      )
      if (value) line = standingLine(value)
    } else {
      const choices = current
        ? current.seatIds.slice(0, maxTickets).flatMap((id) => available.get(id) ?? [])
        : suggestedPicks(payload.selected, available, maxTickets)
      if (choices.length && (!current || choices.length === Math.min(maxTickets, current.seatIds.length)))
        line = {
          zoneId: target,
          zoneName: choices[0].zoneName,
          kind: 'SEATED',
          seatIds: choices.map((s) => s.seatId),
          quantity: choices.length,
          labels: choices.map(pickedSeatLabel),
          unitPrice: choices[0].price,
        }
    }
    if (!line || JSON.stringify(line) === JSON.stringify(current)) return
    const value: ChatSeatSelection = {
      showtimeId,
      source: 'agent',
      lines: [line],
      total: line.quantity * (line.unitPrice ?? 0),
    }
    if (dispatch)
      dispatch(selection ? { type: 'resolve', from: selection, value } : { type: 'choose', value })
    else onChoice(value)
  }, [
    selection,
    eventId,
    event.isPending,
    payload,
    zoneId,
    zone,
    focus,
    isStanding,
    maxTickets,
    available,
    dispatch,
    onChoice,
    showtimeId,
  ])
  useEffect(() => {
    onZoneName(focus ? (zone?.name ?? focus.replace(/-T\d+$/, '')) : undefined)
  }, [focus, zone?.name, onZoneName])

  function update(line: SeatSelectionLine) {
    if (line.quantity > 20) {
      setNotice('Chọn tối đa 20 vé mỗi khu.')
      return
    }
    const next = lines.some((other) => other.zoneId === line.zoneId)
      ? lines.map((other) => (other.zoneId === line.zoneId ? line : other))
      : [...lines, line]
    const retained = next.filter((other) => other.quantity)
    const quantity = retained.reduce((sum, other) => sum + other.quantity, 0)
    if (quantity > maxTickets || retained.length > 10) {
      setNotice(quantity > maxTickets ? `Chọn tối đa ${maxTickets} vé.` : 'Chọn tối đa 10 khu.')
      return
    }
    setNotice('')
    const value: ChatSeatSelection = {
      showtimeId,
      source: 'user',
      lines: retained,
      total: retained.reduce(
        (sum, other) => sum + other.quantity * (other.unitPrice ?? zoneFor(other.zoneId)?.tier?.price ?? 0),
        0,
      ),
    }
    if (dispatch) dispatch({ type: 'choose', value })
    else onChoice(value)
  }
  function focusZone(code: string) {
    setFocus(code)
    setNotice('')
    const target = model?.byCode[code]
    if (
      readOnly ||
      lines.some((line) => line.zoneId === target?.zone_id) ||
      index?.zones.find((entry) => entry.code === code)?.kind !== 'STANDING'
    )
      return
    const value = standingForZone(code, target, maxTickets)
    if (value?.quantity) update(standingLine(value))
  }
  function edit(line: SeatSelectionLine, id: string) {
    if (readOnly) return
    const pair = available.get(id)?.pairSeatId ?? line.pairs?.[id]
    const ids = line.seatIds.includes(id)
      ? line.seatIds.filter((other) => other !== id && other !== pair)
      : [...new Set([...line.seatIds, id, ...(pair && available.has(pair) ? [pair] : [])])]
    update({
      ...line,
      seatIds: ids,
      quantity: ids.length,
      labels: ids.map((other) => labelFor(line, other)),
      pairs: Object.fromEntries(
        ids.flatMap((other) => {
          const partner = available.get(other)?.pairSeatId ?? line.pairs?.[other]
          return partner ? [[other, partner]] : []
        }),
      ),
    })
  }
  function submit() {
    if (readOnly || !onSubmit || !lines.length || count > maxTickets || (proposal && !changedProposal)) return
    if (proposal) setSubmitted(selection)
    const first = lines[0]
    if (lines.length > 1) {
      onSubmit(
        'seatmap.select',
        {
          showtime_id: showtimeId,
          lines: lines.map((line) => ({
            zone_id: line.zoneId,
            ...(line.kind === 'STANDING' ? { quantity: line.quantity } : { seat_ids: line.seatIds }),
          })),
        },
        'Mình chọn: ' +
          lines
            .map(
              (line) =>
                `${line.zoneName ?? line.zoneId} ${line.kind === 'STANDING' ? line.quantity + ' vé đứng' : line.seatIds.map((id) => labelFor(line, id)).join(', ')}`,
            )
            .join('; '),
      )
    } else if (first.kind === 'STANDING') {
      onSubmit(
        'seatmap.select',
        { showtime_id: showtimeId, zone_id: first.zoneId, quantity: first.quantity, seats: [] },
        `Mình chọn khu ${(first.zoneName ?? first.zoneId).replace(/^khu\s+/i, '')}, ${first.quantity} vé đứng`,
      )
    } else
      onSubmit(
        'seatmap.select',
        { seats: first.seatIds, showtime_id: showtimeId, zone_id: first.zoneId },
        seatSelectionMessage(
          first.seatIds.map((id) => labelFor(first, id)),
          first.zoneName,
        ),
      )
  }
  const standings = lines
    .filter((line) => line.kind === 'STANDING')
    .map((line) => ({
      zoneId: line.zoneId,
      zoneCode: line.zoneId,
      zoneName: line.zoneName ?? line.zoneId,
      price: line.unitPrice ?? zoneFor(line.zoneId)?.tier?.price ?? 0,
      quantity: line.quantity,
      left: zoneFor(line.zoneId)?.seats_left ?? line.quantity,
    }))
  if (focusedStanding && !focusedStanding.quantity && !standings.some((item) => item.zoneId === zoneId))
    standings.push(focusedStanding)
  const standing = standings[0]
  const failed = svg.isError || availability.isError || (index && index.zones.length === 0)
  const usableMap = !failed && model && svg.data
  return (
    <>
      {header(payload.eventId ? 'Chọn ghế' : (event.data?.title ?? 'Sơ đồ ghế'), startsAt)}
      {failed ? (
        standing || lines.length > 1 ? (
          <p className="p-4 type-caption text-ink-secondary">Chưa tải được sơ đồ khu đã chọn.</p>
        ) : (
          <Fallback {...props} maxTickets={maxTickets} readOnly={readOnly || !!proposal} />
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
                const seat = [...available.values()].find((pick) => pick.svgId === id)
                if (seat?.zoneId)
                  edit(
                    lines.find((line) => line.zoneId === seat.zoneId) ?? {
                      zoneId: seat.zoneId,
                      zoneName: seat.zoneName,
                      seatIds: [],
                      kind: 'SEATED',
                      quantity: 0,
                      unitPrice: seat.price,
                    },
                    seat.seatId,
                  )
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
      {(usableMap || (failed && (standing || lines.length > 1 || proposal || held))) && (
        <footer className="shrink-0 space-y-2 p-4">
          {!isStanding && <Legend />}
          {proposal && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-agent-soft p-3 type-caption">
              <p>
                Đang chờ bạn xác nhận giữ {proposal.lines.reduce((sum, line) => sum + line.quantity, 0)} vé
                {proposal.lines
                  .map((line) => line.zoneName)
                  .filter(Boolean)
                  .join(', ')
                  ? ` · ${proposal.lines
                      .map((line) => line.zoneName)
                      .filter(Boolean)
                      .join(', ')}`
                  : ''}{' '}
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
          {standings.map((standing) => (
            <StandingQuantity
              key={standing.zoneId}
              standing={standing}
              max={Math.min(20, maxTickets - count + standing.quantity)}
              readOnly={readOnly}
              onQuantity={(quantity) => update(standingLine({ ...standing, quantity }))}
            />
          ))}
          {isStanding && !standing && (
            <p className="type-caption text-ink-secondary">Chưa có thông tin vé khu đứng.</p>
          )}
          {lines
            .filter((line) => line.kind === 'SEATED')
            .map((line) => (
              <div key={line.zoneId} className="space-y-1.5">
                <p className="type-caption text-ink-secondary">
                  Khu {(line.zoneName ?? line.zoneId).replace(/^khu\s+/i, '')}
                </p>
                <ul className="flex flex-wrap gap-1.5" aria-label="Ghế đã chọn">
                  {line.seatIds.map((id) => (
                    <li
                      key={id}
                      className="flex items-center gap-1 rounded-pill bg-canvas py-1 pl-2.5 type-caption"
                    >
                      {labelFor(line, id)}
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() => edit(line, id)}
                        aria-label={`Bỏ ghế ${labelFor(line, id)}`}
                        className="grid size-6 place-items-center rounded-pill hover:bg-muted disabled:opacity-40"
                      >
                        <X className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          {notice && (
            <p role="alert" className="type-caption text-ink-secondary">
              {notice}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 type-caption">
            <span>{count} vé</span>
            <span>
              Tạm tính <strong>{formatVnd(total)}</strong>
            </span>
          </div>
          <button
            type="button"
            disabled={
              readOnly || !onSubmit || (!!proposal && !changedProposal) || !count || count > maxTickets
            }
            onClick={submit}
            className="w-full rounded-pill bg-ink px-4 py-2.5 type-body-m-strong text-on-ink disabled:opacity-40"
          >
            {lines.length > 1
              ? 'Dùng lựa chọn này'
              : proposal
                ? 'Cập nhật đề xuất'
                : lines[0]?.kind === 'STANDING' || (!count && isStanding)
                  ? 'Dùng chỗ này'
                  : 'Dùng ghế này'}
          </button>
          {!held && (
            <p className="text-center type-caption text-ink-secondary">Vingo hỏi lại trước khi giữ ghế</p>
          )}
        </footer>
      )}
    </>
  )
}

function HeldNotice({ selection }: { selection: ChatSeatSelection }) {
  const left = useCountdown(selection.expiresAt)
  return (
    <output className="block rounded-md bg-agent-soft p-3 type-caption">
      Đã giữ {selection.lines.reduce((sum, line) => sum + line.quantity, 0)} vé
      {selection.lines
        .map((line) => line.zoneName)
        .filter(Boolean)
        .join(', ')
        ? ` · ${selection.lines
            .map((line) => line.zoneName)
            .filter(Boolean)
            .join(', ')}`
        : ''}
      {left !== undefined ? ` · còn ${formatCountdown(left)}` : ''}
    </output>
  )
}

const standingLine = (value: Standing): SeatSelectionLine => ({
  zoneId: value.zoneId,
  zoneName: value.zoneName,
  kind: 'STANDING',
  seatIds: [],
  quantity: value.quantity,
  unitPrice: value.price,
})

function standingForZone(
  code: string,
  zone: GetAvailability200ZonesItem | undefined,
  max: number,
  requested?: number,
): Standing | null {
  if (!zone?.zone_id || !zone.tier) return null
  const left = zone.seats_left ?? 0
  const quantity = requested ?? 1
  return {
    zoneId: zone.zone_id,
    zoneCode: code,
    zoneName: zone.name ?? code,
    price: zone.tier.price,
    left,
    quantity: Math.min(Math.max(1, Math.floor(quantity)), standingLimit(Math.min(20, max), left)),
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
        <button
          type="button"
          aria-label={`Bỏ khu ${zoneName}`}
          disabled={readOnly || !quantity}
          onClick={() => onQuantity(0)}
        >
          <X className="size-4" />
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
