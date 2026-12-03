import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'

import { getAdminVenue } from '@/api/generated/endpoints/admin-catalog/admin-catalog'
import { VenueMapView } from '@/features/admin-catalog/VenueMapView'
import { parseSeatId, sanitizeSvg, zoneCodeOfPart } from '@/seatmap/svg'
import type { LayoutType } from '@/api/generated/model'
import { EventPanelBody, EventPanelTitle } from '@/features/copilot/EventPanel'
import { useVenuePanel, type VenuePanelTarget } from '@/blocks/venuePanelContext'
import { layoutTypeLabel, previewIssues, type VenueIssue } from '@/blocks/venuePayloads'
import { venuePreviewQuery } from '@/blocks/venuePreviewQuery'
import { VenueLocationPicker } from '@/design/admin/VenueLocationPicker'
import { StatusPill } from '@/design/StatusPill'
import { Button } from '@/design/ui/button'
import { layoutTreeQuery, mergeVenueSvg, overviewQuery, venueMapQuery } from '@/features/copilot/venueMapSource'

const layoutTypes = ['FOOTBALL', 'CONCERT'] as const

function PanelState({ pending, error, retry }: { pending: boolean; error: boolean; retry: () => void }) {
  if (pending) return <output className="block type-caption text-ink-secondary">Đang tải sơ đồ…</output>
  if (error)
    return (
      <div role="alert" className="space-y-2 type-caption text-danger">
        <p>Chưa tải được sơ đồ.</p>
        <Button type="button" variant="outline" size="sm" onClick={retry}>
          Thử lại
        </Button>
      </div>
    )
  return null
}

function PanelBody({ target }: { target: VenuePanelTarget }) {
  switch (target.mode) {
    case 'event':
      return <EventPanelBody key={target.block.id} target={target} />
    case 'venue':
      return <VenueView key={`${target.venueId}:${target.saved?.layoutId ?? ''}`} target={target} />
    case 'location':
      return (
        <>
          <VenueLocationPicker mode="map" label="Vị trí sân" value={target.value} onChange={target.onChange} />
          <div className="flex flex-wrap gap-2">
            {target.value?.city && <StatusPill label={target.value.city} />}
            {target.value?.district && <StatusPill label={target.value.district} />}
          </div>
          <LocationBackButton />
        </>
      )
    case 'preview':
      return <PreviewView key={`${target.preview.sessionId}:${target.preview.revision}`} target={target} />
  }
}

function LocationBackButton() {
  const panel = useVenuePanel()
  return (
    <Button type="button" variant="outline" className="lg:hidden" onClick={panel?.close}>
      Về thẻ tạo sân
    </Button>
  )
}

export function VenuePanel() {
  const panel = useVenuePanel()
  const target = panel?.target
  useEffect(() => {
    if (!target) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented) panel?.close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [panel, target])
  if (!target || !panel) return null
  const title =
    target.mode === 'event'
      ? 'Sự kiện'
      : target.mode === 'location'
        ? 'Chọn vị trí sân'
        : target.mode === 'preview'
          ? 'Xem trước sơ đồ'
          : 'Sân & sơ đồ'
  return (
    <aside
      aria-label={title}
      className="absolute inset-3 z-30 flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-sm sm:inset-4 lg:relative lg:inset-auto lg:m-4 lg:ml-0 lg:w-[min(46%,560px)] lg:shrink-0"
    >
      <header className="flex shrink-0 items-center justify-between border-b border-line px-4 py-4">
        <h2 className="min-w-0 type-h4 wrap-anywhere">
          {target.mode === 'event' ? <EventPanelTitle target={target} /> : title}
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={target.mode === 'event' ? 'Đóng panel sự kiện' : 'Đóng panel sân'}
          onClick={panel.close}
        >
          <X aria-hidden size={18} />
        </Button>
      </header>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-4">
        <PanelBody target={target} />
      </div>
    </aside>
  )
}

