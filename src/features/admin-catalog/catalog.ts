import { useQuery } from '@tanstack/react-query'
import { listVenues, listSeatLayouts, getSeatLayoutSvg } from '@/api/generated/endpoints/admin-catalog/admin-catalog'
import { getVenueOverview } from '@/api/generated/endpoints/venue-imports/venue-imports'
import type { Venue, SeatLayout, LayoutType } from '@/api/generated/model'
import { sanitizeSvg } from '@/seatmap/svg'
import { splitSeatRuns } from './venueMapSeats'

export const categories = { FOOTBALL: 'Bóng đá', CONCERT: 'Âm nhạc' } as const
export const cities = { HCM: 'TP. Hồ Chí Minh', HN: 'Hà Nội', DN: 'Đà Nẵng' } as const
export { useEventDirectory } from '@/design/admin/data'

export function useVenueDirectory() {
  return useQuery({
    queryKey: ['admin-venue-directory'],
    queryFn: async () => {
      const result: Venue[] = [],
        seen = new Set<string>()
      let cursor: string | undefined
      do {
        const page = await listVenues({ limit: 100, cursor })
        result.push(...(page.data ?? []))
        cursor = page.next_cursor ?? undefined
        if (cursor && seen.has(cursor)) throw new Error('CURSOR_LOOP')
        if (cursor) seen.add(cursor)
      } while (cursor)
      return result
    },
  })
}
export function useLayoutDirectory(venueId: string, publishedType?: LayoutType) {
  return useQuery({
    queryKey: ['admin-layout-directory', venueId, publishedType],
    enabled: !!venueId,
    queryFn: async ({ signal }) => {
      const result: SeatLayout[] = [],
        seen = new Set<string>()
      let cursor: string | undefined
      do {
        const page = await listSeatLayouts(
          venueId,
          { limit: 100, cursor, ...(publishedType ? { layout_type: publishedType } : {}) },
          { signal },
        )
        result.push(...(page.data ?? []))
        cursor = page.next_cursor ?? undefined
        if (cursor && seen.has(cursor)) throw new Error('CURSOR_LOOP')
        if (cursor) seen.add(cursor)
      } while (cursor)
      return result
    },
  })
}
export function useLayoutSvg(layoutId: string) {
  return useQuery({
    queryKey: ['admin-layout-svg', layoutId],
    enabled: !!layoutId,
    // SVG theo id bản layout không đổi: không tải và làm sạch lại mỗi lần quay về tab Sơ đồ sân.
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    queryFn: async ({ signal }) => {
      // Mutator hiện trả văn bản cho SVG; tương thích cả khi mutator chuyển sang Blob đúng theo contract.
      const raw: unknown = await getSeatLayoutSvg(layoutId, { signal })
      const text = raw instanceof Blob ? await raw.text() : typeof raw === 'string' ? raw : ''
      const svg = sanitizeSvg(text)
      if (!svg) throw new Error('INVALID_LAYOUT_SVG')
      return svg
    },
  })
}
/**
 * SVG sơ đồ cho trang cấu hình sân: tách ghế khỏi chuỗi trước, chỉ sanitize phần khung (nhỏ).
 * `runs` chưa sanitize, `VenueMapView` làm sạch từng khu khi nạp. `raw` dùng để dò mã ghế.
 */
export function layoutMapSourceQuery(layoutId: string) {
  return {
    queryKey: ['admin-layout-map', layoutId],
    enabled: !!layoutId,
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      const raw: unknown = await getSeatLayoutSvg(layoutId, { signal })
      const text = raw instanceof Blob ? await raw.text() : typeof raw === 'string' ? raw : ''
      const { svg: skeleton, runs } = splitSeatRuns(text, 'lazy')
      const svg = sanitizeSvg(skeleton)
      if (!svg) throw new Error('INVALID_LAYOUT_SVG')
      return { svg, runs, raw: text }
    },
  }
}
export function venueOverviewQuery(overviewId: string | null | undefined) {
  return {
    queryKey: ['venue-overview', overviewId],
    queryFn: () => getVenueOverview(overviewId!),
    enabled: !!overviewId,
    // Nền theo id phiên bản không đổi.
    staleTime: Infinity,
    gcTime: 10 * 60_000,
  }
}
export function useLayoutMapSource(layoutId: string) {
  return useQuery(layoutMapSourceQuery(layoutId))
}
/** datetime-local nhập theo giờ Việt Nam, độc lập múi giờ máy người dùng. */
export function toUtc(value: string) {
  return value ? new Date(`${value.length === 16 ? `${value}:00` : value}+07:00`).toISOString() : undefined
}
export function localDateTime(value?: string) {
  return value ? new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0, 16) : ''
}

const weekdays = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']
/** Tách giờ Việt Nam của một mốc UTC: ngày, tháng, thứ, giờ phút. */
export function vnParts(iso?: string) {
  const local = localDateTime(iso)
  if (!local) return null
  const [date, time] = local.split('T'),
    [y, m, d] = date.split('-').map(Number)
  return {
    date,
    time,
    day: String(d).padStart(2, '0'),
    month: String(m).padStart(2, '0'),
    weekday: weekdays[new Date(Date.UTC(y, m - 1, d)).getUTCDay()],
  }
}
/** Giờ Việt Nam hiện tại dạng `YYYY-MM-DDTHH:mm`. */
export function nowLocal() {
  return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 16)
}
