import { queryOptions, type QueryClient } from '@tanstack/react-query'

import { getSeatLayoutSvg } from '@/api/generated/endpoints/admin-catalog/admin-catalog'
import { getAdminLayoutTree } from '@/api/generated/endpoints/admin-workspace/admin-workspace'
import { getVenueOverview } from '@/api/generated/endpoints/venue-imports/venue-imports'
import type { AdminLayoutTreeVersion, LayoutType, VenueOverview } from '@/api/generated/model'
import { mergeLayers } from '@/features/admin-catalog/LayoutPreview'
import { parseSeatId, sanitizeSvg } from '@/seatmap/svg'

/**
 * Dựng sơ đồ cho panel sân của Copilot: nền tổng quan + SVG chi tiết của một phiên bản.
 *
 * SVG chi tiết sân bóng ~4 MB, ~40 nghìn ghế. `mergeLayers` của trang Quản trị parse, đổi tên id trên
 * toàn bộ phần tử, serialize rồi sanitize lại cả bản ghép (~0,5 s). Ở đây chỉ đổi tên id của nền (nhỏ),
 * rồi nối phần thân SVG chi tiết đã sanitize vào bằng chuỗi. Ca lạ (viewBox khác, trùng id nghiệp vụ) dùng lại
 * `mergeLayers` để giữ đúng hành vi.
 */

const SEMANTIC_ID = /^(?:ZONE|LABEL|CONTENT|SEAT|GATE|GATE_LABEL|AREA)__|^BACKGROUND$/
const ROOT_OPEN = /<svg\b[^>]*>/
const SKIPPED_ROOT_ATTRS = new Set(['viewBox', 'width', 'height', 'x', 'y', 'preserveAspectRatio'])

type SplitSvg = { root: Element; body: string }

/** Tách thẻ mở `<svg>` và phần thân từ chuỗi do XMLSerializer sinh (giá trị thuộc tính đã escape `<`, `>`). */
function split(svg: string): SplitSvg | undefined {
  const open = ROOT_OPEN.exec(svg)
  const end = svg.lastIndexOf('</svg>')
  if (!open || end < open.index + open[0].length) return
  const root = new DOMParser().parseFromString(`${open[0]}</svg>`, 'image/svg+xml').documentElement
  if (root.localName !== 'svg') return
  return { root, body: svg.slice(open.index + open[0].length, end) }
}

const escapeAttr = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Đổi id không nghiệp vụ của nền sang tên riêng để không đụng `defs`/`clipPath` của SVG chi tiết. */
function namespaceOverview(overview: string, prefix: string) {
  const doc = new DOMParser().parseFromString(overview, 'image/svg+xml')
  const root = doc.documentElement
  if (root.localName !== 'svg' || doc.querySelector('parsererror')) return
  const elements = [root, ...Array.from(root.querySelectorAll('*'))]
  const names = new Map<string, string>()
  const business = new Set<string>()
  for (const element of elements) {
    if (!element.id) continue
    if (SEMANTIC_ID.test(element.id)) {
      business.add(element.id)
      continue
    }
    const renamed = `${prefix}-${element.id}`
    names.set(element.id, renamed)
    element.id = renamed
  }
  if (names.size)
    for (const element of elements)
      for (const attr of Array.from(element.attributes)) {
        const value = attr.value.replace(/url\(\s*(['"]?)#([^)'"]+)\1\s*\)/g, (match, _quote, id: string) => {
          const renamed = names.get(id.trim())
          return renamed ? `url(#${renamed})` : match
        })
        const target = attr.localName === 'href' && value.startsWith('#') ? names.get(value.slice(1)) : undefined
        if (target || value !== attr.value) attr.value = target ? `#${target}` : value
      }
  return { svg: new XMLSerializer().serializeToString(root), business }
}

/** Ghép nền (chưa sanitize) với SVG chi tiết đã sanitize. Trả bản ghép dùng được cho VenueMapView. */
export function mergeVenueSvg(overviewSource: string, detail: string, prefix: string): string | undefined {
  const overview = sanitizeSvg(overviewSource)
  if (!overview) return detail
  const fallback = () => {
    const merged = mergeLayers(overview, [detail], prefix)
    return merged.svg && !merged.skipped ? merged.svg : detail
  }
  const base = namespaceOverview(overview, `${prefix}-0`)
  const top = base && split(base.svg)
  const layer = split(detail)
  if (!base || !top || !layer) return fallback()
  if (top.root.getAttribute('viewBox')?.trim() !== layer.root.getAttribute('viewBox')?.trim()) return fallback()
  for (const match of layer.body.matchAll(/\sid="([^"]+)"/g))
    if (base.business.has(match[1]) && SEMANTIC_ID.test(match[1])) return fallback()
  const attrs = Array.from(layer.root.attributes)
    .filter((attr) => !SKIPPED_ROOT_ATTRS.has(attr.name) && !attr.name.startsWith('xmlns'))
    .map((attr) => ` ${attr.name}="${escapeAttr(attr.value)}"`)
    .join('')
  const open = ROOT_OPEN.exec(base.svg)!
  return `${base.svg.slice(0, open.index + open[0].length)}${top.body}<g${attrs}>${layer.body}</g></svg>`
}

/** Số ghế theo mã khu, đọc thẳng id `SEAT__` trong chuỗi (khu ngồi không lưu capacity). */
export function countSeats(detail: string): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const match of detail.matchAll(/\sid="(SEAT__[^"]+)"/g)) {
    const seat = parseSeatId(match[1])
    if (seat) counts[seat.zone] = (counts[seat.zone] ?? 0) + 1
  }
  return counts
}

