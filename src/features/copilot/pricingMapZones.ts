import { sameZone, zoneCodeOfPart } from '@/seatmap/svg'

/** SVG cũ có thể dùng mã đầy đủ A1-T1 trong khi API trả A1. Chỉ ghép khi không mơ hồ. */
export function pricingZoneForMap<T extends { code: string; svg_id?: string }>(code: string, zones: readonly T[]) {
  const exact = zones.find((zone) => zone.code === code)
  if (exact) return exact
  const explicit = zones.filter((zone) => zone.svg_id && zoneCodeOfPart(zone.svg_id) === code)
  if (explicit.length === 1) return explicit[0]
  const matches = zones.filter((zone) => sameZone(code, zone.code))
  return matches.length === 1 ? matches[0] : undefined
}
