import type { SeatLayoutZone } from '@/api/generated/model/seatLayoutZone'

/** API sơ đồ chưa trả khán đài/tầng thì lấy từ mã khu theo quy ước A-T2-Z01 (khán đài A, tầng 2), như agent. */
export function zoneStand(code: string, zone?: SeatLayoutZone) {
  return zone?.stand_code?.trim() || code.split('-')[0]
}

export function zoneLevel(code: string, zone?: SeatLayoutZone) {
  if (zone?.level !== undefined) return zone.level
  for (const segment of code.split('-').slice(1)) {
    const match = /^T(\d+)$/i.exec(segment)
    if (match) return Number(match[1])
  }
}
