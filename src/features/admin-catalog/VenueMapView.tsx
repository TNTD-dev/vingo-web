import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Maximize2, Minus, Plus } from 'lucide-react'
import {
  boxToViewBox,
  easeInOut,
  fitView,
  interpolateZoom,
  panView,
  parseViewBox,
  transformMapCamera,
  type Box,
} from '@/seatmap/geometry'
import { parseSeatId, sanitizeSvg, zoneCodeOfPart } from '@/seatmap/svg'
import {
  fitVenueZone,
  resizeVenueView,
  showVenueSeats,
  visibleBox,
  wheelZoomFactor,
  zoomVenueView,
} from './venueMapGeometry'
import { SeatMapMinimap } from '@/seatmap/SeatMapMinimap'
import { LAZY_SEAT_MIN_LENGTH, SEAT_RUN_CLASS, splitSeatRuns } from './venueMapSeats'
import './venue-console.css'

export type VenueGate = { id: string; zone?: string; number: string }

function parseMapGate(element: Element): VenueGate | undefined {
  const zone = element.closest('[data-map-zone]')?.getAttribute('data-map-zone') ?? undefined
  const legacy = /^GATE(?:_LABEL)?__(.+)__(\d+)$/.exec(element.id)
  if (legacy) return { id: `GATE__${legacy[1]}__${legacy[2]}`, number: legacy[2], zone }

  const gate = /^GATE(?:_LABEL)?__([A-Z0-9][A-Z0-9-]*(?:__\d+)?)(?:__(?:IN|OUT|BOTH))?$/.exec(element.id)
  if (!gate) return
  return { id: element.id.startsWith('GATE_LABEL__') ? `GATE__${gate[1]}` : element.id, number: gate[1], zone }
}
type Props = {
  svg: string
  /** Phần ghế đã tách sẵn khỏi `svg` bằng `splitSeatRuns`; không truyền thì tự tách khi SVG lớn. */
  seatRuns?: string[]
  minimap?: boolean
  zonesOnly?: boolean
  focus?: string
  selectedSeat?: string
  selectedZones?: ReadonlySet<string>
  zoneColors?: Record<string, { fill: string; stroke?: string }>
  zoneTitles?: Record<string, string>
  zoneLabels?: Record<string, string>
  zoneStatuses?: Record<string, 'on' | 'missing' | 'off'>
  tooltip?: (code: string) => ReactNode
  onZoneClick: (code: string) => void
  onSeatClick?: (id: string) => void
  onGateClick?: (gate: VenueGate) => void
  onOverview?: () => void
}
type ZoneGeometry = {
  box: Box
  seats: SVGGraphicsElement[]
  seatLayers: SVGGElement[]
  /** Phần ghế chưa tạo node DOM, nạp khi khu được hiện chi tiết. */
  pending: { layer: SVGGElement; markup: string }[]
  seatSize: number
  visible: boolean
  labelFaded: boolean
  surface: SVGGraphicsElement
  label?: SVGGraphicsElement
  dynamicLabel?: SVGTextElement
}

/** Tạo node cho phần ghế còn lại của khu (đúng chỗ trong nhóm giữ chỗ), chỉ làm một lần. */
const SVG_NS_OPEN = '<svg xmlns="http://www.w3.org/2000/svg">'

/** Phần ghế tách sẵn chưa qua sanitizeSvg: làm sạch lúc nạp, rồi gắn dấu ghế/khu cho từng phần tử. */
function seatMarkup(markup: string, zone: string) {
  const clean = sanitizeSvg(`${SVG_NS_OPEN}${markup}</svg>`)
  const start = clean?.indexOf('>') ?? -1,
    end = clean?.lastIndexOf('</svg>') ?? -1
  if (!clean || start < 0 || end < start) return ''
  return clean
    .slice(start + 1, end)
    .replace(/<(circle|rect|ellipse|path|polygon|use)\b/g, `<$1 data-map-seat="" data-map-zone="${zone}"`)
}

function loadZoneSeats(zone: ZoneGeometry) {
  for (const { layer, markup } of zone.pending)
    layer.insertAdjacentHTML('beforeend', seatMarkup(markup, layer.getAttribute('data-map-seat-layer') ?? ''))
  zone.pending = []
}

