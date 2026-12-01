import { setupServer } from 'msw/node'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { API_BASE } from '@/api/config'
import { adminCatalogHandlers } from './adminCatalog'
import { events, layouts } from './adminStore'

const server = setupServer(...adminCatalogHandlers)
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterAll(() => server.close())

it('lưu tắt và bật lại khu của sự kiện nháp trong dữ liệu demo', async () => {
  const event = events.find((item) => item.status === 'DRAFT')
  const layout = layouts.get(event?.showtimes?.[0]?.seat_layout_id ?? '')
  const zoneId = layout?.overview.zones[0]?.id
  if (!event?.id || !zoneId) throw new Error('Thiếu sự kiện nháp hoặc khu trong dữ liệu demo')

  const eventUrl = new URL(`${API_BASE}/admin/events/${event.id}`, location.href)
  const updateSales = (salesEnabled: boolean) =>
    fetch(`${eventUrl}/zones/sales`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ zone_ids: [zoneId], sales_enabled: salesEnabled }),
    })

  const disabled = await updateSales(false)
  expect(disabled.status).toBe(200)
  expect(await (await fetch(eventUrl)).json()).toMatchObject({ disabled_zone_ids: [zoneId] })

  const enabled = await updateSales(true)
  expect(enabled.status).toBe(200)
  expect(await (await fetch(eventUrl)).json()).toMatchObject({ disabled_zone_ids: [] })
})
