import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useVenueDirectory } from '@/features/admin-catalog/catalog'
import { layoutTreeQuery } from '@/features/copilot/venueMapSource'
import { useEventMap } from '@/features/copilot/eventMap'
import { cn } from '@/lib/cn'
import { useVenuePanel } from '@/blocks/venuePanelContext'
import { targetForEvent } from '@/features/copilot/eventPanelTarget'
import { Button } from '@/design/ui/button'
import { type Category, type EventDraft, type EventLayout, readEventForm } from '@/blocks/eventPayloads'
import {
  EventField,
  EventFormHeading,
  EventSelect,
  eventCardClass,
  eventInputClass,
  eventLabelClass,
  eventPrimaryClass,
  eventSecondaryClass,
  useEventPreview,
  OpenEventPanel,
} from '@/blocks/eventFormUi'
import type { BlockProps } from '@/blocks/types'

const nullable = (value: string) => value.trim() || null
function posterUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

// Ảnh của mỗi sơ đồ dùng chung giữa các form trong thread, giữ suốt phiên.
const layoutImages = new Map<string, string>()

function layoutImage(id: string, svg: string) {
  let url = layoutImages.get(id)
  if (!url) {
    url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    layoutImages.set(id, url)
  }
  return url
}

/**
 * Form chỉ cần nhìn sơ đồ, nên vẽ bản ghép thành ảnh tĩnh: trình duyệt raster một lần thay vì dựng hàng chục nghìn
 * phần tử ghế cho mỗi form trong thread. Phóng to và chọn khu nằm ở panel sự kiện.
 */
function EventLayoutMap({ id, suggested, onOpen }: { id: string; suggested: boolean; onOpen?: () => void }) {
  const map = useEventMap(id)
  const src = map.data?.svg ? layoutImage(id, map.data.svg) : undefined
  const frame = cn(
    'block h-[260px] w-full overflow-hidden rounded-xl border border-line bg-surface p-2',
    suggested && 'border-[1.5px] border-agent',
  )
  if (!src)
    return (
      <div className={cn(frame, 'grid place-items-center type-caption text-ink-secondary')}>
        {map.pending ? <output>Đang tải sơ đồ…</output> : <output>Chưa tải được sơ đồ sân.</output>}
      </div>
    )
  const image = <img src={src} alt="Sơ đồ sân" decoding="async" className="h-full w-full object-contain" />
  return onOpen ? (
    <button type="button" className={cn(frame, 'cursor-zoom-in')} aria-label="Phóng to sơ đồ ở panel" onClick={onOpen}>
      {image}
    </button>
  ) : (
    <div className={frame}>{image}</div>
  )
}