function VenueView({ target }: { target: Extract<VenuePanelTarget, { mode: 'venue' }> }) {
  const { venueId, saved } = target
  const venue = useQuery({
    queryKey: ['admin-venue', venueId],
    queryFn: ({ signal }) => getAdminVenue(venueId, { signal }),
  })
  // Cần tra cả hai loại khi bảng danh sách hoặc kết quả lưu chỉ trả ID.
  const football = useQuery(layoutTreeQuery(venueId, 'FOOTBALL', saved?.layoutId))
  const concert = useQuery(layoutTreeQuery(venueId, 'CONCERT', saved?.layoutId))
  const [type, setType] = useState<LayoutType>()
  const [versionId, setVersionId] = useState<string>()
  const [selected, setSelected] = useState<string>()
  const activeType =
    type ??
    saved?.layoutType ??
    (saved?.layoutId && concert.data?.some((version) => version.id === saved.layoutId)
      ? 'CONCERT'
      : football.data?.length === 0 && concert.data?.length
        ? 'CONCERT'
        : 'FOOTBALL')
  const tree = activeType === 'FOOTBALL' ? football : concert
  const versions = tree.data ?? []
  const version =
    versions.find((entry) => entry.id === (versionId ?? saved?.layoutId)) ??
    (saved && !type ? versions.find((entry) => entry.status === 'DRAFT') : undefined) ??
    versions[0]
  const overviewId = version?.overview_id
  const client = useQueryClient()
  const overview = useQuery(overviewQuery(overviewId))
  const map = useQuery(venueMapQuery(client, version?.id, overviewId))
  // Nền tổng quan + SVG chi tiết của phiên bản (khu, ghế, cổng), xử lý và cache trong venueMapSource.
  const mapSvg = map.data?.svg
  const seatCounts = map.data?.seatCounts
  const gateCount = map.data?.gateCount
  const zones = useMemo(
    () =>
      version?.zones.map((zone) => ({
        id: zone.id,
        code: zone.code,
        label: zone.name,
        kind: zone.kind,
        capacity: zone.kind === 'SEATED' ? (seatCounts?.[zone.code] ?? zone.capacity) : zone.capacity,
      })) ?? [],
    [version, seatCounts],
  )
  const pending = tree.isPending || (!!overviewId && overview.isPending) || (!!version?.id && map.isPending)
  return (
    <>
      <div>
        <h3 className="type-h4 wrap-anywhere">{venue.data?.name ?? target.name ?? saved?.name ?? 'Sân'}</h3>
        <p className="type-caption text-ink-secondary">
          {venue.data?.address || venue.data?.city_name || venue.data?.city}
        </p>
      </div>
      {saved && (
        <p className="rounded-md border border-line bg-agent-soft p-3 type-body-m">
          Đã lưu phiên bản nháp. Suất đang bán vẫn dùng bản cũ.
        </p>
      )}
      <fieldset className="flex min-w-0 flex-wrap gap-2" aria-label="Loại sơ đồ">
        {layoutTypes.map((entry) => (
          <Button
            key={entry}
            type="button"
            size="sm"
            variant={entry === activeType ? 'default' : 'outline'}
            aria-pressed={entry === activeType}
            onClick={() => {
              setType(entry)
              setVersionId(undefined)
              setSelected(undefined)
            }}
          >
            {layoutTypeLabel(entry)}
          </Button>
        ))}
      </fieldset>
      <fieldset className="flex min-w-0 flex-wrap gap-2" aria-label="Phiên bản sơ đồ">
        {versions.map((entry) => (
          <Button
            key={entry.id}
            type="button"
            size="sm"
            variant="outline"
            aria-pressed={entry.id === version?.id}
            className={entry.id === version?.id ? 'border-ink' : undefined}
            onClick={() => {
              setVersionId(entry.id)
              setSelected(undefined)
            }}
          >
            {entry.name} · v{entry.version} · {entry.status === 'DRAFT' ? 'Nháp' : 'Đã phát hành'}
          </Button>
        ))}
      </fieldset>
      <PanelState
        pending={pending}
        error={tree.isError || overview.isError || map.isError}
        retry={() => {
          if (tree.isError) void tree.refetch()
          if (overview.isError) void overview.refetch()
          if (map.isError) void map.refetch()
        }}
      />
      {!pending && !tree.isError && !version && (
        <p className="type-caption text-ink-secondary">Chưa có phiên bản sơ đồ cho loại này.</p>
      )}
      {version && (
        <>
          <dl className="grid grid-cols-2 gap-2 xl:grid-cols-4">
            <Metric value={zones.filter((zone) => zone.kind === 'SEATED').length}>Khu ngồi</Metric>
            <Metric value={zones.filter((zone) => zone.kind === 'STANDING').length}>Khu đứng</Metric>
            <Metric value={zones.reduce((sum, zone) => sum + zone.capacity, 0)}>Tổng chỗ</Metric>
            <Metric value={overview.data?.gates?.length || gateCount}>Cổng</Metric>
          </dl>
          {!pending && !overview.isError && mapSvg && (
            <div className="h-[min(60vh,520px)] overflow-hidden rounded-lg border border-line">
              <VenueMapView
                svg={mapSvg}
                minimap
                focus={selected}
                onZoneClick={setSelected}
                onSeatClick={(id) => {
                  const seat = parseSeatId(id)
                  if (seat) setSelected(seat.zone)
                }}
                onOverview={() => setSelected(undefined)}
              />
            </div>
          )}
          <ul aria-label="Danh sách khu" className="divide-y divide-line">
            {zones.map((zone) => (
              <li key={zone.id}>
                <button
                  type="button"
                  aria-pressed={zone.code === selected}
                  className="flex w-full justify-between gap-2 px-2 py-2 text-left type-body-m hover:bg-canvas aria-pressed:bg-agent-soft"
                  onClick={() => setSelected(zone.code === selected ? undefined : zone.code)}
                >
                  <span>{zone.label}</span>
                  <span className="shrink-0 type-caption text-ink-secondary">
                    {zone.capacity.toLocaleString('vi-VN')} chỗ
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

function Metric({ value, children }: { value?: number; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-md bg-canvas p-3">
      <dt className="type-caption text-ink-secondary">{children}</dt>
      <dd className="type-h4">{value?.toLocaleString('vi-VN') ?? '—'}</dd>
    </div>
  )
}

function PreviewView({ target }: { target: Extract<VenuePanelTarget, { mode: 'preview' }> }) {
  const panel = useVenuePanel()
  const { preview, issue } = target
  const enabled = !!preview.sessionId && preview.revision !== undefined
  const checked = useQuery({ ...venuePreviewQuery(preview.sessionId ?? '', preview.revision ?? 0), enabled })
  const { detail_svg: detail, overview_svg: overview } = checked.data ?? {}
  const [selected, setSelected] = useState<string>()
  const issues = useMemo(() => previewIssues(preview), [preview])
  const issueIndex = issue
    ? issues.findIndex((entry) => entry.layerId === issue.layerId && entry.message === issue.message)
    : -1
  const position = Math.max(issueIndex, 0)
  // Ghép nền + SVG chỗ ngồi như màn xem sân; SVG chỗ ngồi lỗi không đọc được thì chỉ vẽ nền.
  const mapSvg = useMemo(() => {
    const seats = detail ? sanitizeSvg(detail) : null
    if (overview && seats) return mergeVenueSvg(overview, seats, `copilot-preview-${preview.sessionId ?? ''}`)
    return seats ?? (overview ? (sanitizeSvg(overview) ?? undefined) : undefined)
  }, [overview, detail, preview.sessionId])
  // Khu có lỗi: đỏ khi chặn nhập, cam khi chỉ cảnh báo. Lỗi chặn thắng cảnh báo trên cùng khu.
  const issueZones = useMemo(() => {
    const byZone = new Map<string, VenueIssue[]>()
    for (const entry of issues) {
      const code = entry.layerId && zoneCodeOfPart(entry.layerId)
      if (code) byZone.set(code, [...(byZone.get(code) ?? []), entry])
    }
    return byZone
  }, [issues])
  const zoneColors = useMemo(
    () =>
      Object.fromEntries(
        Array.from(issueZones, ([code, list]) => {
          const tone = list.some((entry) => !entry.warning) ? 'var(--color-danger)' : 'var(--color-warning)'
          return [code, { fill: `color-mix(in srgb, ${tone} 45%, transparent)` }]
        }),
      ),
    [issueZones],
  )
  const issueCode = issue?.layerId ? (zoneCodeOfPart(issue.layerId) ?? undefined) : undefined
  const responseZones = checked.data?.zones
  const zoneNames = useMemo(() => {
    const names = new Map<string, string>()
    for (const zone of preview.zones) if (zone.code) names.set(zone.code, zone.label ?? zone.code)
    for (const zone of responseZones ?? []) if (!names.has(zone.code)) names.set(zone.code, zone.label ?? zone.code)
    return names
  }, [preview.zones, responseZones])

  function viewIssue(next: VenueIssue) {
    setSelected(undefined)
    panel?.open({ mode: 'preview', preview, issue: next })
  }

  return (
    <>
      <div>
        <h3 className="type-h4 wrap-anywhere">{preview.name ?? preview.layoutName ?? 'Sơ đồ sân'}</h3>
        {preview.name && preview.layoutName && <p className="type-caption text-ink-secondary">{preview.layoutName}</p>}
      </div>
      {issues.length > 0 && (
        <div className="space-y-1 rounded-md border border-line bg-canvas p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="type-body-m-strong">
              Cảnh báo {position + 1}/{issues.length}
            </span>
            <div className="flex gap-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label="Cảnh báo trước"
                disabled={issues.length < 2}
                onClick={() => viewIssue(issues[(position - 1 + issues.length) % issues.length])}
              >
                <ChevronLeft size={16} aria-hidden />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label="Cảnh báo tiếp theo"
                disabled={issues.length < 2}
                onClick={() => viewIssue(issues[(position + 1) % issues.length])}
              >
                <ChevronRight size={16} aria-hidden />
              </Button>
            </div>
          </div>
          <p className={(issue ?? issues[0]).warning ? 'type-caption text-ink' : 'type-caption text-danger'}>
            {(issue ?? issues[0]).message}
          </p>
        </div>
      )}
      <PanelState pending={enabled && checked.isPending} error={checked.isError} retry={() => void checked.refetch()} />
      {checked.isSuccess && !mapSvg && (
        <p className="rounded-md bg-canvas p-4 type-caption">Chưa có SVG để hiển thị.</p>
      )}
      {mapSvg && (
        <div className="h-[min(60vh,520px)] overflow-hidden rounded-lg border border-line">
          <VenueMapView
            svg={mapSvg}
            minimap
            focus={selected ?? issueCode}
            zoneColors={zoneColors}
            tooltip={(code) => {
              const found = issueZones.get(code)
              return (
                <div className="max-w-[260px] rounded-md border border-line bg-surface p-2 shadow-float">
                  <p className="type-body-m-strong wrap-anywhere">{zoneNames.get(code) ?? code}</p>
                  {found?.map((entry) => (
                    <p key={entry.message} className={entry.warning ? 'type-caption' : 'type-caption text-danger'}>
                      {entry.message}
                    </p>
                  ))}
                </div>
              )
            }}
            onZoneClick={(code) => {
              const next = issueZones.get(code)?.[0]
              if (next) viewIssue(next)
              else {
                panel?.open({ mode: 'preview', preview })
                setSelected(code)
              }
            }}
            onOverview={() => setSelected(undefined)}
          />
        </div>
      )}
    </>
  )
}
