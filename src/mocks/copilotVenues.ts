import { http, HttpResponse } from 'msw'

import { API_BASE } from '@/api/config'
import type { LocationSuggestion, VenueImportPreview, VenueImportSession, VenueOverview } from '@/api/generated/model'
import type { VenueDraft } from '@/blocks/venuePayloads'
import { layouts, makeLayout, venues } from '@/mocks/adminStore'

const root = `*${API_BASE}`
const sampleOverviewId = 'd2d89cab-fb94-4499-9b26-65e867fae7a0'
const sampleSeatId = 'd2d89cab-fb94-4499-9b26-65e867fae7a1'
const firstZone = 'ZONE__A1-T1__SEATED'
const exampleSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 220">
  <rect x="114" y="30" width="172" height="160" rx="10" fill="none" stroke="currentColor" />
  <rect id="${firstZone}" x="24" y="35" width="70" height="150" rx="8" />
  <rect id="ZONE__A2-T1__STANDING__120" x="306" y="35" width="70" height="150" rx="8" />
  <circle id="SEAT__A1-T1__A__01" cx="55" cy="65" r="4" />
  <path id="GATE__A1-T1__01" d="M10,100 h12 v20 h-12 z" />
  <text x="44" y="117">A1</text><text x="326" y="117">A2</text>
