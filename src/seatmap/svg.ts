import type { Box } from './geometry'

/*
 * Xử lý SVG sơ đồ ghế theo quy ước v1 (Figma page 09 · Sơ đồ ghế):
 *   ZONE__<mã>-T<tầng>__SEATED | ZONE__<mã>-T<tầng>__STANDING__<sức chứa>   khu
 *   CONTENT__<mã>-T<tầng>                                                     ghế/lối đi/cổng của một khu
 *   SEAT__<mã>-T<tầng>__<hàng>__<số>                                          một ghế
 *   GATE__<...>__<số>                                                         cổng
 *   LABEL__<mã>-T<tầng>                                                       nhãn khu
 * Lớp trung tâm (PITCH, STAGE…) chỉ là nền, không tương tác.
 */

export type ZoneKind = 'SEATED' | 'STANDING'

export type ZoneRef = { code: string; kind: ZoneKind }

const ZONE_ID = /^ZONE__([A-Z0-9][A-Z0-9-]*)__(SEATED|STANDING)(?:__\d+)?$/
const ZONE_PART_ID = /^(?:ZONE|CONTENT|LABEL)__([A-Z0-9][A-Z0-9-]*)(?:__|$)/
const SEAT_ID = /^SEAT__([A-Z0-9][A-Z0-9-]*)__([A-Za-z0-9-]+)__(\d+)$/
const GATE_ID = /^GATE__(.+)__(\d+)$/

export function parseZoneId(id: string): ZoneRef | null {
  const m = ZONE_ID.exec(id)
  return m ? { code: m[1], kind: m[2] as ZoneKind } : null
}

/** Mã khu từ id của khu, nội dung hoặc nhãn: "LABEL__B3-T1" → "B3-T1". */
export function zoneCodeOfPart(id: string): string | null {
  return ZONE_PART_ID.exec(id)?.[1] ?? null
}

export function parseSeatId(id: string): { zone: string; row: string; number: number } | null {
  const m = SEAT_ID.exec(id)
  return m ? { zone: m[1], row: m[2], number: Number(m[3]) } : null
}

/** Ghế theo (khu, hàng, số) → id trong SVG. Số luôn 2 chữ số: ("B3-T1","A",1) → "SEAT__B3-T1__A__01". */
export function seatSvgId(zone: string, row: string, number: number): string {
  return `SEAT__${zone}__${row}__${String(number).padStart(2, '0')}`
}

/** Khu API gọi theo tên ("A1") hay mã đầy đủ ("A1-T1") đều khớp với mã trong SVG. */
export function sameZone(svgCode: string, apiName: string | undefined): boolean {
  if (!apiName) return false
  const strip = (s: string) =>
    s
      .replace(/^Khu\s+/i, '')
      .trim()
      .toUpperCase()
  const a = strip(apiName)
  return a === svgCode || a === svgCode.replace(/-T\d+$/, '')
}

export type SvgIndex = {
  zones: ZoneRef[]
  /** Số cổng gắn với từng khu (GATE__<mã>__NN trong CONTENT của khu đó). */
  gates: Record<string, string[]>
  rootId: string | undefined
}

// ---- Làm sạch SVG ----
// SVG do admin tải lên nên coi là dữ liệu không tin cậy: chỉ giữ phần tử và thuộc tính đồ hoạ cần để vẽ.

const ALLOWED_TAGS = new Set([
  'svg',
  'use',
  'g',
  'path',
  'circle',
  'rect',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'text',
  'tspan',
  'defs',
  'clipPath',
  'mask',
  'linearGradient',
  'radialGradient',
  'stop',
  'pattern',
  'title',
  'desc',
])

const ALLOWED_ATTRS = new Set([
  'id',
  'href',
  'xlink:href',
  'xmlns:xlink',
  'visibility',
  'display',
  'class',
  'd',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'width',
  'height',
  'points',
  'transform',
  'viewBox',
  'preserveAspectRatio',
  'xmlns',
  'fill',
  'fill-opacity',
  'fill-rule',
  'clip-rule',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'opacity',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientUnits',
  'gradientTransform',
  'patternUnits',
  'patternTransform',
  'maskUnits',
  'maskContentUnits',
  'clipPathUnits',
  'mask',
  'clip-path',
  'font-family',
  'font-size',
  'font-weight',
  'text-anchor',
  'letter-spacing',
  'overflow',
  'style',
])

