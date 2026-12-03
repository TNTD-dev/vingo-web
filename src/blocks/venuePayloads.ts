import type { LayoutType, VenueInput } from '@/api/generated/model'
import { isRecord, num, recList, root, str } from '@/blocks/payloads'
import type { ChatBlock } from '@/features/chat/chatApi'

/** Khớp `VenueDraft` của Agent: `seat_map_types` là loại của từng sơ đồ ghế đính kèm (tối đa 3). */
export type VenueDraft = VenueInput & {
  layout_name: string
  layout_type: LayoutType
  seat_map_types?: LayoutType[]
}
export type VenueFileRole = 'OVERVIEW' | 'SEAT_LAYOUT'
export type VenueIssue = { message: string; layerId?: string; warning: boolean }
export type VenueZone = { code?: string; label?: string; kind?: string; capacity?: number; svgId?: string }

export const layoutType = (value: unknown): LayoutType | undefined =>
  value === 'FOOTBALL' || value === 'CONCERT' ? value : undefined
export const layoutTypeLabel = (type: LayoutType) => (type === 'FOOTBALL' ? 'Bóng đá' : 'Concert')
const record = (value: unknown) => (isRecord(value) ? value : {})

function readIssues(value: unknown, warning: boolean): VenueIssue[] {
  return recList(value).flatMap((issue) => {
    const message = str(issue.message) ?? str(issue.reason)
    if (!message) return []
    return [
      {
        message,
        layerId: str(issue.layer_id),
        warning: issue.severity === 'WARNING' || (warning && issue.severity !== 'ERROR'),
      },
    ]
  })
}

export function readPreview(block: ChatBlock) {
  const p = root(block)
  const venue = record(p.venue)
  const summary = record(p.summary)
  return {
    sessionId: str(p.session_id),
    revision: num(p.revision),
    valid: typeof p.valid === 'boolean' ? p.valid : undefined,
    name: str(venue.name),
    address: str(venue.address),
    city: str(venue.city),
    layoutName: str(p.layout_name),
    layoutType: layoutType(p.layout_type),
    zonesCount: num(summary.zones),
    seatsCount: num(summary.seats),
    gatesCount: num(p.gates_count),
    zones: recList(p.zones).map((zone): VenueZone => ({
      code: str(zone.code),
      label: str(zone.label),
      kind: str(zone.kind),
      capacity: num(zone.capacity),
      svgId: str(zone.svg_id),
    })),
    files: recList(p.files).flatMap((file) => {
      const role = file.role
      if (role !== 'OVERVIEW' && role !== 'SEAT_LAYOUT') return []
      return [
        {
          role: role as VenueFileRole,
          name: str(file.name),
          invalid: file.status === 'INVALID',
          issues: readIssues(file.issues, file.status !== 'INVALID' && p.valid === true),
        },
      ]
    }),
    issues: readIssues(p.issues, p.valid === true),
  }
}

export type VenuePreview = ReturnType<typeof readPreview>

export function previewIssues(preview: VenuePreview) {
  const issues = [...preview.issues, ...preview.files.flatMap((file) => file.issues)]
  const distinct = new Map<string, VenueIssue>()
  for (const issue of issues) {
    const key = JSON.stringify([issue.layerId, issue.message])
    if (!distinct.has(key) || !issue.warning) distinct.set(key, issue)
  }
  return [...distinct.values()]
}

export function seatLayoutDisplay(block: ChatBlock) {
  const p = root(block)
  const d = record(p.display)
  return {
    sessionId: str(d.session_id),
    revision: num(d.revision),
    venueName: str(d.venue_name),
    sellableZones: num(d.sellable_zones),
    sellableSeats: num(d.sellable_seats),
    totalZones: num(d.total_zones),
  }
}

export function savedVenue(block: ChatBlock) {
  const p = root(block)
  if (p.operation !== 'SEAT_LAYOUT' || p.status !== 'SUCCEEDED') return undefined
  const result = record(p.result)
  const venueId = str(result.venue_id) ?? str(p.venue_id)
  if (!venueId) return undefined
  return {
    venueId,
    layoutId: str(result.layout_id) ?? str(p.layout_id),
    name: str(result.venue_name) ?? str(p.venue_name),
    layoutType: layoutType(result.layout_type ?? p.layout_type),
  }
}
