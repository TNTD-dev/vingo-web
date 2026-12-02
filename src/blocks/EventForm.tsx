import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useVenueDirectory, useLayoutSvg } from '@/features/admin-catalog/catalog'
import { layoutTreeQuery } from '@/features/copilot/venueMapSource'
import { VenueMapView } from '@/features/admin-catalog/VenueMapView'
import { Button } from '@/design/ui/button'
import { type Category, type EventDraft, type EventLayout, readEventForm } from '@/blocks/eventPayloads'
import { EventField, eventInputClass, useEventPreview, OpenEventPanel } from '@/blocks/eventFormUi'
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

function LayoutThumbnail({ id }: { id: string }) {
  const svg = useLayoutSvg(id)
  return svg.data ? (
    <div aria-hidden className="pointer-events-none h-20 overflow-hidden rounded-md bg-canvas">
      <VenueMapView svg={svg.data} zonesOnly onZoneClick={() => {}} />
    </div>
  ) : (
    <div aria-hidden className="grid h-16 place-items-center rounded-md bg-canvas text-ink-secondary">
      Sơ đồ sân
    </div>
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
        <select className={eventInputClass} value={venueId} onChange={(e) => setVenueId(e.target.value)}>
          <option value="">Chọn sân</option>
          {venues.data
            ?.filter((entry) => entry.id)
            .map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
        </select>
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
  const textField = (key: keyof typeof fields, label: string, maxLength?: number) => {
    const value = key === 'title' ? title : fields[key]
    return (
      <EventField label={label} suggested={key in f && value !== '' && f[key as keyof typeof f] === value}>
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
      className="w-full max-w-lg rounded-lg border border-line bg-surface p-4"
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
      <h3 className="mb-3 type-h4">Thông tin sự kiện</h3>
      <OpenEventPanel block={block} />
      <fieldset disabled={locked} className="min-w-0 space-y-3">
        <EventField label="Loại sự kiện" suggested={category === f.category}>
          <select
            className={eventInputClass}
            value={category}
            onChange={(e) => {
              setCategory(e.target.value === 'CONCERT' ? 'CONCERT' : 'FOOTBALL')
              setPicking(false)
            }}
          >
            <option value="FOOTBALL">Bóng đá</option>
            <option value="CONCERT">Concert</option>
          </select>
        </EventField>
        {football && (
          <div className="grid grid-cols-2 gap-3">
            {textField('home_team', 'Đội nhà *')}
            {textField('away_team', 'Đội khách *')}
            {textField('league', 'Giải')}
            {textField('round', 'Vòng')}
          </div>
        )}
        {textField('title', football ? 'Tên hiển thị *' : 'Tên sự kiện *', 200)}
        {!football && (
          <EventField label="Mô tả">
            <textarea
              className={eventInputClass}
              maxLength={2000}
              value={fields.description}
              onChange={(e) => setFields({ ...fields, description: e.target.value })}
            />
          </EventField>
        )}
        <div>
          <p className="type-caption">Vé tối đa/đơn {limit === f.max_tickets_per_order && '✦'}</p>
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="Giảm vé tối đa"
              disabled={limit <= 1}
              onClick={() => setLimit(limit - 1)}
            >
              −
            </Button>
            <output
              className={`rounded-md border px-3 py-1 ${limit === f.max_tickets_per_order ? 'border-agent' : 'border-line'}`}
            >
              {limit}
            </output>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label="Tăng vé tối đa"
              disabled={limit >= 20}
              onClick={() => setLimit(limit + 1)}
            >
              +
            </Button>
          </div>
        </div>
        <div
          className={`space-y-2 rounded-md border p-3 ${layout && layout.id === initial.layout?.id ? 'border-agent' : 'border-line'}`}
        >
          <p className="type-caption">Sơ đồ sân * {layout && layout.id === initial.layout?.id && '✦'}</p>
          {layout && (
            <>
              <LayoutThumbnail id={layout.id} />
              <p>
                {layout.venue} · {layout.name}
                {layout.zoneCount !== undefined && ` · ${layout.zoneCount} khu`}
              </p>
            </>
          )}
          {!locked && (
            <Button type="button" variant="outline" size="sm" onClick={() => setPicking(!picking)}>
              {layout ? 'Đổi sơ đồ' : 'Chọn sơ đồ'}
            </Button>
          )}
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
        {textField('poster_mobile_url', 'Poster mobile (URL)')}
        {textField('poster_desktop_url', 'Poster desktop (URL)')}
        {invalidPoster && (
          <p role="alert" className="text-danger">
            Poster cần URL HTTP hoặc HTTPS.
          </p>
        )}
        {!locked && (
          <div className="flex flex-wrap gap-2">
            <Button disabled={!valid || awaiting || !onEventDraft}>Xem lại &amp; tạo</Button>
            <Button
              type="button"
              variant="outline"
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
      {(sent || cancelled) && <p className="mt-3 type-caption">{sent ? 'Đã gửi để xem lại.' : 'Đã huỷ bản soạn.'}</p>}
    </form>
  )
}
