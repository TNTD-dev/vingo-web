import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'

import { getAdminVenue } from '@/api/generated/endpoints/admin-catalog/admin-catalog'
import { getAdminLayoutTree } from '@/api/generated/endpoints/admin-workspace/admin-workspace'
import { getVenueOverview } from '@/api/generated/endpoints/venue-imports/venue-imports'
import { useLayoutSvg } from '@/features/admin-catalog/catalog'
import { mergeLayers } from '@/features/admin-catalog/LayoutPreview'
import { VenueMapView } from '@/features/admin-catalog/VenueMapView'
import { filterVenueMapLayers } from '@/features/admin-catalog/venueMapLayers'
import { parseSeatId } from '@/seatmap/svg'
import type { AdminLayoutTreeVersion, LayoutType } from '@/api/generated/model'
import { useVenuePanel, type VenuePanelTarget } from '@/blocks/venuePanelContext'
import { layoutTypeLabel, previewIssues, type VenueIssue } from '@/blocks/venuePayloads'
import { venueDiagramQuery, venuePreviewQuery } from '@/blocks/venuePreviewQuery'
import { VenueLocationPicker } from '@/design/admin/VenueLocationPicker'
import { StatusPill } from '@/design/StatusPill'
import { Button } from '@/design/ui/button'
import { VenueDiagram } from '@/features/copilot/VenueDiagram'

const layoutTypes = ['FOOTBALL', 'CONCERT'] as const

