export type ZoneSaleStatus = 'on' | 'missing' | 'off'

export const ZONE_SALE_STATUS_LABELS: Record<ZoneSaleStatus, string> = {
  on: 'Bật bán',
  missing: 'Chưa có giá',
  off: 'Không bán',
}

/** Ưu tiên display_name, sau đó dùng tên gốc của khu (label) hoặc mã khu (code). */
export function resolveZoneName(zone: { code: string; label?: string | null }, displayName?: string | null): string {
  const custom = displayName?.trim()
  if (custom) return custom
  const label = zone.label?.trim()
  if (label) return label
  return zone.code
}

/** Định dạng tên đầy đủ kèm mã khu cho tooltip, danh sách và bước xem lại. */
export function formatZoneTitleWithCode(
  zone: { code: string; label?: string | null },
  displayName?: string | null,
): string {
  const name = resolveZoneName(zone, displayName)
  return name === zone.code ? `${name} (Mã: ${zone.code})` : `${name} (${zone.code})`
}
