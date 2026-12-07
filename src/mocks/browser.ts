import { getAdminAccountsMock } from '@/api/generated/endpoints/admin-accounts/admin-accounts.msw'
import { getVenueSetupMock } from '@/api/generated/endpoints/venue-setup/venue-setup.msw'
import { getAdminWorkspaceMock } from '@/api/generated/endpoints/admin-workspace/admin-workspace.msw'
import { http, passthrough } from 'msw'
import { setupWorker } from 'msw/browser'

import { getAdminCatalogMock } from '@/api/generated/endpoints/admin-catalog/admin-catalog.msw'
import { getAdminOperationsMock } from '@/api/generated/endpoints/admin-operations/admin-operations.msw'
import { getAdminReportsMock } from '@/api/generated/endpoints/admin-reports/admin-reports.msw'
import { getAuthMock } from '@/api/generated/endpoints/auth/auth.msw'
import { getBookingMock } from '@/api/generated/endpoints/booking/booking.msw'
import { getCheckInMock } from '@/api/generated/endpoints/check-in/check-in.msw'
import { getMeMock } from '@/api/generated/endpoints/me/me.msw'
import { getPaymentMock } from '@/api/generated/endpoints/payment/payment.msw'
import { getSearchMock } from '@/api/generated/endpoints/search/search.msw'
import { getTicketsMock } from '@/api/generated/endpoints/tickets/tickets.msw'

import { venueImportHandlers } from './venueImports'
import { adminCatalogHandlers } from './adminCatalog'
import { adminOperationsHandlers } from './adminOperations'
import { copilotVenueHandlers } from '@/mocks/copilotVenues'
import { copilotHandlers } from './copilot'
import { agentHandlers } from './agent'
import { attendeeHandlers } from './attendees'
import { authHandlers } from './auth'
import { eventDetailHandlers, eventHandlers } from './events'
import { orderHandlers } from './orders'
import { seatmapHandlers } from './seatmap'
import { meStreamHandler } from './sse'
import { ticketHandlers } from './tickets'

// Handler Orval sinh khớp mọi origin + path (vd. "*" + "/events", "*/tickets/:id") nên cũng bắt cả điều hướng SPA lẫn module Vite (/src/...).
// Chỉ giữ lại các request API (/api/*); mọi request tải trang hoặc tài nguyên tĩnh/module cho đi thẳng tới Vite.
const navigationPassthrough = http.all('*', ({ request }) => {
  const { pathname } = new URL(request.url)
  return request.mode === 'navigate' || !pathname.startsWith('/api/') ? passthrough() : undefined
})

/** Handler viết tay đứng trước để đè handler Orval sinh. */
export const worker = setupWorker(
  navigationPassthrough,
  meStreamHandler,
  ...authHandlers,
  ...attendeeHandlers,
  ...copilotVenueHandlers,
  ...venueImportHandlers,
  ...adminCatalogHandlers,
  ...adminOperationsHandlers,
  ...copilotHandlers,
  ...agentHandlers,
  ...eventHandlers,
  ...eventDetailHandlers,
  ...seatmapHandlers,
  ...orderHandlers,
  ...ticketHandlers,
  ...getAuthMock(),
  ...getMeMock(),
  ...getSearchMock(),
  ...getBookingMock(),
  ...getPaymentMock(),
  ...getTicketsMock(),
  ...getCheckInMock(),
  ...getAdminAccountsMock(),
  ...getAdminWorkspaceMock(),
  ...getVenueSetupMock(),
  ...getAdminCatalogMock(),
  ...getAdminOperationsMock(),
  ...getAdminReportsMock(),
)
