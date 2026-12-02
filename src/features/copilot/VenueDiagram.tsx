import { useQuery } from '@tanstack/react-query'
import { Maximize2, Minus, Plus } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'

import type { VenueIssue, VenueZone } from '@/blocks/venuePayloads'
import { boxToViewBox, panView, parseViewBox, zoomAround, type Box } from '@/seatmap/geometry'
import { parseZoneId } from '@/seatmap/svg'
import { venueDiagramQuery } from '@/blocks/venuePreviewQuery'

const geometry = 'path,rect,circle,ellipse,polygon,polyline,line,use'
const noIssues: VenueIssue[] = []

export function VenueDiagram({
  source,
  zones,
  issues = noIssues,
  selected,
  onSelect,
}: {
  source?: string
  zones: VenueZone[]
  issues?: VenueIssue[]
  selected?: string
  onSelect: (id: string) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const tooltipId = useId()
  const selectRef = useRef(onSelect)
  const zoomRef = useRef<{ by: (factor: number) => void; fit: () => void }>(undefined)
  const [hovered, setHovered] = useState<string>()
  const map = useQuery(venueDiagramQuery(source))
  const activeId = hovered ?? selected
  const zone = zones.find((item) => item.svgId === activeId)
  const issue = issues.find((item) => item.layerId === activeId)
  const parsedZone = activeId && parseZoneId(activeId)

  useEffect(() => {
    selectRef.current = onSelect
  }, [onSelect])

  const diagram = useMemo(() => {
    if (!map.data) return
    const svg = map.data.cloneNode(true) as SVGSVGElement
    svg.setAttribute('width', '100%')
    svg.setAttribute('height', '100%')
    svg.style.display = 'block'
    const zoneTargets = new Map(zones.map((entry) => [entry.svgId, entry]))
    const issueTargets = new Map<string, VenueIssue>()
    for (const entry of issues) {
      if (entry.layerId && issueTargets.get(entry.layerId)?.warning !== false) issueTargets.set(entry.layerId, entry)
    }
    const elements: { node: SVGElement; shapes: SVGElement[]; stroke: string; hasIssue: boolean }[] = []
    for (const node of svg.querySelectorAll<SVGElement>('[id]')) {
      const parsed = parseZoneId(node.id)
      const target = zoneTargets.get(node.id) ?? parsed
      const issue = issueTargets.get(node.id)
      if (!target && !issue) continue
      const standing = target?.kind === 'STANDING'
      const stroke = issue
        ? issue.warning
          ? 'var(--color-warning)'
          : 'var(--color-danger)'
        : 'var(--color-ink-tertiary)'
      const fill = issue
        ? `color-mix(in srgb, ${stroke} 24%, var(--color-surface))`
        : standing
          ? 'var(--color-muted)'
          : 'var(--color-agent-soft)'
      const shapes = node.matches(geometry) ? [node] : Array.from(node.querySelectorAll<SVGElement>(geometry))
      for (const shape of shapes) {
        shape.style.setProperty('fill', fill, 'important')
        shape.style.setProperty('vector-effect', 'non-scaling-stroke')
        if (standing) shape.style.setProperty('stroke-dasharray', '4 3', 'important')
      }
      node.setAttribute('tabindex', '0')
      node.setAttribute('role', 'button')
      node.setAttribute('aria-label', zoneTargets.get(node.id)?.label ?? parsed?.code ?? node.id)
      node.style.cursor = 'pointer'
      elements.push({ node, shapes, stroke, hasIssue: !!issue })
    }
    return { svg, elements }
  }, [map.data, zones, issues])

  useEffect(() => {
    const element = host.current
    if (!element || !diagram) return
    const controller = new AbortController()
    const { signal } = controller
    for (const { node } of diagram.elements) {
      node.addEventListener('click', () => selectRef.current(node.id), { signal })
      node.addEventListener(
        'keydown',
        (event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            selectRef.current(node.id)
          }
        },
        { signal },
      )
      node.addEventListener('pointerenter', () => setHovered(node.id), { signal })
      node.addEventListener('pointerleave', () => setHovered(undefined), { signal })
      node.addEventListener('focus', () => setHovered(node.id), { signal })
      node.addEventListener('blur', () => setHovered(undefined), { signal })
    }
    element.replaceChildren(diagram.svg)

    // Phóng to/thu nhỏ và kéo bằng cách đổi viewBox; vector-effect giữ nét viền không dày lên.
    const svg = diagram.svg
    const base = parseViewBox(svg.getAttribute('viewBox'))
    let view = base
    const apply = (next: Box) => {
      view = next
      svg.setAttribute('viewBox', boxToViewBox(next))
    }
    // Đổi toạ độ màn hình sang toạ độ bản vẽ (SVG giữ tỉ lệ, căn giữa trong khung).
    const toPoint = (clientX: number, clientY: number) => {
      const rect = svg.getBoundingClientRect()
      const scale = Math.max(view!.w / rect.width, view!.h / rect.height)
      const offsetX = (rect.width - view!.w / scale) / 2
      const offsetY = (rect.height - view!.h / scale) / 2
      return {
        x: view!.x + (clientX - rect.left - offsetX) * scale,
        y: view!.y + (clientY - rect.top - offsetY) * scale,
        scale,
      }
    }
    const zoomBy = (factor: number, clientX?: number, clientY?: number) => {
      if (!view || !base) return
      const point =
        clientX === undefined || clientY === undefined
          ? { x: view.x + view.w / 2, y: view.y + view.h / 2 }
          : toPoint(clientX, clientY)
      const next = zoomAround(view, factor, point.x, point.y, base)
      if (next.w < base.w / 16) return
      apply(next.w >= base.w ? base : next)
    }
    zoomRef.current = { by: (factor) => zoomBy(factor), fit: () => base && apply(base) }

    element.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault()
        zoomBy(Math.exp(-Math.max(-100, Math.min(100, event.deltaY)) * 0.002), event.clientX, event.clientY)
      },
      { passive: false, signal },
    )
    let drag: { x: number; y: number; view: Box; scale: number; moved: boolean } | undefined
    let suppressClick = false
    element.addEventListener(
      'pointerdown',
      (event) => {
        if (!view || event.button !== 0) return
        drag = {
          x: event.clientX,
          y: event.clientY,
          view,
          scale: toPoint(event.clientX, event.clientY).scale,
          moved: false,
        }
      },
      { signal },
    )
    window.addEventListener(
      'pointermove',
      (event) => {
        if (!drag || !base) return
        const dx = event.clientX - drag.x
        const dy = event.clientY - drag.y
        if (!drag.moved && Math.hypot(dx, dy) < 4) return
        drag.moved = true
        element.style.cursor = 'grabbing'
        apply(panView(drag.view, -dx * drag.scale, -dy * drag.scale, base))
      },
      { signal },
    )
    window.addEventListener(
      'pointerup',
      () => {
        suppressClick = !!drag?.moved
        drag = undefined
        element.style.cursor = ''
      },
      { signal },
    )
    // Kéo xong thì không tính là bấm chọn khu.
    element.addEventListener(
      'click',
      (event) => {
        if (!suppressClick) return
        suppressClick = false
        event.stopPropagation()
        event.preventDefault()
      },
      { capture: true, signal },
    )
    return () => {
      controller.abort()
      zoomRef.current = undefined
    }
  }, [diagram])

  useEffect(() => {
    for (const { node, shapes, stroke, hasIssue } of diagram?.elements ?? []) {
      const active = selected === node.id
      node.setAttribute('aria-pressed', String(active))
      if (activeId === node.id) node.setAttribute('aria-describedby', tooltipId)
      else node.removeAttribute('aria-describedby')
      for (const shape of shapes) {
        shape.style.setProperty('stroke', active && !hasIssue ? 'var(--color-ink)' : stroke, 'important')
        shape.style.setProperty('stroke-width', active ? '3px' : '1px', 'important')
      }
    }
  }, [diagram, selected, activeId, tooltipId])

  if (!source || (!map.isPending && !map.data))
    return <p className="rounded-md bg-canvas p-4 type-caption">Chưa có SVG để hiển thị.</p>
  if (map.isPending) return <output className="block p-4">Đang tải sơ đồ…</output>

  return (
    <div className="relative overflow-hidden rounded-lg border border-line bg-canvas">
      <div ref={host} className="h-[min(56vh,480px)] cursor-grab touch-none p-1.5" />
      <div className="absolute top-2 right-2 flex flex-col gap-0.5 rounded-md bg-surface p-1 shadow-float">
        <ZoomButton label="Phóng to" onClick={() => zoomRef.current?.by(1.5)}>
          <Plus className="size-4" />
        </ZoomButton>
        <ZoomButton label="Thu nhỏ" onClick={() => zoomRef.current?.by(1 / 1.5)}>
          <Minus className="size-4" />
        </ZoomButton>
        <ZoomButton label="Vừa khung" onClick={() => zoomRef.current?.fit()}>
          <Maximize2 className="size-4" />
        </ZoomButton>
      </div>
      {activeId && (zone || issue || parsedZone) && (
        <div
          id={tooltipId}
          role="tooltip"
          className="pointer-events-none absolute inset-x-2 bottom-2 rounded-md border border-line bg-surface p-2 shadow-float sm:inset-x-auto sm:right-3 sm:max-w-[70%]"
        >
          <p className="type-body-m-strong wrap-anywhere">
            {zone?.label ?? zone?.code ?? (parsedZone ? parsedZone.code : activeId)}
          </p>
          {zone?.capacity !== undefined && <p className="type-caption">{zone.capacity.toLocaleString('vi-VN')} chỗ</p>}
          {issue && <p className="type-caption">{issue.message}</p>}
        </div>
      )}
    </div>
  )
}

function ZoomButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-7 items-center justify-center rounded-sm text-ink outline-none hover:bg-canvas focus-visible:ring-2 focus-visible:ring-ink"
    >
      {children}
    </button>
  )
}