function fallbackSvgElementBox(el: Element): Box | null {
  const tag = el.tagName.toLowerCase()
  if (tag === 'rect') {
    const x = Number(el.getAttribute('x') ?? 0)
    const y = Number(el.getAttribute('y') ?? 0)
    const w = Number(el.getAttribute('width') ?? 0)
    const h = Number(el.getAttribute('height') ?? 0)
    return w > 0 && h > 0 ? { x, y, w, h } : null
  }
  if (tag === 'circle') {
    const cx = Number(el.getAttribute('cx') ?? 0)
    const cy = Number(el.getAttribute('cy') ?? 0)
    const r = Number(el.getAttribute('r') ?? 0)
    return r > 0 ? { x: cx - r, y: cy - r, w: r * 2, h: r * 2 } : null
  }
  if (tag === 'polygon' || tag === 'polyline') {
    const nums = (el.getAttribute('points') ?? '')
      .trim()
      .split(/[\s,]+/)
      .map(Number)
      .filter(Number.isFinite)
    if (nums.length >= 4) {
      const xs: number[] = []
      const ys: number[] = []
      for (let i = 0; i + 1 < nums.length; i += 2) {
        xs.push(nums[i])
        ys.push(nums[i + 1])
      }
      const w = Math.max(...xs) - Math.min(...xs)
      const h = Math.max(...ys) - Math.min(...ys)
      return w > 0 && h > 0 ? { x: Math.min(...xs), y: Math.min(...ys), w, h } : null
    }
  }
  for (const child of Array.from(el.children)) {
    const childBox = fallbackSvgElementBox(child)
    if (childBox) return childBox
  }
  return null
}