export function countGates(svg: string) {
  return new Set(Array.from(svg.matchAll(/\sid="(GATE__[^"]+)"/g), (match) => match[1])).size
}

export const overviewQuery = (overviewId: string | undefined) =>
  queryOptions({
    queryKey: ['copilot-venue-overview', overviewId],
    queryFn: ({ signal }) => getVenueOverview(overviewId ?? '', { signal }),
    enabled: !!overviewId,
    // Nền theo id không đổi nội dung.
    staleTime: Infinity,
  })

export type VenueMapSource = { svg: string; seatCounts: Record<string, number>; gateCount: number }

/** Sơ đồ đã ghép + số ghế/cổng của một phiên bản. Phiên bản không đổi SVG, nên giữ cache cả phiên. */
export const venueMapQuery = (client: QueryClient, versionId: string | undefined, overviewId: string | undefined) =>
  queryOptions({
    queryKey: ['copilot-venue-map', versionId, overviewId],
    enabled: !!versionId,
    staleTime: Infinity,
    gcTime: 30 * 60 * 1000,
    queryFn: async ({ signal }): Promise<VenueMapSource | null> => {
      const [raw, overview] = await Promise.all([
        getSeatLayoutSvg(versionId ?? '', { signal }) as Promise<unknown>,
        overviewId
          ? client.fetchQuery(overviewQuery(overviewId))
          : Promise.resolve(undefined as VenueOverview | undefined),
      ])
      const text = raw instanceof Blob ? await raw.text() : typeof raw === 'string' ? raw : ''
      const detail = sanitizeSvg(text)
      const overviewSvg = overview?.svg_content
      if (!detail) {
        const fallback = overviewSvg ? sanitizeSvg(overviewSvg) : null
        return fallback ? { svg: fallback, seatCounts: {}, gateCount: countGates(fallback) } : null
      }
      const svg = overviewSvg ? (mergeVenueSvg(overviewSvg, detail, `copilot-${versionId}`) ?? detail) : detail
      return { svg, seatCounts: countSeats(detail), gateCount: countGates(svg) }
    },
  })

export async function loadVersions(venueId: string, type: LayoutType, signal?: AbortSignal) {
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

export const layoutTreeQuery = (venueId: string, type: LayoutType, savedLayoutId?: string) =>
  queryOptions({
    queryKey: ['copilot-layout-tree', venueId, type, savedLayoutId],
    queryFn: ({ signal }) => loadVersions(venueId, type, signal),
    staleTime: 60 * 1000,
  })

/** Tải trước cây sơ đồ và sơ đồ phiên bản đầu khi admin sắp bấm vào thẻ sân. */
export function prefetchVenue(client: QueryClient, venueId: string) {
  for (const type of ['FOOTBALL', 'CONCERT'] as const) void client.prefetchQuery(layoutTreeQuery(venueId, type))
}