async function loadVersions(venueId: string, type: LayoutType, signal: AbortSignal) {
  const versions: AdminLayoutTreeVersion[] = []
  const cursors = new Set<string>()
  let cursor: string | undefined
  do {
    const page = await getAdminLayoutTree(venueId, { layout_type: type, cursor, limit: 100 }, { signal })
    versions.push(...page.data)
    cursor = page.next_cursor ?? undefined
    if (cursor && cursors.has(cursor)) throw new Error('CURSOR_LOOP')
    if (cursor) cursors.add(cursor)
  } while (cursor)
  return versions
}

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
    target.mode === 'location' ? 'Chọn vị trí sân' : target.mode === 'preview' ? 'Xem trước sơ đồ' : 'Sân & sơ đồ'
  return (
    <aside
      aria-label={title}
      className="absolute inset-0 z-30 flex min-h-0 min-w-0 flex-col rounded-xl border border-line bg-surface lg:relative lg:inset-auto lg:mr-4 lg:mb-6 lg:w-[min(50%,600px)] lg:shrink-0"
    >
      <header className="flex shrink-0 items-center justify-between border-b border-line px-4 py-2.5">
        <h2 className="type-h4">{title}</h2>
        <Button type="button" variant="ghost" size="sm" aria-label="Đóng panel sân" onClick={panel.close}>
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
  const football = useQuery({
    queryKey: ['copilot-layout-tree', venueId, 'FOOTBALL', saved?.layoutId],
    queryFn: ({ signal }) => loadVersions(venueId, 'FOOTBALL', signal),
  })
  const concert = useQuery({
    queryKey: ['copilot-layout-tree', venueId, 'CONCERT', saved?.layoutId],
    queryFn: ({ signal }) => loadVersions(venueId, 'CONCERT', signal),
  })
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
  const overview = useQuery({
    queryKey: ['copilot-venue-overview', overviewId],
    queryFn: ({ signal }) => getVenueOverview(overviewId ?? '', { signal }),
    enabled: !!overviewId,
  })
  // Vẽ như trang Quản trị: nền tổng quan + SVG chi tiết của phiên bản (khu, ghế, cổng).
  const detail = useLayoutSvg(version?.id ?? '')
  const overviewSvg = overview.data?.svg_content
  const mapSvg = useMemo(() => {
    const layers = { background: true, seats: true, gates: true }
    const filtered = detail.data ? filterVenueMapLayers(detail.data, layers) : undefined
    if (!filtered) return overviewSvg
    if (!overviewSvg) return filtered
    const merged = mergeLayers(
      filterVenueMapLayers(overviewSvg, layers, true),
      [filtered],
      `copilot-${version?.id ?? ''}`,
    )
    return merged.svg && !merged.skipped ? merged.svg : filtered
  }, [overviewSvg, detail.data, version?.id])
  // Khu ngồi không lưu capacity; đếm ghế SEAT__ trong SVG chi tiết. Cổng đếm từ GATE__ trên bản đã ghép.
  const { seatCounts, gateCount } = useMemo(() => {
    const seatCounts = new Map<string, number>()
    let gateCount: number | undefined
    if (detail.data) {
      const doc = new DOMParser().parseFromString(detail.data, 'image/svg+xml')
      for (const element of doc.querySelectorAll('[id^="SEAT__"]')) {
        const seat = parseSeatId(element.id)
        if (seat) seatCounts.set(seat.zone, (seatCounts.get(seat.zone) ?? 0) + 1)
      }
    }
    if (mapSvg) {
      const doc = new DOMParser().parseFromString(mapSvg, 'image/svg+xml')
      gateCount = new Set(Array.from(doc.querySelectorAll('[id^="GATE__"]'), (element) => element.id)).size
    }
    return { seatCounts, gateCount }
  }, [detail.data, mapSvg])
  const zones = useMemo(
    () =>
      version?.zones.map((zone) => ({
        id: zone.id,
        code: zone.code,
        label: zone.name,
        kind: zone.kind,
        capacity: zone.kind === 'SEATED' ? (seatCounts.get(zone.code) ?? zone.capacity) : zone.capacity,
      })) ?? [],
    [version, seatCounts],
  )
  const pending = tree.isPending || (!!overviewId && overview.isPending) || (!!version?.id && detail.isPending)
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
        error={tree.isError || overview.isError}
        retry={() => {
          if (tree.isError) void tree.refetch()
          if (overview.isError) void overview.refetch()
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
  const [view, setView] = useState<{ source: 'detail' | 'overview'; issue?: VenueIssue }>()
  const issues = useMemo(() => previewIssues(preview), [preview])
  const issueIndex = issue
    ? issues.findIndex((entry) => entry.layerId === issue.layerId && entry.message === issue.message)
    : -1
  const position = Math.max(issueIndex, 0)
  const layer = issue?.layerId
  const containsLayer = useQuery(venueDiagramQuery(layer ? detail : undefined))
  const focusedView =
    layer && containsLayer.data && !containsLayer.data.getElementById(layer) && overview ? 'overview' : undefined
  const activeView =
    (view?.issue === issue ? view?.source : undefined) ?? focusedView ?? (detail ? 'detail' : 'overview')
  const source = activeView === 'detail' ? detail : overview
  const responseZones = checked.data?.zones
  const zones = useMemo(
    () =>
      preview.zones.length
        ? preview.zones
        : (responseZones ?? []).map((zone) => ({
            code: zone.code,
            label: zone.label,
            kind: zone.kind,
            capacity: zone.capacity,
            svgId: zone.svg_id,
          })),
    [preview.zones, responseZones],
  )

  function viewIssue(next: VenueIssue) {
    setView(undefined)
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
      {detail && overview && (
        <fieldset className="flex min-w-0 flex-wrap gap-2" aria-label="Lớp sơ đồ">
          <Button
            type="button"
            size="sm"
            variant={activeView === 'detail' ? 'default' : 'outline'}
            aria-pressed={activeView === 'detail'}
            onClick={() => setView({ source: 'detail', issue })}
          >
            Chỗ ngồi
          </Button>
          <Button
            type="button"
            size="sm"
            variant={activeView === 'overview' ? 'default' : 'outline'}
            aria-pressed={activeView === 'overview'}
            onClick={() => setView({ source: 'overview', issue })}
          >
            Tổng quan
          </Button>
        </fieldset>
      )}
      <PanelState pending={enabled && checked.isPending} error={checked.isError} retry={() => void checked.refetch()} />
      {(!enabled || checked.isSuccess) && (
        <VenueDiagram
          source={source ?? undefined}
          zones={zones}
          issues={issues}
          selected={layer ?? selected}
          onSelect={(id) => {
            const next = issues.find((entry) => entry.layerId === id)
            if (next) viewIssue(next)
            else {
              panel?.open({ mode: 'preview', preview })
              setSelected(id)
            }
          }}
        />
      )}
    </>
  )
}
