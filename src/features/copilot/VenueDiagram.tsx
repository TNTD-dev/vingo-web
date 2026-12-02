import { useQuery } from '@tanstack/react-query'
import { useEffect, useId, useMemo, useRef, useState } from 'react'

import type { VenueIssue, VenueZone } from '@/blocks/venuePayloads'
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
    svg.removeAttribute('height')
    svg.style.maxHeight = 'min(52vh, 430px)'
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
    return () => controller.abort()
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
    <div className="relative rounded-lg border border-line bg-canvas p-2 sm:p-3">
      <div ref={host} />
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