/** Giá trị an toàn: không tham chiếu ra ngoài ("url(http…)", "javascript:", "expression("). */
function safeValue(value: string): boolean {
  const v = value.toLowerCase()
  if (v.includes('javascript:') || v.includes('expression(') || v.includes('@import')) return false
  if (!v.includes('url(')) return true
  for (const m of v.matchAll(/url\(\s*['"]?([^'")]*)/g)) if (!m[1].startsWith('#')) return false
  return true
}

function clean(el: Element): boolean {
  let changed = false
  for (let child = el.firstElementChild; child;) {
    const next = child.nextElementSibling
    if (ALLOWED_TAGS.has(child.tagName)) {
      if (clean(child)) changed = true
    } else {
      child.remove()
      changed = true
    }
    child = next
  }
  for (const name of el.getAttributeNames()) {
    const value = el.getAttribute(name)!
    if (
      !ALLOWED_ATTRS.has(name) ||
      !safeValue(value) ||
      ((name === 'href' || name === 'xlink:href') && !/^#[A-Za-z0-9_.:-]+$/.test(value))
    ) {
      el.removeAttribute(name)
      changed = true
    }
  }
  return changed
}

function parseSvgRoot(source: string) {
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
  const root = doc.documentElement
  if (!root || root.tagName !== 'svg') return null
  // DOMParser có thể giữ một phần cây khi lỗi XML xảy ra sau thẻ mở.
  if (doc.querySelector('parsererror')) return null
  return root
}

/** Trả SVG đã làm sạch (chuỗi) hoặc null nếu không phải SVG hợp lệ. */
export function sanitizeSvg(source: string): string | null {
  const root = parseSvgRoot(source)
  if (!root) return null
  clean(root)
  return new XMLSerializer().serializeToString(root)
}

const SVG_NS = 'http://www.w3.org/2000/svg'

export type PreparedSeatMap = {
  source: string
  svg: string
  overview: SVGSVGElement
  index: SvgIndex
  seatLayers: SVGGElement[]
  bounds?: Box
}

const preparedMaps: PreparedSeatMap[] = []
const MAX_PREPARED_MAPS = 2

const LARGE_MAP_SIZE = 500_000
const pendingMaps = new Map<string, Promise<PreparedSeatMap | undefined>>()

function cachedMap(source: string) {
  const index = preparedMaps.findIndex((map) => map.source === source || map.svg === source)
  if (index < 0) return undefined
  const [cached] = preparedMaps.splice(index, 1)
  preparedMaps.push(cached)
  return cached
}

export function prepareSeatMap(source: string): PreparedSeatMap | undefined {
  const cached = cachedMap(source)
  if (cached) return cached
  const steps = prepareMap(source)
  let step = steps.next()
  while (!step.done) step = steps.next()
  return step.value
}

/** Bản đồ lớn nhường luồng cho trình duyệt giữa các bước chuẩn bị. */
export function prepareSeatMapForDisplay(
  source: string,
): PreparedSeatMap | undefined | Promise<PreparedSeatMap | undefined> {
  const cached = cachedMap(source)
  if (cached || source.length < LARGE_MAP_SIZE) return cached ?? prepareSeatMap(source)
  const pending = pendingMaps.get(source)
  if (pending) return pending
  const promise = runPreparation(source).finally(() => pendingMaps.delete(source))
  pendingMaps.set(source, promise)
  return promise
}

async function runPreparation(source: string) {
  const scheduler = globalThis.scheduler
  const steps = prepareMap(source)
  let step = steps.next()
  while (!step.done) {
    if (scheduler?.yield) await scheduler.yield()
    else await new Promise<void>((resolve) => setTimeout(resolve, 0))
    step = steps.next()
  }
  return step.value
}

/** Tách ghế ra khỏi bản đồ tổng quan, giữ chỗ từng lớp để không đổi thứ tự vẽ hay transform. */
function* prepareMap(source: string): Generator<void, PreparedSeatMap | undefined> {
  const root = parseSvgRoot(source)
  if (!root) return undefined
  yield
  const changed = clean(root) || root.ownerDocument.childNodes.length !== 1
  const svg = changed ? new XMLSerializer().serializeToString(root) : source
  yield
  let overview = root as unknown as SVGSVGElement
  if (overview.namespaceURI !== SVG_NS) {
    // Một số bản đồ cũ thiếu xmlns. Dùng cách đọc SVG trong HTML như trước.
    const template = document.createElement('template')
    template.innerHTML = svg
    const root = template.content.querySelector('svg')
    if (!root) return undefined
    overview = root
  }
  const zones: ZoneRef[] = []
  const gates: Record<string, string[]> = {}
  for (const el of overview.querySelectorAll('[id^="ZONE__"], [id^="CONTENT__"], [id^="LABEL__"], [id^="GATE__"]')) {
    const code = zoneCodeOfPart(el.id)
    if (code) el.setAttribute('data-zone', code)
    const zone = parseZoneId(el.id)
    if (zone) {
      el.setAttribute('data-kind', zone.kind)
      zones.push(zone)
    }
    const gate = GATE_ID.exec(el.id)
    if (gate) {
      const owner = el.closest('[id^="CONTENT__"]')
      const zoneCode = owner && zoneCodeOfPart(owner.id)
      if (zoneCode) (gates[zoneCode] ??= []).push(String(Number(gate[2])))
    }
  }

  const seatLayers: SVGGElement[] = []
  for (const seat of overview.querySelectorAll('[id^="SEAT__"]')) {
    const code = parseSeatId(seat.id)?.zone ?? seat.closest('[data-zone]')?.getAttribute('data-zone')
    const parent = seat.parentNode
    if (!parent) continue
    if (!code) {
      seat.remove()
      continue
    }
    const previous = seat.previousElementSibling
    if (previous?.getAttribute('data-seat-zone') === code) {
      const index = Number(previous.getAttribute('data-seat-layer'))
      seatLayers[index].appendChild(seat)
      continue
    }
    const anchor = overview.ownerDocument.createElementNS(SVG_NS, 'g')
    anchor.setAttribute('data-seat-zone', code)
    anchor.setAttribute('data-seat-layer', String(seatLayers.length))
    anchor.setAttribute('data-seats-hidden', '')
    parent.replaceChild(anchor, seat)
    const layer = overview.ownerDocument.createElementNS(SVG_NS, 'g')
    layer.appendChild(seat)
    seatLayers.push(layer)
  }

  const rootId = overview.querySelector(':scope > g[id]')?.id
  const map = { source, svg, overview, seatLayers, index: { zones, gates, rootId } }
  preparedMaps.push(map)
  if (preparedMaps.length > MAX_PREPARED_MAPS) preparedMaps.shift()
  return map
}

/** Danh mục khu và cổng của một SVG đã làm sạch. */
export function indexSvg(svg: string): SvgIndex {
  return prepareSeatMap(svg)?.index ?? { zones: [], gates: {}, rootId: undefined }
}
