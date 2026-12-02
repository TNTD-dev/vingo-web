import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useGetSeatLayout } from '@/api/generated/endpoints/admin-catalog/admin-catalog'
import { venueMapQuery } from '@/features/copilot/venueMapSource'

export function useEventMap(id: string) {
  const client = useQueryClient()
  const layout = useGetSeatLayout(id, { query: { enabled: !!id } })
  const map = useQuery(venueMapQuery(client, layout.data ? id : undefined, layout.data?.overview_id ?? undefined))
  return {
    data: map.data,
    zones: layout.data?.zones,
    pending: layout.isPending || map.isPending,
    error: layout.isError || map.isError,
  }
}
