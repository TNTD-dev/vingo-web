import { Map as MapIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'

import { useGetAvailability, useGetEvent } from '@/api/generated/endpoints/search/search'
import { parseSeatMap } from '@/blocks/payloads'
import { SeatMapGrid } from '@/blocks/SeatMapGrid'
import { SeatMapPanel } from '@/blocks/SeatMapPanel'
import { seatMapCardLabel } from '@/blocks/seatMapSelection'
import type { BlockProps } from '@/blocks/types'
import { DEFAULT_MAX_TICKETS } from '@/features/booking/seatSelection'
import type { ChatSeatSelection } from '@/features/chat/seatSelectionSync'
import { useChatSidePanel } from '@/features/chat/sidePanel'
import { cn } from '@/lib/cn'
import { formatVnd } from '@/lib/money'
import { formatEventDateTime } from '@/lib/time'

export function SeatMap(props: BlockProps) {
  const payload = parseSeatMap(props.block)
  if (props.adminSeatMap) return <SeatMapGrid payload={payload} {...props} legacy />
  const key = JSON.stringify([payload.showtimeId, payload.zoneId, payload.quantity])
  if (payload.showtimeId) {
    return <TargetedSeatMap key={key} {...props} payload={payload} showtimeId={payload.showtimeId} />
  }
  return <BuyerSeatMap key={key} {...props} payload={payload} />
}

type BuyerProps = BlockProps & {
  payload: ReturnType<typeof parseSeatMap>
  targetZoneName?: string
  targetZonePrice?: number
}

function TargetedSeatMap({ showtimeId, ...props }: BuyerProps & { showtimeId: string }) {
  const current = useChatSidePanel()?.seatSelection.current
  const zoneId = current?.lines[0]?.zoneId ?? props.payload.zoneId
  const { data } = useGetAvailability(current?.showtimeId ?? showtimeId, { query: { enabled: !!zoneId } })
  const zone = data?.zones?.find((item) => item.zone_id === zoneId)
  return <BuyerSeatMap {...props} targetZoneName={zone?.name ?? zone?.code} targetZonePrice={zone?.tier?.price} />
}

function BuyerSeatMap({
  payload,
  targetZoneName,
  targetZonePrice,
  onBlockEvent,
  readOnly,
  autoOpenSeatMap,
}: BuyerProps) {
  const panel = useChatSidePanel()
  const key = useId()
  const open = panel?.open
  const close = panel?.close
  const active = panel?.activeKey === key
  const [autoOpen] = useState(() => autoOpenSeatMap && !readOnly)
  const [localChoice, setLocalChoice] = useState<ChatSeatSelection>()
  const [gridIds, setGridIds] = useState(() => payload.selected.slice(0, DEFAULT_MAX_TICKETS))
  const [sent, setSent] = useState<{ label: string; choice?: ChatSeatSelection }>()
  const selection = panel?.seatSelection.current ?? localChoice
  const first = selection?.lines[0]
  const multi = (selection?.lines.length ?? 0) > 1
  const proposal = panel?.seatSelection.proposal
  const sentLabel = sent?.choice === selection ? sent?.label : undefined
  const [zoneName, setZoneName] = useState<string>()

  useEffect(() => {
    if (autoOpen) open?.(key)
    return () => close?.(key)
  }, [autoOpen, key, open, close])

  const cells = new Map(payload.rows.flat().map((cell) => [cell.id, cell]))
  const labels = first?.labels?.length ? first.labels : gridIds.map((id) => cells.get(id)?.label ?? id)
  const prices = gridIds.map((id) => cells.get(id)?.price)
  const total = prices.every((price) => price !== undefined)
    ? prices.reduce<number>((sum, price) => sum + (price ?? 0), 0)
    : undefined
  const summary = selection?.lines
    .map(
      (line) =>
        `${line.quantity} ${line.kind === 'STANDING' ? 'vé đứng' : 'ghế'}${multi && line.zoneName ? ' ' + line.zoneName : ''}`,
    )
    .join(' + ')
  const scope = multi
    ? selection?.lines.map((line) => line.zoneName ?? line.zoneId).join(', ')
    : (first?.zoneName ??
      (selection ? targetZoneName : undefined) ??
      zoneName ??
      targetZoneName ??
      (payload.zoneLabel === 'Khu ghế' ? 'Toàn cảnh' : payload.zoneLabel))

  const submit: BlockProps['onBlockEvent'] = (type, data, label) => {
    if (readOnly || sentLabel || selection?.source === 'held' || !onBlockEvent) return
    const ids = data.seats
    const agentSeats =
      Array.isArray(ids) &&
      ids.length > 0 &&
      ids.every(
        (id) =>
          typeof id === 'string' &&
          (payload.agentSeatIds?.has(id) || proposal?.lines.some((line) => line.seatIds.includes(id))),
      )
    onBlockEvent(type, agentSeats ? { ...data, agent_seats: true } : data, label)
    if (proposal) return
    const choiceLabel = multi || first?.kind === 'STANDING' ? summary : labels.join(', ')
    setSent({ label: choiceLabel || label || type, choice: selection })
    close?.(key)
  }
  const content = () => (
    <SeatMapPanel
      payload={payload}
      selection={selection}
      onChoice={setLocalChoice}
      gridIds={selection ? selection.lines.flatMap((line) => line.seatIds.filter((id) => cells.has(id))) : gridIds}
      onGridSelection={(ids) => {
        setGridIds(ids)
        const showtimeId = selection?.showtimeId ?? payload.showtimeId
        const zoneId = first?.zoneId ?? payload.zoneId
        if (showtimeId && zoneId) {
          const value: ChatSeatSelection = {
            showtimeId,
            source: 'user',
            lines: [
              {
                zoneId,
                zoneName: scope,
                kind: 'SEATED',
                seatIds: ids,
                quantity: ids.length,
                labels: ids.map((id) => cells.get(id)?.label ?? id),
              },
            ],
          }
          if (panel) panel.dispatchSelection({ type: 'choose', value })
          else setLocalChoice(value)
        }
      }}
      onZoneName={setZoneName}
      onSubmit={onBlockEvent ? submit : undefined}
      readOnly={readOnly || !!sentLabel}
      onClose={close && (() => close(key))}
    />
  )

  if (!panel) return content()
  const commonTotal =
    selection?.total ??
    (first?.kind === 'STANDING' &&
    !multi &&
    targetZonePrice !== undefined &&
    payload.showtimeId === selection?.showtimeId
      ? first.quantity * targetZonePrice
      : undefined)
  const commonLabel =
    selection && selection.lines.some((line) => line.quantity)
      ? `${selection.source === 'held' ? 'Đã giữ' : selection.source === 'proposal' ? 'Đề xuất giữ' : 'Đã chọn'} ${summary}${commonTotal === undefined || (selection.source === 'held' && !multi) ? '' : ` · ${formatVnd(commonTotal)}`}`
      : 'Chưa chọn ghế'
  const localLabel = seatMapCardLabel(labels, total)
  return (
    <>
      <section
        aria-label="Sơ đồ ghế"
        className={cn(
          'flex w-full min-w-0 items-center gap-3 rounded-lg border p-3',
          active ? 'border-ink bg-agent-soft' : 'border-line bg-canvas',
        )}
      >
        <span className="grid size-14 shrink-0 place-items-center rounded-md bg-surface">
          <MapIcon className="size-6" aria-hidden />
        </span>
        <div className="min-w-0 flex-1 wrap-anywhere">
          <h3 className="type-body-m-strong">Sơ đồ ghế · {scope}</h3>
          <p className="type-caption text-ink-secondary">{selection ? commonLabel : localLabel}</p>
          {sentLabel && <p className="mt-1 type-mono-small">ĐÃ GỬI · {sentLabel}</p>}
          {!sentLabel && active && <p className="mt-1 type-mono-small">CHỌN GHẾ NGAY BÊN DƯỚI</p>}
        </div>
        {!sentLabel && !active && (
          <button
            type="button"
            className="shrink-0 rounded-pill border border-line bg-surface px-3 py-2 type-caption"
            onClick={() => open?.(key)}
          >
            Mở sơ đồ
          </button>
        )}
      </section>
      {active && (
        <aside aria-label="Panel sơ đồ ghế" className="min-w-0 space-y-4">
          {payload.eventId && (
            <BuyerEventSummary
              eventId={payload.eventId}
              startsAt={payload.startsAt}
              showtimeId={selection?.showtimeId ?? payload.showtimeId}
            />
          )}
          {content()}
        </aside>
      )}
    </>
  )
}

function BuyerEventSummary({
  eventId,
  startsAt,
  showtimeId,
}: {
  eventId: string
  startsAt?: string
  showtimeId?: string
}) {
  const event = useGetEvent(eventId)
  const data = event.data
  if (!data)
    return (
      <p role="status" className="p-4 text-sm text-ink-secondary">
        {event.isError ? 'Chưa tải được thông tin sự kiện.' : 'Đang tải thông tin sự kiện…'}
      </p>
    )
  const poster = data.poster_desktop_url ?? data.poster_mobile_url
  const firstShowtime =
    startsAt ??
    data.showtimes?.find((showtime) => showtime.id === showtimeId)?.starts_at ??
    data.showtimes?.[0]?.starts_at
  const venue = [data.venue?.name, data.venue?.address].filter(Boolean).join(' · ')
  return (
    <section aria-label="Thông tin sự kiện" className="overflow-hidden rounded-lg border border-line bg-surface">
      {poster && <img src={poster} alt="" className="aspect-[16/7] w-full object-cover" />}
      <div className="space-y-3 p-4 sm:p-5">
        <p className="text-xs font-medium tracking-wide text-ink-secondary uppercase">Thông tin sự kiện</p>
        <h3 className="text-xl font-semibold wrap-anywhere">{data.title}</h3>
        {firstShowtime && <p className="text-sm text-ink-secondary">{formatEventDateTime(firstShowtime)}</p>}
        {venue && <p className="text-sm text-ink-secondary">{venue}</p>}
        {data.description && (
          <p className="text-sm leading-relaxed whitespace-pre-line text-ink-secondary">{data.description}</p>
        )}
        <p className="border-t border-line pt-3 text-sm">
          Chọn khu và ghế ở sơ đồ bên dưới. Vingo sẽ hỏi lại trước khi giữ ghế.
        </p>
      </div>
    </section>
  )
}
