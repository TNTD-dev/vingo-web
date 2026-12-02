import { queryOptions } from '@tanstack/react-query'

import { getVenueImport, previewVenueImport } from '@/api/generated/endpoints/venue-imports/venue-imports'
import { loadZoneOverviewSvg } from '@/seatmap/svgSource'

export function venuePreviewQuery(sessionId: string, revision: number) {
  return queryOptions({
    queryKey: ['copilot-venue-preview', sessionId, revision],
    staleTime: Infinity,
    queryFn: ({ signal }) => previewVenueImport(sessionId, { revision }, { signal }),
  })
}

export async function venueThumbnail(source: string) {
  const svg = await loadZoneOverviewSvg(source)
  if (!svg) return undefined
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`
}

export function completedVenueQuery(sessionId: string) {
  return queryOptions({
    queryKey: ['copilot-venue-import-result', sessionId],
    queryFn: ({ signal }) => getVenueImport(sessionId, { signal }),
    staleTime: Infinity,
  })
}

export function venueDiagramQuery(source?: string | null) {
  return {
    queryKey: ['copilot-zone-svg', source],
    queryFn: () => loadZoneOverviewSvg(source ?? ''),
    enabled: !!source,
    staleTime: Infinity,
    gcTime: 60_000,
  }
}