function LayoutPicker({
  category,
  current,
  choose,
}: {
  category: Category
  current?: EventLayout
  choose: (layout: EventLayout) => void
}) {
  const venues = useVenueDirectory()
  const [venueId, setVenueId] = useState(current?.venueId ?? '')
  const venue = venues.data?.find((entry) => entry.id === venueId)
  const options = useQuery({ ...layoutTreeQuery(venueId, category), enabled: !!venueId })
  return (
    <div className="space-y-2 rounded-md border border-line p-3">
      <EventField label="Sân">
        <EventSelect value={venueId} onChange={(e) => setVenueId(e.target.value)}>
          <option value="">Chọn sân</option>
          {venues.data
            ?.filter((entry) => entry.id)
            .map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
        </EventSelect>
      </EventField>
      {(venues.isError || options.isError) && <p role="alert">Chưa tải được danh sách sơ đồ.</p>}
      {venueId && options.isPending && <output>Đang tải sơ đồ…</output>}
      {options.data
        ?.filter((entry) => entry.status === 'PUBLISHED')
        .map((entry) => (
          <Button
            key={entry.id}
            type="button"
            variant="outline"
            className="mr-2 max-w-full"
            onClick={() =>
              choose({
                id: entry.id,
                name: entry.name,
                type: category,
                venue: venue?.name ?? current?.venue ?? '',
                venueId,
                zoneCount: entry.zones.length,
              })
            }
          >
            <span className="truncate">
              {entry.name} · v{entry.version}
            </span>
          </Button>
        ))}
      {options.data && !options.data.some((entry) => entry.status === 'PUBLISHED') && <p>Chưa có sơ đồ đã công bố.</p>}
    </div>
  )
}

export function EventForm({ block, onEventDraft, readOnly, awaiting }: BlockProps) {
  const panel = useVenuePanel()
  const panelTarget = targetForEvent(block, [])
  const openPanel = panel && panelTarget ? () => panel.open(panelTarget) : undefined
  const initial = useMemo(() => readEventForm(block), [block])
  const f = initial.prefill
  const [category, setCategory] = useState(f.category ?? initial.layout?.type ?? 'FOOTBALL')
  const [fields, setFields] = useState({
    title: f.title ?? '',
    home_team: f.home_team ?? '',
    away_team: f.away_team ?? '',
    league: f.league ?? '',
    round: f.round ?? '',
    description: '',
    poster_mobile_url: '',
    poster_desktop_url: '',
  })
  const [editedTitle, setEditedTitle] = useState(false)
  const [limit, setLimit] = useState(f.max_tickets_per_order ?? 6)
  const [picked, setPicked] = useState(initial.layout)
  const [picking, setPicking] = useState(false)
  const [sent, setSent] = useState(false)
  const [cancelled, setCancelled] = useState(false)
  const football = category === 'FOOTBALL'
  const layout = picked?.type === category ? picked : undefined
  const teams = [fields.home_team.trim(), fields.away_team.trim()].filter(Boolean).join(' vs ')
  const autoTitle = [teams, fields.round.trim() && 'Vòng ' + fields.round.trim()].filter(Boolean).join(' · ')
  const [useAutoTitle, setUseAutoTitle] = useState(!f.title)
  const title = football && !editedTitle && useAutoTitle ? autoTitle : fields.title
  const poster =
    [fields.poster_desktop_url, fields.poster_mobile_url].find((url) => posterUrl(url.trim()))?.trim() ?? ''
  const preview = useMemo(
    () => ({ step: 1 as const, title, poster, layout, category }),
    [title, poster, layout, category],
  )
  useEventPreview(block.id, preview)
  const locked = readOnly || sent || cancelled
  const invalidPoster = [fields.poster_mobile_url, fields.poster_desktop_url].some(
    (url) => url.trim() && !posterUrl(url.trim()),
  )
  const valid =
    !!layout &&
    !!title.trim() &&
    title.trim().length <= 200 &&
    (!football || (!!nullable(fields.home_team) && !!nullable(fields.away_team))) &&
    !invalidPoster
  const textField = (key: keyof typeof fields, label: string, maxLength?: number, hint?: string) => {
    const value = key === 'title' ? title : fields[key]
    return (
      <EventField label={label} hint={hint} suggested={key in f && value !== '' && f[key as keyof typeof f] === value}>
        <input
          className={eventInputClass}
          value={value}
          maxLength={maxLength}
          onChange={(e) => {
            if (key === 'title') setEditedTitle(true)
            if (key === 'home_team' || key === 'away_team' || key === 'round') setUseAutoTitle(true)
            setFields({ ...fields, [key]: e.target.value })
          }}
        />
      </EventField>
    )
  }
  return (
    <form
      aria-label="Thông tin sự kiện"
      className={eventCardClass}
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid || !layout || locked || awaiting) return
        const draft: EventDraft = {
          category,
          title: title.trim(),
          description: football ? null : nullable(fields.description),
          home_team: football ? nullable(fields.home_team) : null,
          away_team: football ? nullable(fields.away_team) : null,
          league: football ? nullable(fields.league) : null,
          round: football ? nullable(fields.round) : null,
          max_tickets_per_order: limit,
          seat_layout_id: layout.id,
          poster_mobile_url: nullable(fields.poster_mobile_url),
          poster_desktop_url: nullable(fields.poster_desktop_url),
        }
        if (onEventDraft?.(`Tạo sự kiện ${draft.title}`, { event_draft: draft })) {
          setSent(true)
          setPicking(false)
        }
      }}
    >
      <EventFormHeading title="Thông tin sự kiện" step={1} />
      <OpenEventPanel block={block} />
      <fieldset disabled={locked} className="min-w-0 space-y-3.5">
        <fieldset className="min-w-0 space-y-1">
          <legend className={eventLabelClass}>Loại sự kiện *</legend>
          <div className="grid grid-cols-2 gap-2">
            {(['FOOTBALL', 'CONCERT'] as const).map((option) => (
              <Button
                key={option}
                type="button"
                variant="outline"
                aria-pressed={category === option}
                className={cn(
                  eventSecondaryClass,
                  category === option && (category === f.category ? 'border-[1.5px] border-agent' : 'border-ink'),
                )}
                onClick={() => {
                  setCategory(option)
                  setPicking(false)
                }}
              >
                {option === 'FOOTBALL' ? 'Bóng đá' : 'Concert'}
              </Button>
            ))}
          </div>
        </fieldset>
        {football && (
          <div className="grid grid-cols-2 gap-3.5">
            {textField('home_team', 'Đội nhà *')}
            {textField('away_team', 'Đội khách *')}
          </div>
        )}
        <div className={cn('grid gap-2', football && 'grid-cols-[minmax(0,1fr)_minmax(0,0.6fr)_minmax(100px,0.9fr)]')}>
          {football && textField('league', 'Giải')}
          {football && textField('round', 'Vòng')}
          <fieldset className="min-w-0 space-y-1">
            <legend className={eventLabelClass}>Vé tối đa/đơn</legend>
            <div
              className={cn(
                'flex h-11 items-center justify-between rounded-xl border border-line bg-surface text-sm text-ink',
                limit === f.max_tickets_per_order && 'border-[1.5px] border-agent',
              )}
            >
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Giảm vé tối đa"
                disabled={limit <= 1}
                onClick={() => setLimit(limit - 1)}
              >
                −
              </Button>
              <output>{limit}</output>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Tăng vé tối đa"
                disabled={limit >= 20}
                onClick={() => setLimit(limit + 1)}
              >
                +
              </Button>
            </div>
          </fieldset>
        </div>
        {textField(
          'title',
          football ? 'Tên hiển thị *' : 'Tên sự kiện *',
          200,
          'Tên này sẽ hiển thị trên trang sự kiện.',
        )}
        {!football && (
          <EventField label="Mô tả">
            <textarea
              className={cn(eventInputClass, 'h-auto min-h-22 py-2 whitespace-normal')}
              maxLength={2000}
              value={fields.description}
              onChange={(e) => setFields({ ...fields, description: e.target.value })}
            />
          </EventField>
        )}
        <div className="space-y-2">
          <p className={eventLabelClass}>Sơ đồ sân *</p>
          {layout && (
            <EventLayoutMap
              key={layout.id}
              id={layout.id}
              suggested={layout.id === initial.layout?.id}
              onOpen={openPanel}
            />
          )}
          <div className="flex flex-wrap items-center gap-2">
            {layout && (
              <p className="min-w-0 flex-1 type-caption wrap-break-word text-ink-secondary">
                {layout.venue} · {layout.name}
                {layout.zoneCount !== undefined && ` · ${layout.zoneCount} khu`}
              </p>
            )}
            {!locked && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-expanded={picking}
                onClick={() => setPicking(!picking)}
              >
                {layout ? 'Đổi sơ đồ' : 'Chọn sơ đồ'}
              </Button>
            )}
          </div>
        </div>
        {picking && (
          <LayoutPicker
            category={category}
            current={layout}
            choose={(next) => {
              setPicked(next)
              setPicking(false)
            }}
          />
        )}
        <div className="grid grid-cols-2 gap-3.5">
          {textField('poster_mobile_url', 'Poster mobile (URL)')}
          {textField('poster_desktop_url', 'Poster desktop (URL)')}
        </div>
        {invalidPoster && (
          <p role="alert" className="text-danger">
            Poster cần URL HTTP hoặc HTTPS.
          </p>
        )}
        {!locked && (
          <div className="flex flex-wrap gap-2">
            <Button className={eventPrimaryClass} disabled={!valid || awaiting || !onEventDraft}>
              Xem lại &amp; tạo
            </Button>
            <Button
              type="button"
              variant="outline"
              className={eventSecondaryClass}
              onClick={() => {
                setCancelled(true)
                setPicking(false)
              }}
            >
              Huỷ
            </Button>
          </div>
        )}
      </fieldset>
      {(sent || cancelled) && (
        <output className="block type-caption text-ink-secondary">
          {sent ? 'Đã gửi để xem lại.' : 'Đã huỷ bản soạn.'}
        </output>
      )}
    </form>
  )
}
