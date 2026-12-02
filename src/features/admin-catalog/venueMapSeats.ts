import { parseSeatId } from '@/seatmap/svg'

/** SVG từ ngưỡng này mới tách ghế: bản đồ nhỏ giữ đường dựng cũ cho đơn giản. */
export const LAZY_SEAT_MIN_LENGTH = 200_000

const SEAT_TAG = /<(?:circle|rect|ellipse|path|polygon|use)\b[^>]*?\sid="(SEAT__[^"]+)"[^>]*\/>/g
const HAS_FILL = /\sfill="(?!none")[^"]+"/

export type SeatSplit = {
  /** SVG đã thay mỗi cụm ghế liền nhau bằng một nhóm giữ chỗ chứa đúng ghế đầu tiên. */
  svg: string
  /** Phần ghế còn lại của từng nhóm giữ chỗ (chỉ số trùng `data-map-seat-run`), chưa tạo node DOM. */
  runs: string[]
}

/**
 * Tách ghế khỏi chuỗi SVG trước khi trình duyệt parse: ghế chiếm gần hết dung lượng và số node,
 * nhưng chỉ cần khi người dùng zoom vào khu. Mỗi cụm ghế liền nhau cùng khu (đúng cách `VenueMapView` đã gom
 * nhóm) được thay bằng `<g data-map-seat-layer data-map-seat-run>` đặt đúng chỗ cũ, nên thứ tự vẽ và `transform` của
 * nhóm cha không đổi. Ghế không khớp mẫu (có phần tử con, không có fill, mã lạ) được giữ nguyên trong SVG.
 * `drop` bỏ hẳn ghế, dùng cho chế độ chỉ xem khu.
 */
export function splitSeatRuns(svg: string, mode: 'lazy' | 'drop'): SeatSplit {
  const runs: string[] = []
  let out = ''
  let emitted = 0
  let run: { zone: string; start: number; end: number; first: string; rest: string[] } | null = null

  const flush = () => {
    if (!run) return
    out += svg.slice(emitted, run.start)
    if (mode === 'lazy') {
      out += `<g data-map-seat-layer="${run.zone}" data-map-seat-run="${runs.length}">${run.first}</g>`
      runs.push(run.rest.join(''))
    }
    emitted = run.end
    run = null
  }

  for (const match of svg.matchAll(SEAT_TAG)) {
    const tag = match[0]
    const zone = parseSeatId(match[1])?.zone
    if (!zone || !HAS_FILL.test(tag)) {
      flush()
      continue
    }
    const start = match.index
    const marked = tag.replace(/^<(\w+)/, `<$1 data-map-seat="" data-map-zone="${zone}"`)
    if (run && run.zone === zone && /^\s*$/.test(svg.slice(run.end, start))) {
      run.rest.push(marked)
      run.end = start + tag.length
    } else {
      flush()
      run = { zone, start, end: start + tag.length, first: marked, rest: [] }
    }
  }
  flush()
  return { svg: out + svg.slice(emitted), runs }
}