/** Bộ xem cấu hình: giữ màu, nhãn và cổng từ SVG. Không có thao tác đặt/khóa ghế. */
export function VenueMapView({
  svg,
  seatRuns,
  minimap = false,
  zonesOnly = false,
  focus,
  selectedSeat,
  selectedZones,
  zoneColors,
  zoneTitles,
  zoneLabels,
  zoneStatuses,
  tooltip,
  onZoneClick,
  onSeatClick,
  onGateClick,
  onOverview,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const cameraRef = useRef<HTMLDivElement | null>(null)
  const settleRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const lastDetailRef = useRef(-Infinity)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ distance: number; x: number; y: number; view: Box } | null>(null)
  const rootRef = useRef<SVGSVGElement | null>(null)
  const boundsRef = useRef<Box | null>(null)
  const overviewRef = useRef<Box | null>(null)
  const viewRef = useRef<Box | null>(null)
  const zonesRef = useRef(new Map<string, ZoneGeometry>())
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [revision, setRevision] = useState(0)
  const [zoom, setZoom] = useState(100)
  const [detailMode, setDetailMode] = useState(false)
  const [minimapView, setMinimapView] = useState<{ bounds: Box; view: Box } | null>(null)
  const [hover, setHover] = useState<{ code: string; x: number; y: number } | null>(null)
  const drag = useRef<{ x: number; y: number; view: Box } | null>(null)
  const suppressClick = useRef(false)
  const frame = useRef(0)
  const animRef = useRef(0)
  const wheelTargetRef = useRef<Box | null>(null)
  const wheelAnimatingRef = useRef(false)
  const focusedRef = useRef(focus)
  const prevFocusRef = useRef(focus)
  const skipFlyZoneRef = useRef<string | null>(null)
  const sizeRef = useRef(size)
  const callbacks = useRef({ onOverview, onZoneClick, onSeatClick, onGateClick })
  useLayoutEffect(() => {
    focusedRef.current = focus
    sizeRef.current = size
    callbacks.current = { onOverview, onZoneClick, onSeatClick, onGateClick }
  })

  const stopFly = useCallback(() => {
    if (animRef.current > 0) cancelAnimationFrame(animRef.current)
    animRef.current = 0
    wheelTargetRef.current = null
    wheelAnimatingRef.current = false
  }, [])

  const updateDetails = useCallback(() => {
    const root = rootRef.current,
      view = viewRef.current,
      overview = overviewRef.current,
      viewport = sizeRef.current
    if (!root || !view || !overview || viewport.width <= 0 || viewport.height <= 0) return
    const pixelsPerUnit = Math.min(viewport.width / view.w, viewport.height / view.h)
    const zoomRatio = view.w > 0 ? overview.w / view.w : 1
    let any = false
    const overscan = { x: view.x - view.w * 0.5, y: view.y - view.h * 0.5, w: view.w * 2, h: view.h * 2 }
    for (const [code, zone] of zonesRef.current) {
      const show =
        visibleBox(overscan, zone.box) &&
        (focusedRef.current === code || showVenueSeats(zone.visible, zone.seatSize * pixelsPerUnit))
      const fadeLabel = show || focusedRef.current === code || zoomRatio >= 1.85
      if (show !== zone.visible) {
        if (show && zone.pending.length) loadZoneSeats(zone)
        zone.seatLayers.forEach((layer) => layer.toggleAttribute('data-map-hidden', !show))
        zone.surface.toggleAttribute('data-map-detail', show)
        zone.visible = show
      }
      if (fadeLabel !== zone.labelFaded) {
        zone.label?.toggleAttribute('data-map-detail', fadeLabel)
        zone.dynamicLabel?.toggleAttribute('data-map-detail', fadeLabel)
        zone.labelFaded = fadeLabel
      }
      any ||= show && zone.seats.length > 0
    }
    setZoom(Math.round(zoomRatio * 100))
    setDetailMode(any)
    if (minimap) setMinimapView({ bounds: boundsRef.current ?? overview, view: { ...view } })
  }, [minimap])

  // The SVG keeps a stable viewBox. Only this wrapper moves in the frame loop.
  const renderView = useCallback(() => {
    const camera = cameraRef.current,
      view = viewRef.current,
      overview = overviewRef.current,
      viewport = sizeRef.current
    if (!camera || !view || !overview || viewport.width <= 0 || viewport.height <= 0) return
    camera.style.willChange = 'transform'
    transformMapCamera(camera, overview, view, viewport.width, viewport.height)
    const now = performance.now()
    if (now - lastDetailRef.current >= 80) {
      lastDetailRef.current = now
      updateDetails()
    }
    clearTimeout(settleRef.current)
    settleRef.current = setTimeout(() => {
      camera.style.willChange = 'auto'
      updateDetails()
    }, 120)
  }, [updateDetails])

  const flyTo = useCallback(
    (target: Box, duration = 260) => {
      stopFly()
      const from = viewRef.current
      const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
      if (
        !from ||
        reduce ||
        (Math.abs(from.x - target.x) < 0.5 &&
          Math.abs(from.y - target.y) < 0.5 &&
          Math.abs(from.w - target.w) < 0.5 &&
          Math.abs(from.h - target.h) < 0.5)
      ) {
        viewRef.current = target
        renderView()
        return
      }
      const start = performance.now()
      const tick = (now: number) => {
        animRef.current = 0
        const elapsed = now > start ? now - start : duration
        const t = Math.min(1, elapsed / duration)
        viewRef.current = interpolateZoom(from, target, easeInOut(t))
        renderView()
        if (t < 1) {
          animRef.current = -1
          const id = requestAnimationFrame(tick)
          if (animRef.current === -1) animRef.current = id
        } else {
          wheelTargetRef.current = null
        }
      }
      animRef.current = -1
      const id = requestAnimationFrame(tick)
      if (animRef.current === -1) animRef.current = id
    },
    [renderView, stopFly],
  )

  // Một vòng rAF cho cả lượt cuộn; các nấc mới chỉ cập nhật đích, không khởi động lại easing.
  const glideWheelTo = useCallback(
    (target: Box) => {
      if (wheelAnimatingRef.current) {
        wheelTargetRef.current = target
        return
      }
      stopFly()
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
        viewRef.current = target
        renderView()
        return
      }
      wheelTargetRef.current = target
      wheelAnimatingRef.current = true
      let previousTime = performance.now()
      const tick = (now: number) => {
        animRef.current = 0
        const current = viewRef.current,
          destination = wheelTargetRef.current
        if (!current || !destination) {
          wheelAnimatingRef.current = false
          return
        }
        const elapsed = now > previousTime ? Math.min(64, now - previousTime) : Number.POSITIVE_INFINITY
        previousTime = now
        const next = interpolateZoom(current, destination, 1 - Math.exp(-elapsed / 45))
        const settled =
          Math.abs(next.w - destination.w) < destination.w * 0.0004 &&
          Math.abs(next.x - destination.x) < destination.w * 0.0004 &&
          Math.abs(next.y - destination.y) < destination.h * 0.0004
        viewRef.current = settled ? destination : next
        renderView()
        if (settled) {
          wheelTargetRef.current = null
          wheelAnimatingRef.current = false
        } else {
          animRef.current = -1
          const id = requestAnimationFrame(tick)
          if (animRef.current === -1) animRef.current = id
        }
      }
      animRef.current = -1
      const id = requestAnimationFrame(tick)
      if (animRef.current === -1) animRef.current = id
    },
    [renderView, stopFly],
  )

  const schedule = useCallback(() => {
    if (frame.current) return
    frame.current = -1
    const id = requestAnimationFrame(() => {
      frame.current = 0
      renderView()
    })
    if (frame.current === -1) frame.current = id
  }, [renderView])

  useLayoutEffect(() => {
    const host = hostRef.current
    if (!host) return
    const activePointers = pointers.current
    const camera = document.createElement('div')
    camera.className = 'venue-map-camera'
    const split = seatRuns
      ? { svg, runs: seatRuns }
      : zonesOnly || svg.length >= LAZY_SEAT_MIN_LENGTH
        ? splitSeatRuns(svg, zonesOnly ? 'drop' : 'lazy')
        : null
    camera.innerHTML = split ? split.svg : svg
    host.replaceChildren(camera)
    cameraRef.current = camera
    lastDetailRef.current = -Infinity
    const root = host.querySelector('svg')
    rootRef.current = root
    zonesRef.current.clear()
    if (!root) return
    if (zonesOnly) root.querySelectorAll('[id^="SEAT__"]').forEach((seat) => seat.remove())
    root.removeAttribute('width')
    root.removeAttribute('height')
    root.setAttribute('preserveAspectRatio', 'xMidYMid meet')
    // Đo hình học thật, không lấy kích thước trắng BACKGROUND làm bounds sân.
    const background = root.querySelector<SVGElement>('[id="BACKGROUND"]')
    const originalDisplay = background?.style.display ?? ''
    if (background) background.style.display = 'none'
    let bounds = parseViewBox(root.getAttribute('viewBox'))
    try {
      const b = root.getBBox()
      if (b.width > 0 && b.height > 0) bounds = { x: b.x, y: b.y, w: b.width, h: b.height }
    } catch {
      /* SVG chưa đo được: dùng viewBox nguồn. */
    }
    if (background) background.style.display = originalDisplay
    boundsRef.current = bounds
    // Chuẩn hóa bbox qua ma trận, giữ đúng các nhóm có transform trong SVG Figma.
    function boxOf(el: SVGGraphicsElement): Box | null {
      try {
        const b = el.getBBox(),
          base = root!.getScreenCTM(),
          local = el.getScreenCTM()
        if (!base || !local || b.width <= 0 || b.height <= 0) return null
        const matrix = base.inverse().multiply(local)
        const points = [
          [b.x, b.y],
          [b.x + b.width, b.y],
          [b.x, b.y + b.height],
          [b.x + b.width, b.y + b.height],
        ].map(([x, y]) => new DOMPoint(x, y).matrixTransform(matrix))
        const xs = points.map((p) => p.x),
          ys = points.map((p) => p.y)
        return {
          x: Math.min(...xs),
          y: Math.min(...ys),
          w: Math.max(...xs) - Math.min(...xs),
          h: Math.max(...ys) - Math.min(...ys),
        }
      } catch {
        return null
      }
    }
    const labels = new Map<string, SVGGraphicsElement>()
    for (const el of Array.from(root.querySelectorAll<SVGGraphicsElement>('[id]'))) {
      const code = zoneCodeOfPart(el.id)
      if (code) {
        el.setAttribute('data-map-zone', code)
        if (el.id.startsWith('ZONE__')) {
          const b = boxOf(el) ?? fallbackSvgElementBox(el) ?? bounds
          if (b && !zonesRef.current.has(code))
            zonesRef.current.set(code, {
              box: b,
              seats: [],
              seatLayers: [],
              pending: [],
              seatSize: 0,
              visible: false,
              labelFaded: false,
              surface: el,
              label: labels.get(code),
            })
        } else if (el.id.startsWith('LABEL__')) {
          labels.set(code, el)
          const existing = zonesRef.current.get(code)
          if (existing) existing.label = el
        }
      }
    }
    // Tạo nhóm nhãn động để đảm bảo đúng 1 nhãn/khu kể cả với SVG chỉ có hình học hoặc có display_name tùy chỉnh.
    const dynamicGroup = root.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g')
    dynamicGroup.setAttribute('data-map-zone-labels', '')
    for (const [code, zone] of zonesRef.current) {
      const textEl = root.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'text')
      textEl.setAttribute('data-map-zone-label', code)
      textEl.setAttribute('x', String(zone.box.x + zone.box.w / 2))
      textEl.setAttribute('y', String(zone.box.y + zone.box.h / 2))
      textEl.setAttribute('text-anchor', 'middle')
      textEl.setAttribute('dominant-baseline', 'central')
      dynamicGroup.appendChild(textEl)
      zone.dynamicLabel = textEl
    }
    root.appendChild(dynamicGroup)
    // Cụm ghế tách sẵn: giữ ghế đầu để đo cỡ ghế, phần còn lại nạp khi zoom vào khu.
    for (const layer of Array.from(root.querySelectorAll<SVGGElement>(`g[class^="${SEAT_RUN_CLASS}"]`))) {
      const first = layer.firstElementChild as SVGGraphicsElement | null,
        code = (first && parseSeatId(first.id)?.zone) || '',
        markup = split?.runs[Number(layer.getAttribute('class')?.slice(SEAT_RUN_CLASS.length))] ?? '',
        zone = zonesRef.current.get(code)
      layer.removeAttribute('class')
      layer.setAttribute('data-map-seat-run', '')
      layer.setAttribute('data-map-seat-layer', code)
      // Thuộc tính data-* của ghế đầu không sống qua sanitizeSvg, đặt lại ở đây.
      first?.setAttribute('data-map-seat', '')
      first?.setAttribute('data-map-zone', code)
      if (!zone || !first) {
        // Ghế không thuộc khu nào: giữ hiện như đường dựng cũ.
        layer.insertAdjacentHTML('beforeend', seatMarkup(markup, code))
        continue
      }
      if (!zone.seatSize) {
        const b = boxOf(first)
        zone.seatSize = b ? Math.min(b.w, b.h) : 2
      }
      zone.seats.push(first)
      zone.seatLayers.push(layer)
      layer.setAttribute('data-map-hidden', '')
      if (markup) zone.pending.push({ layer, markup })
    }
    for (const el of Array.from(root.querySelectorAll<SVGGraphicsElement>('[id^="SEAT__"]'))) {
      if (el.parentElement?.hasAttribute('data-map-seat-run')) continue
      el.setAttribute('data-map-seat', '')
      const seat = parseSeatId(el.id),
        zone = seat && zonesRef.current.get(seat.zone)
      if (!zone) continue
      // Ghế không có fill/stroke trong file vẫn cần thấy được khi xem cấu hình.
      if (!el.getAttribute('fill') || el.getAttribute('fill') === 'none') {
        const paint = getComputedStyle(el)
        if (paint.fill === 'none' && paint.stroke === 'none') el.setAttribute('data-map-seat-fallback', '')
      }
      if (!zone.seatSize) {
        const b = boxOf(el)
        zone.seatSize = b ? Math.min(b.w, b.h) : 2
      }
      zone.seats.push(el)
    }
    // Chỉ gom các ghế liền nhau, giữ nguyên thứ tự vẽ, transform và cổng trong CONTENT.
    // Khi zoom, đổi visibility một nhóm thay vì sửa thuộc tính trên hàng trăm ghế của từng khu.
    for (const [code, zone] of zonesRef.current) {
      for (const seat of zone.seats) {
        const parent = seat.parentElement
        if (!parent || parent.hasAttribute('data-map-seat-run')) continue
        const previous = seat.previousElementSibling
        let layer: SVGGElement
        if (previous?.getAttribute('data-map-seat-layer') === code) {
          layer = previous as SVGGElement
        } else {
          layer = root.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g')
          layer.setAttribute('data-map-seat-layer', code)
          parent.insertBefore(layer, seat)
          zone.seatLayers.push(layer)
        }
        layer.appendChild(seat)
      }
      zone.seatLayers.forEach((layer) => layer.setAttribute('data-map-hidden', ''))
    }
    for (const el of Array.from(root.querySelectorAll<SVGGraphicsElement>('[id^="GATE__"], [id^="GATE_LABEL__"]'))) {
      if (parseMapGate(el)) el.setAttribute('data-map-gate', '')
    }
    viewRef.current = null
    overviewRef.current = null
    setRevision((v) => v + 1)
    return () => {
      stopFly()
      clearTimeout(settleRef.current)
      activePointers.clear()
      pinch.current = null
      cameraRef.current = null
      if (frame.current > 0) cancelAnimationFrame(frame.current)
      frame.current = 0
      rootRef.current = null
      host.replaceChildren()
    }
  }, [svg, seatRuns, stopFly, zonesOnly])

  useEffect(() => {
    const host = frameRef.current
    if (!host) return
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height }),
    )
    observer.observe(host)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    const bounds = boundsRef.current
    if (!bounds || size.width <= 0 || size.height <= 0) return
    const aspect = size.width / size.height
    const overview = fitView(bounds, aspect, 0.04)
    const previousOverview = overviewRef.current
    overviewRef.current = overview
    rootRef.current?.setAttribute('viewBox', boxToViewBox(overview))
    lastDetailRef.current = -Infinity
    if (!viewRef.current) {
      const f = focusedRef.current
      const zone = f && zonesRef.current.get(f)
      viewRef.current = zone ? fitVenueZone(zone.box, overview, aspect) : overview
      prevFocusRef.current = f
    } else {
      stopFly()
      viewRef.current = resizeVenueView(viewRef.current, previousOverview ?? overview, overview)
    }
    renderView()
  }, [size, revision, renderView, stopFly])

  useLayoutEffect(() => {
    const overview = overviewRef.current
    if (!overview || size.width <= 0 || size.height <= 0) return
    if (prevFocusRef.current === focus) return
    prevFocusRef.current = focus
    const skip = skipFlyZoneRef.current === focus
    skipFlyZoneRef.current = null
    if (skip) {
      updateDetails()
      return
    }
    const zone = focus && zonesRef.current.get(focus)
    flyTo(zone ? fitVenueZone(zone.box, overview, size.width / size.height) : overview)
  }, [focus, size, revision, flyTo, updateDetails])

  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return
    const mapSpan = boundsRef.current?.w ?? 800
    for (const [code, z] of zonesRef.current) {
      const color = zoneColors?.[code]
      if (color) {
        z.surface.style.setProperty('--zone-custom-fill', color.fill)
        z.surface.setAttribute('data-map-colored', '')
      } else {
        z.surface.style.removeProperty('--zone-custom-fill')
        z.surface.removeAttribute('data-map-colored')
      }
      const status = zoneStatuses?.[code]
      if (status) z.surface.setAttribute('data-map-status', status)
      else z.surface.removeAttribute('data-map-status')
      z.surface.toggleAttribute('data-map-active', code === focus)
      z.surface.toggleAttribute('data-map-picked', !!selectedZones?.has(code))

      // Hiển thị đúng một nhãn cho mỗi khu: ưu tiên zoneLabels (display_name → tên gốc → mã khu),
      // hoặc fallback sang mã khu khi SVG gốc chỉ có hình mà không có phần tử LABEL__.
      const customLabel = zoneLabels?.[code]?.trim()
      const useDynamic = Boolean(customLabel) || !z.label
      const resolvedLabel = customLabel || code
      if (z.label) {
        z.label.toggleAttribute('data-map-static-label-hidden', Boolean(customLabel))
      }
      if (z.dynamicLabel) {
        z.dynamicLabel.toggleAttribute('data-map-hidden', !useDynamic)
        if (useDynamic) {
          if (z.dynamicLabel.textContent !== resolvedLabel) {
            z.dynamicLabel.textContent = resolvedLabel
          }
          const fontSize = Math.max(
            7,
            Math.min(z.box.h * 0.28, (z.box.w * 0.88) / Math.max(2.5, resolvedLabel.length * 0.56), mapSpan * 0.025),
          )
          z.dynamicLabel.setAttribute('font-size', String(Math.round(fontSize * 10) / 10))
        }
      }

      if (!zonesOnly) continue
      const title = zoneTitles?.[code]
      for (const part of [z.surface, z.label]) {
        if (!part) continue
        const existing = part.querySelector('title[data-map-title]')
        if (!title) {
          existing?.remove()
          continue
        }
        const label = existing ?? document.createElementNS(part.namespaceURI, 'title')
        label.setAttribute('data-map-title', '')
        if (label.textContent !== title) label.textContent = title
        if (!existing) part.prepend(label)
      }
    }
    for (const el of Array.from(root.querySelectorAll('[data-map-selected]'))) el.removeAttribute('data-map-selected')
    if (selectedSeat) {
      const seatZone = zonesRef.current.get(parseSeatId(selectedSeat)?.zone ?? '')
      if (seatZone?.pending.length) loadZoneSeats(seatZone)
      const esc =
        typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
          ? CSS.escape(selectedSeat)
          : selectedSeat.replace(/["\\]/g, '\\$&')
      root.querySelector(`[id="${esc}"]`)?.setAttribute('data-map-selected', '')
    }
  }, [focus, selectedSeat, selectedZones, zoneColors, zoneTitles, zoneLabels, zoneStatuses, zonesOnly, revision])

  const changeZoom = useCallback(
    (factor: number, point?: { x: number; y: number }, smooth = true) => {
      skipFlyZoneRef.current = null
      const current = viewRef.current,
        overview = overviewRef.current
      if (!current || !overview) return
      // Cộng các nấc đang lăn vào đích để không mất thao tác khi animation chưa kết thúc.
      const view = smooth ? (wheelTargetRef.current ?? current) : current
      const anchor = point
        ? {
            x: view.x + ((point.x - current.x) / current.w) * view.w,
            y: view.y + ((point.y - current.y) / current.h) * view.h,
          }
        : { x: view.x + view.w / 2, y: view.y + view.h / 2 }
      const next = zoomVenueView(view, factor, anchor, overview)
      // Thu nhỏ về tổng quan phải rời focus, nếu không khu đó vẫn hiện ghế.
      if (overview.w / next.w < 1.5 && focusedRef.current) {
        focusedRef.current = undefined
        prevFocusRef.current = undefined
        callbacks.current.onOverview?.()
      }
      if (smooth) {
        glideWheelTo(next)
      } else {
        stopFly()
        viewRef.current = next
        schedule()
      }
    },
    [glideWheelTo, schedule, stopFly],
  )

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const wheel = (e: WheelEvent) => {
      const current = viewRef.current
      const viewport = sizeRef.current
      if (!current || viewport.width <= 0 || viewport.height <= 0) return
      e.preventDefault()
      const rect = frameRef.current!.getBoundingClientRect()
      const point = {
        x: current.x + ((e.clientX - rect.left) / viewport.width) * current.w,
        y: current.y + ((e.clientY - rect.top) / viewport.height) * current.h,
      }
      changeZoom(wheelZoomFactor(e.deltaY, e.deltaMode, viewport.height), point, true)
    }
    host.addEventListener('wheel', wheel, { passive: false })
    return () => host.removeEventListener('wheel', wheel)
  }, [changeZoom])

  function fit() {
    focusedRef.current = undefined
    prevFocusRef.current = undefined
    skipFlyZoneRef.current = null
    callbacks.current.onOverview?.()
    if (overviewRef.current) flyTo(overviewRef.current)
  }
  return (
    <div ref={frameRef} className="venue-map-frame">
      {!zonesOnly && (
        <div className="venue-map-mode" aria-live="polite">
          {detailMode ? 'Chi tiết ghế' : 'Tổng quan khu'}
        </div>
      )}
      {/* Vùng bản đồ có điều khiển bàn phím riêng và bảng khu tương đương ở bên cạnh. */}
      {/* oxlint-disable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex */}
      <div
        ref={hostRef}
        className="venue-source-map"
        role="application"
        tabIndex={0}
        aria-label="Sơ đồ cấu hình sân. Lăn chuột hoặc phím cộng trừ để zoom, phím mũi tên để di chuyển, phím 0 về toàn cảnh."
        onKeyDown={(e) => {
          const view = viewRef.current,
            overview = overviewRef.current
          if (!view || !overview) return
          if (['+', '=', '-', '0', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key))
            e.preventDefault()
          if (e.key === '0') fit()
          else if (e.key === '+' || e.key === '=') changeZoom(1.5)
          else if (e.key === '-') changeZoom(1 / 1.5)
          else if (e.key.startsWith('Arrow')) {
            stopFly()
            const d = view.w * 0.12
            viewRef.current = panView(
              view,
              e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0,
              e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0,
              overview,
            )
            schedule()
          }
        }}
        onPointerDown={(e) => {
          if (e.button !== 0 || !viewRef.current) return
          stopFly()
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          if (pointers.current.size === 2) {
            const [a, b] = [...pointers.current.values()]
            pinch.current = {
              distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
              x: (a.x + b.x) / 2,
              y: (a.y + b.y) / 2,
              view: { ...viewRef.current },
            }
            suppressClick.current = true
            drag.current = null
          }
          if (pinch.current) {
            for (const id of pointers.current.keys()) {
              try {
                e.currentTarget.setPointerCapture(id)
              } catch {
                /* Pointer already released. */
              }
            }
            return
          }
          suppressClick.current = false
          drag.current = { x: e.clientX, y: e.clientY, view: { ...viewRef.current } }
          // Delay capture until dragging so a tap keeps its original seat/gate target.
        }}
        onPointerMove={(e) => {
          if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          if (tooltip && !drag.current && !pinch.current) {
            const hoveredCode = (e.target as Element | null)
              ?.closest?.('[data-map-zone]')
              ?.getAttribute('data-map-zone')
            const rect = frameRef.current?.getBoundingClientRect()
            if (hoveredCode && rect) {
              setHover({ code: hoveredCode, x: e.clientX - rect.left, y: e.clientY - rect.top })
            } else {
              setHover(null)
            }
          }
          const gesture = pinch.current,
            overviewBox = overviewRef.current
          if (gesture && pointers.current.size === 2 && overviewBox) {
            const [a, b] = [...pointers.current.values()]
            const rect = frameRef.current!.getBoundingClientRect()
            const viewport = sizeRef.current
            if (!viewport.width || !viewport.height) return
            const anchor = {
              x: gesture.view.x + ((gesture.x - rect.left) / viewport.width) * gesture.view.w,
              y: gesture.view.y + ((gesture.y - rect.top) / viewport.height) * gesture.view.h,
            }
            const next = zoomVenueView(
              gesture.view,
              Math.hypot(a.x - b.x, a.y - b.y) / gesture.distance,
              anchor,
              overviewBox,
            )
            viewRef.current = panView(
              next,
              (-((a.x + b.x) / 2 - gesture.x) * next.w) / viewport.width,
              (-((a.y + b.y) / 2 - gesture.y) * next.h) / viewport.height,
              overviewBox,
            )
            schedule()
            return
          }
          const d = drag.current,
            root = rootRef.current,
            overview = overviewRef.current
          if (!d || !root || !overview) return
          if (!(e.buttons & 1)) {
            drag.current = null
            return
          }
          const dx = e.clientX - d.x,
            dy = e.clientY - d.y
          if (Math.hypot(dx, dy) < 5 && !suppressClick.current) return
          suppressClick.current = true
          try {
            e.currentTarget.setPointerCapture(e.pointerId)
          } catch {
            /* Pointer already released. */
          }
          const scale = Math.min(sizeRef.current.width / d.view.w, sizeRef.current.height / d.view.h)
          viewRef.current = panView(d.view, -dx / scale, -dy / scale, overview)
          schedule()
        }}
        onPointerUp={(e) => {
          pointers.current.delete(e.pointerId)
          pinch.current = null
          const remaining = [...pointers.current.values()][0]
          drag.current = remaining && viewRef.current ? { ...remaining, view: { ...viewRef.current } } : null
          if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
        }}
        onPointerCancel={(e) => {
          pointers.current.delete(e.pointerId)
          pinch.current = null
          drag.current = null
          suppressClick.current = true
        }}
        onLostPointerCapture={(e) => {
          if (!pointers.current.delete(e.pointerId)) return
          pinch.current = null
          drag.current = null
          suppressClick.current = true
        }}
        onPointerLeave={() => {
          if (!suppressClick.current) drag.current = null
          setHover(null)
        }}
        onDragStart={(e) => e.preventDefault()}
        onClick={(e) => {
          if (suppressClick.current) {
            suppressClick.current = false
            return
          }
          const target = e.target as Element
          const gate = target.closest('[data-map-gate]')
          if (gate && callbacks.current.onGateClick) {
            const selected = parseMapGate(gate)
            if (selected) callbacks.current.onGateClick(selected)
            return
          }
          const seat = target.closest('[data-map-seat]')
          if (seat && !seat.closest('[data-map-hidden]')) {
            const seatZone = parseSeatId(seat.id)?.zone
            skipFlyZoneRef.current = seatZone && seatZone !== focusedRef.current ? seatZone : null
            callbacks.current.onSeatClick?.(seat.id)
            return
          }
          const code = target.closest('[data-map-zone]')?.getAttribute('data-map-zone')
          if (code) {
            const z = zonesRef.current.get(code)
            const cur = viewRef.current
            const ov = overviewRef.current
            const sz = sizeRef.current
            const alreadyZoomed =
              !!z?.visible &&
              !!cur &&
              !!ov &&
              sz.width > 0 &&
              sz.height > 0 &&
              cur.w <= fitVenueZone(z.box, ov, sz.width / sz.height).w * 1.05
            skipFlyZoneRef.current = alreadyZoomed ? code : null
            callbacks.current.onZoneClick(code)
          }
        }}
      />
      {/* oxlint-enable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/no-noninteractive-tabindex */}
      {tooltip && hover && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-10 max-w-[240px] rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs text-ink shadow-float"
          style={{
            left: Math.max(8, Math.min(hover.x + 12, Math.max(8, size.width - 248))),
            top: Math.max(8, Math.min(hover.y + 12, Math.max(8, size.height - 72))),
          }}
        >
          {tooltip(hover.code)}
        </div>
      )}
      {minimap && minimapView && (
        <SeatMapMinimap
          svg={svg}
          bounds={minimapView.bounds}
          view={minimapView.view}
          onFit={fit}
          onNavigate={(point) => {
            const view = viewRef.current,
              overview = overviewRef.current
            if (!view || !overview) return
            stopFly()
            viewRef.current = panView({ ...view, x: point.x - view.w / 2, y: point.y - view.h / 2 }, 0, 0, overview)
            schedule()
          }}
        />
      )}
      <div className="venue-map-controls">
        <button type="button" onClick={fit} aria-label="Về toàn cảnh">
          <Maximize2 size={16} />
        </button>
        <button type="button" onClick={() => changeZoom(1 / 1.5)} aria-label="Thu nhỏ">
          <Minus size={16} />
        </button>
        <output aria-label="Mức zoom">{zoom}%</output>
        <button type="button" onClick={() => changeZoom(1.5)} aria-label="Phóng to">
          <Plus size={16} />
        </button>
      </div>
    </div>
  )
}