</svg>`
const uploads = new Map([
  [sampleOverviewId, 'hang-day-tong-quan.svg'],
  [sampleSeatId, 'hang-day-cho-ngoi-loi.svg'],
])
const sessions = new Map<string, { draft: VenueDraft; session: VenueImportSession; preview: VenueImportPreview }>()
const locations: LocationSuggestion[] = [
  {
    label: 'SVĐ Hàng Đẫy, 9 Trịnh Hoài Đức',
    address: '9 Trịnh Hoài Đức, Đống Đa, Hà Nội',
    city: 'Hà Nội',
    district: 'Đống Đa',
    lat: 21.0293,
    lng: 105.8236,
  },
  {
    label: 'Sân vận động Thống Nhất, 138 Đào Duy Từ',
    address: '138 Đào Duy Từ, Quận 10, TP. Hồ Chí Minh',
    city: 'TP. Hồ Chí Minh',
    district: 'Quận 10',
    lat: 10.7607,
    lng: 106.6631,
  },
]
const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replaceAll('đ', 'd')

export function mockVenueForm(uploadIds: string[], sample: boolean) {
  return {
    prefill: { name: 'SVĐ Hàng Đẫy', city: 'Hà Nội', layout_name: 'Sân chính', layout_type: 'FOOTBALL' },
    upload_ids: uploadIds.length ? uploadIds : sample ? [sampleOverviewId, sampleSeatId] : [],
  }
}

export function mockVenueRows() {
  return venues.map((venue) => {
    const versions = [...layouts.values()].filter(({ overview }) => overview.venue_id === venue.id)
    const published = versions.filter(({ overview }) => overview.id === '0193c400-0000-7000-8000-000000000001').length
    return [
      venue.id,
      venue.name,
      venue.city_name ?? venue.city,
      versions.length,
      published,
      versions.length - published,
    ]
  })
}

export function mockImportPreview(draft: VenueDraft, uploadIds: string[]) {
  const id = crypto.randomUUID()
  const invalid = uploadIds[1] === sampleSeatId || /loi|invalid/i.test(normalize(uploads.get(uploadIds[1]) ?? ''))
  const issues = invalid
    ? [{ reason: 'DUPLICATE_ZONE_ID', message: 'Mã khu A1 bị trùng trong tệp chỗ ngồi.', layer_id: firstZone }]
    : []
  const common = {
    session_id: id,
    revision: 1,
    valid: !invalid,
    zones: [
      {
        code: 'A1-T1',
        label: 'A1',
        kind: 'SEATED' as const,
        capacity: 1,
        seat_count: 1,
        svg_id: firstZone,
        bounds: { x: 24, y: 35, width: 70, height: 150 },
      },
      {
        code: 'A2-T1',
        label: 'A2',
        kind: 'STANDING' as const,
        capacity: 120,
        seat_count: 0,
        svg_id: 'ZONE__A2-T1__STANDING__120',
        bounds: { x: 306, y: 35, width: 70, height: 150 },
      },
    ],
    issues,
  }
  sessions.set(id, {
    draft,
    session: {
      id,
      revision: 1,
      status: 'DRAFT',
      draft_data: { venue: draft, layout_name: draft.layout_name, layout_type: draft.layout_type },
    },
    preview: { ...common, overview_svg: exampleSvg, detail_svg: exampleSvg },
  })
  return {
    ...common,
    venue: { name: draft.name, city: draft.city, address: draft.address, venue_id: null },
    layout_name: draft.layout_name,
    layout_type: draft.layout_type,
    gates_count: 1,
    summary: { zones: 2, seats: 1 },
    files: (['OVERVIEW', 'SEAT_LAYOUT'] as const).map((role, index) => ({
      role,
      name: uploads.get(uploadIds[index]) ?? `layout-${index + 1}.svg`,
      status: index === 1 && invalid ? 'INVALID' : 'VALIDATED',
      issues: index === 1 ? issues : [],
    })),
  }
}

export function mockCompleteVenue(sessionId: string) {
  const entry = sessions.get(sessionId)
  if (!entry?.preview.valid) return false
  if (entry.session.result) return true
  const venueId = crypto.randomUUID()
  const overviewId = crypto.randomUUID()
  const { name, address, city, district, lat, lng, layout_name, layout_type } = entry.draft
  const layout = makeLayout(venueId, layout_name, exampleSvg)
  Object.assign(layout.overview, { layout_type, overview_id: overviewId })
  venues.push({ id: venueId, name, address, city, district, lat, lng, layout_count: 1, draft_layout_count: 1 })
  entry.session.status = 'COMPLETED'
  entry.session.result = { venue_id: venueId, layout_id: layout.overview.id!, overview_id: overviewId }
  return true
}

export const copilotVenueHandlers = [
  http.post(`${root}/chat/uploads`, async ({ request }) => {
    const file = (await request.formData()).get('file')
    if (!(file instanceof File)) return HttpResponse.json({ code: 'INVALID_SEAT_LAYOUT' }, { status: 422 })
    const id = crypto.randomUUID()
    uploads.set(id, file.name)
    return HttpResponse.json({ upload_id: id }, { status: 201 })
  }),
  http.get(`${root}/admin/location-suggestions`, ({ request }) => {
    const q = normalize(new URL(request.url).searchParams.get('q') ?? '')
    return HttpResponse.json({
      data: locations.filter((entry) => normalize(entry.label + ' ' + entry.address).includes(q)),
    })
  }),
  http.get(`${root}/admin/location-reverse-geocode`, ({ request }) => {
    const params = new URL(request.url).searchParams
    const lat = Number(params.get('lat'))
    const lng = Number(params.get('lng'))
    const location = locations.reduce((a, b) =>
      Math.hypot(a.lat - lat, a.lng - lng) < Math.hypot(b.lat - lat, b.lng - lng) ? a : b,
    )
    return HttpResponse.json({ ...location, lat, lng })
  }),
  http.get(`${root}/admin/venues/:id`, ({ params }) => {
    const venue = venues.find((entry) => entry.id === params.id)
    return venue ? HttpResponse.json(venue) : undefined
  }),
  http.get(`${root}/admin/venues/:id/layout-tree`, ({ params, request }) => {
    const type = new URL(request.url).searchParams.get('layout_type')
    const data = [...layouts.values()]
      .filter(({ overview }) => overview.venue_id === params.id && overview.layout_type === type)
      .map(({ overview, zones }) => ({
        id: overview.id,
        name: overview.name,
        version: overview.version,
        status: overview.id === '0193c400-0000-7000-8000-000000000001' ? 'PUBLISHED' : 'DRAFT',
        overview_id: overview.overview_id ?? overview.id,
        zones: zones.map((zone) => ({
          id: zone.id,
          code: zone.code,
          name: zone.label ?? zone.code,
          kind: zone.kind,
          capacity: zone.capacity,
          overview_area_id: zone.overview_area_id ?? zone.id,
        })),
      }))
      .reverse()
    return HttpResponse.json({ venue_id: params.id, layout_type: type, data, next_cursor: null })
  }),
  http.get(`${root}/admin/venue-overviews/:id`, ({ params }) => {
    const fixture =
      layouts.get(String(params.id)) ?? [...layouts.values()].find(({ overview }) => overview.overview_id === params.id)
    if (!fixture || (fixture.overview.overview_id && fixture.svg !== exampleSvg)) return undefined
    const doc = new DOMParser().parseFromString(fixture.svg, 'image/svg+xml')
    const layers = [...doc.querySelectorAll('[id^="ZONE__"]')]
    const overview: VenueOverview = {
      id: String(params.id),
      venue_id: fixture.overview.venue_id,
      svg_content: fixture.svg,
      areas: fixture.zones.map((zone) => ({
        id: zone.id,
        code: zone.code,
        name: zone.label,
        svg_id: layers.find((node) => node.id.split('__')[1] === zone.code)?.id,
      })),
      gates: [...doc.querySelectorAll('[id^="GATE__"]')].map((node) => ({ svg_id: node.id })),
    }
    return HttpResponse.json(overview)
  }),
  http.get(`${root}/admin/venue-imports/:id`, ({ params }) => {
    const entry = sessions.get(String(params.id))
    return entry ? HttpResponse.json(entry.session) : undefined
  }),
  http.post(`${root}/admin/venue-imports/:id/preview`, async ({ params, request }) => {
    const entry = sessions.get(String(params.id))
    if (!entry) return undefined
    const body = (await request.json()) as { revision?: number }
    return body.revision === entry.preview.revision
      ? HttpResponse.json(entry.preview)
      : HttpResponse.json({ code: 'ACTION_STATE_INVALID' }, { status: 409 })
  }),
]
