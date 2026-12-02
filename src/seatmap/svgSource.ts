import { getSeatmapSvg } from '@/api/generated/endpoints/search/search'

import { prepareSeatMapForDisplay } from './svg'

/**
 * Lấy SVG sơ đồ sân của một suất (getSeatmapSvg, public) và làm sạch trước khi vẽ.
 * Chế độ `npm run dev:mock` dùng sơ đồ mẫu vì mock sinh từ contract không trả SVG thật.
 */
export async function loadSeatLayoutSvg(showtimeId: string): Promise<string> {
  const raw =
    import.meta.env.VITE_USE_MOCK === 'true'
      ? (await import('@/mocks/seatmaps/thien-truong.svg?raw')).default
      : await (await getSeatmapSvg(showtimeId)).text()
  const clean = await prepareSeatMapForDisplay(raw)
  if (!clean) throw new Error('SEAT_LAYOUT_SVG_INVALID')
  return clean.svg
}

/** Sơ đồ mức khu có thể dùng cả SVG tổng quan và chi tiết; bỏ các lớp ghế khi vẽ. */
export async function loadZoneOverviewSvg(source: string): Promise<SVGSVGElement | undefined> {
  const map = await prepareSeatMapForDisplay(source)
  if (!map) return undefined
  const svg = map.overview.cloneNode(true) as SVGSVGElement
  if (!svg.hasAttribute('viewBox')) {
    const width = Number.parseFloat(svg.getAttribute('width') ?? '')
    const height = Number.parseFloat(svg.getAttribute('height') ?? '')
    if (width > 0 && height > 0) svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
  }
  return svg
}
