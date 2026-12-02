import type { GetAvailability200ZonesItem, SeatMapZonesItemSeatsItem } from '@/api/generated/model'
import { DEFAULT_MAX_TICKETS, previewTotal, type PickedSeat } from '@/features/booking/seatSelection'
import { formatVnd } from '@/lib/money'
import { seatSvgId } from '@/seatmap/svg'

export function indexSeatPicks(
  code: string,
  zone: GetAvailability200ZonesItem,
  seats: SeatMapZonesItemSeatsItem[],
  selected?: ReadonlySet<string>,
) {
  const picks = new Map<string, PickedSeat>()
  if (!zone.zone_id) return picks
  for (const seat of seats) {
    if (
      !seat.seat_id ||
      (seat.status !== 'AVAILABLE' && !selected?.has(seat.seat_id)) ||
      !seat.row ||
      seat.number === undefined ||
      !zone.tier
    )
      continue
    const svgId = seatSvgId(code, seat.row, seat.number)
    picks.set(seat.seat_id, {
      seatId: seat.seat_id,
      zoneId: zone.zone_id,
      svgId,
      zoneCode: code,
      zoneName: zone.name ?? code,
      row: seat.row,
      number: seat.number,
      price: zone.tier.price,
      // Contract không còn khai báo pair_seat_id; chỉ đọc khi backend vẫn trả (giống trang mua vé).
      pairSeatId: 'pair_seat_id' in seat && typeof seat.pair_seat_id === 'string' ? seat.pair_seat_id : null,
    })
  }
  return picks
}

export function suggestedPicks(ids: string[], available: ReadonlyMap<string, PickedSeat>, max = DEFAULT_MAX_TICKETS) {
  return [...new Set(ids)].flatMap((id) => available.get(id) ?? []).slice(0, max)
}

export function pickedSeatLabel(seat: PickedSeat) {
  return `${seat.row}-${seat.number}`
}

export function seatMapTotal(picks: PickedSeat[]) {
  return previewTotal(picks, null)
}

export function seatMapCardLabel(labels: string[], total?: number) {
  if (!labels.length) return 'Chưa chọn ghế'
  return `Đã chọn ${labels.join(', ')}${total === undefined ? '' : ` · ${formatVnd(total)}`}`
}

export function seatSelectionMessage(labels: string[], zoneName?: string) {
  const zone = zoneName?.trim().replace(/^khu\s+/i, '')
  return `Mình chọn ${zone && zoneName !== 'Khu ghế' ? `khu ${zone}, ghế ` : ''}${labels.join(', ')}`
}
