import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { getAdminVenue } from '@/api/generated/endpoints/admin-catalog/admin-catalog'
import { getAdminLayoutTree } from '@/api/generated/endpoints/admin-workspace/admin-workspace'
import {
  getVenueImport,
  getVenueOverview,
  previewVenueImport,
} from '@/api/generated/endpoints/venue-imports/venue-imports'
import { suggestVenueLocations } from '@/api/generated/endpoints/venue-setup/venue-setup'
import { AuthContext, type AuthState } from '@/auth/auth-context'
import CopilotPage from '@/features/copilot/CopilotPage'
import { getAdminHistory, streamAdminChat, uploadAdminSvg, type AdminFrame } from '@/features/chat/adminChatTransport'
import type { ChatBlock } from '@/features/chat/chatApi'

vi.mock('@/realtime/useMeStream', () => ({
  useMeStream: (_onEvent: unknown, onReady: () => void) => useEffect(onReady, [onReady]),
}))
vi.mock('@/features/chat/adminChatTransport', async (original) => ({
  ...(await original<typeof import('@/features/chat/adminChatTransport')>()),
  getAdminHistory: vi.fn(),
  streamAdminChat: vi.fn(),
  uploadAdminSvg: vi.fn(),
}))
vi.mock('@/api/generated/endpoints/venue-setup/venue-setup', () => ({ suggestVenueLocations: vi.fn() }))
vi.mock('@/api/generated/endpoints/admin-catalog/admin-catalog', () => ({ getAdminVenue: vi.fn() }))
vi.mock('@/api/generated/endpoints/admin-workspace/admin-workspace', () => ({ getAdminLayoutTree: vi.fn() }))
vi.mock('@/api/generated/endpoints/venue-imports/venue-imports', () => ({
  previewVenueImport: vi.fn(),
  getVenueImport: vi.fn(),
  getVenueOverview: vi.fn(),
}))

const auth: AuthState = { status: 'ready', user: { id: 'admin' }, retry: vi.fn(), login: vi.fn(), logout: vi.fn() }
const zoneId = 'ZONE__A1-T1__SEATED'
const areaId = 'AREA__A1'
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
  <rect id="${zoneId}" x="0" y="0" width="50" height="60"/>
  <rect id="${areaId}" x="50" y="60" width="50" height="60"/>
</svg>`
const location = {
  label: '9 Trịnh Hoài Đức, Đống Đa',
  address: '9 Trịnh Hoài Đức, Đống Đa, Hà Nội',
  city: 'Hà Nội',
  district: 'Đống Đa',
  lat: 21.0293,
  lng: 105.8236,
}
const venueForm: ChatBlock = {
  id: 'form',
  type: 'VenueForm',
  payload: { prefill: { name: 'Hàng Đẫy', city: 'Hà Nội' }, upload_ids: ['upload-overview', 'upload-seats'] },
}
const invalidPreview: Omit<AdminFrame, 'turnId' | 'seq'> = {
  type: 'block',
  payload: {
    type: 'VenueImportPreview',
    session_id: 'session-a',
    revision: 2,
    valid: false,
    venue: { name: 'Hàng Đẫy' },
    layout_type: 'FOOTBALL',
    zones: [{ label: 'Khu A1', svg_id: zoneId, code: 'A1-T1', kind: 'SEATED', capacity: 12 }],
    files: [
      { role: 'OVERVIEW', name: 'overview.svg', status: 'VALIDATED' },
      {
        role: 'SEAT_LAYOUT',
        name: 'seats.svg',
        status: 'INVALID',
        issues: [{ layer_id: zoneId, message: 'Trùng mã khu A1' }],
      },
    ],
  },
}

function showCopilot(blocks: ChatBlock[], pendingId?: string) {
  vi.mocked(getAdminHistory).mockResolvedValue({
    messages: [{ id: 'existing', role: 'assistant', blocks }],
    pendingId,
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/admin/copilot?c=copilot-1']}>
          <CopilotPage />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

function replyWith(...frames: Omit<AdminFrame, 'turnId' | 'seq'>[]) {
  vi.mocked(streamAdminChat).mockImplementationOnce(async (_url, _body, onFrame) => {
    frames.forEach((frame, seq) => onFrame({ ...frame, turnId: 'live-turn', seq }))
    onFrame({ turnId: 'live-turn', seq: frames.length, type: 'turn.completed', payload: {} })
  })
}

async function chooseAddress(user: ReturnType<typeof userEvent.setup>) {
  const form = await screen.findByRole('region', { name: 'Tạo sân' })
  const search = within(form)
  await user.type(search.getByRole('textbox', { name: 'Tìm địa điểm' }), 'Trịnh')
  await user.click(await search.findByRole('button', { name: location.label }))
  return search
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('VITE_USE_MOCK', 'false')
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  localStorage.clear()
  vi.mocked(getAdminVenue).mockImplementation(async (venueId) => ({
    id: venueId,
    name: 'Hàng Đẫy',
    address: location.address,
  }))
  vi.mocked(getAdminLayoutTree).mockImplementation(async (venueId, params) => ({
    venue_id: venueId,
    layout_type: params.layout_type,
    data: [
      {
        id: 'layout-draft',
        name: 'Sân chính',
        version: 2,
        status: 'DRAFT',
        overview_id: 'overview-id',
        zones: [
          { id: 'zone-1', code: 'A1', name: 'Khu A1', kind: 'SEATED', capacity: 12, overview_area_id: 'area-id' },
        ],
      },
    ],
  }))
  vi.mocked(getVenueOverview).mockResolvedValue({
    svg_content: svg,
    areas: [{ id: 'area-id', svg_id: areaId }],
    gates: [],
  })
  vi.mocked(previewVenueImport).mockResolvedValue({ detail_svg: svg, valid: false })
  vi.mocked(suggestVenueLocations).mockResolvedValue({ data: [location] })
  vi.mocked(uploadAdminSvg).mockResolvedValue('replaced-seats')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('hiện thẻ VENUES, mở đúng sân và bỏ nhãn ĐANG XEM khi đóng panel', async () => {
  const user = showCopilot([
    {
      type: 'AdminTable',
      payload: {
        kind: 'VENUES',
        columns: [
          'venue_id',
          'name',
          'city_name',
          'layout_count',
          'published_layout_count',
          'draft_layout_count',
          'city',
        ],
        rows: [['venue-42', 'SVĐ Hàng Đẫy', '', 3, 2, 1, 'Hà Nội']],
      },
    },
  ])
  const card = await screen.findByRole('button', { name: /SVĐ Hàng Đẫy/ })
  expect(card).toHaveTextContent('Hà Nội')
  expect(card).toHaveTextContent('3 sơ đồ · 2 đang bán · 1 nháp')
  await user.click(card)
  const panel = within(screen.getByRole('complementary', { name: 'Sân & sơ đồ' }))
  expect(await panel.findByText(location.address)).toBeInTheDocument()
  expect(getAdminLayoutTree).toHaveBeenCalledWith(
    'venue-42',
    expect.objectContaining({ layout_type: 'FOOTBALL' }),
    expect.anything(),
  )
  expect(getVenueOverview).toHaveBeenCalledWith('overview-id', expect.anything())
  expect(card).toHaveTextContent('ĐANG XEM')
  await user.click(panel.getByRole('button', { name: 'Đóng panel sân' }))
  expect(card).not.toHaveTextContent('ĐANG XEM')
})

it('chặn bước tải tệp khi chưa chọn địa điểm, tự điền địa chỉ rồi gửi draft và thứ tự tệp qua API chat', async () => {
  const user = showCopilot([venueForm])
  const useLocation = await screen.findByRole('button', { name: 'Dùng vị trí này' })
  expect(useLocation).toBeDisabled()
  expect(screen.queryByRole('button', { name: 'Xem trước sơ đồ' })).not.toBeInTheDocument()

  const form = await chooseAddress(user)
  expect(form.getByRole('textbox', { name: /Thành phố/ })).toHaveValue('Hà Nội')
  expect(form.getByRole('textbox', { name: 'Quận' })).toHaveValue('Đống Đa')
  expect(screen.getByRole('complementary', { name: 'Chọn vị trí sân' })).toBeInTheDocument()
  await user.click(useLocation)
  expect(form.getByText('Tệp đính kèm 1')).toBeInTheDocument()
  expect(form.getByText('Tệp đính kèm 2')).toBeInTheDocument()

  replyWith()
  await user.click(form.getByRole('button', { name: 'Xem trước sơ đồ' }))
  await waitFor(() =>
    expect(streamAdminChat).toHaveBeenCalledExactlyOnceWith(
      '/chat/conversations/copilot-1/messages',
      expect.objectContaining({
        command_id: expect.any(String),
        text: `Tạo sân Hàng Đẫy (${location.address}), sơ đồ Sân chính · Bóng đá`,
        upload_ids: ['upload-overview', 'upload-seats'],
        venue_draft: {
          name: 'Hàng Đẫy',
          address: location.address,
          city: 'Hà Nội',
          district: 'Đống Đa',
          lat: location.lat,
          lng: location.lng,
          layout_name: 'Sân chính',
          layout_type: 'FOOTBALL',
        },
      }),
      expect.any(Function),
      expect.any(AbortSignal),
    ),
  )
  expect(uploadAdminSvg).not.toHaveBeenCalled()
})

it('hiện lỗi theo đúng tệp, bấm lỗi chọn khu trong panel, thay tệp và gửi lại theo vị trí cũ', async () => {
  const user = showCopilot([venueForm])
  const form = await chooseAddress(user)
  await user.click(form.getByRole('button', { name: 'Dùng vị trí này' }))
  replyWith(invalidPreview)
  await user.click(form.getByRole('button', { name: 'Xem trước sơ đồ' }))

  const preview = within(await screen.findByRole('region', { name: 'Xem trước nhập sơ đồ' }))
  expect(preview.getByRole('heading', { name: 'seats.svg' })).toBeInTheDocument()
  expect(preview.getByText('Trùng mã khu A1')).toBeInTheDocument()
  expect(form.getByText('Trùng mã khu A1')).toBeInTheDocument()
  expect(form.getByText(zoneId)).toBeInTheDocument()
  expect(form.getByRole('button', { name: 'Xem trước sơ đồ' })).toBeDisabled()

  await user.click(screen.getByRole('button', { name: 'Đóng panel sân' }))
  await user.click(preview.getByRole('button', { name: /Xem trên sơ đồ/ }))
  const panel = within(screen.getByRole('complementary', { name: 'Xem trước sơ đồ' }))
  // Sơ đồ ghép nền + chỗ ngồi: khu lỗi được chọn và tô màu lỗi, thông báo hiện ở khung cảnh báo của panel.
  await waitFor(() => {
    const zone = panel.getByRole('application').querySelector('[data-map-zone="A1-T1"][data-map-active]')
    expect(zone).not.toBeNull()
    expect(zone).toHaveAttribute('data-map-colored')
  })
  expect(panel.getByText('Trùng mã khu A1')).toBeInTheDocument()

  const file = new File([svg], 'seats-fixed.svg', { type: 'image/svg+xml' })
  await user.upload(form.getByLabelText('SVG chỗ ngồi'), file)
  await waitFor(() => expect(form.getByRole('button', { name: 'Xem trước sơ đồ' })).toBeEnabled())
  replyWith()
  await user.click(form.getByRole('button', { name: 'Xem trước sơ đồ' }))
  expect(uploadAdminSvg).toHaveBeenCalledExactlyOnceWith(file)
  expect(streamAdminChat).toHaveBeenLastCalledWith(
    '/chat/conversations/copilot-1/messages',
    expect.objectContaining({ upload_ids: ['upload-overview', 'replaced-seats'] }),
    expect.any(Function),
    expect.any(AbortSignal),
  )
})

it('hiện thẻ xác nhận SEAT_LAYOUT, giữ API xác nhận cũ và mở đúng bản nháp sau khi lưu', async () => {
  vi.mocked(getVenueImport).mockResolvedValue({
    status: 'COMPLETED',
    draft_data: { layout_type: 'CONCERT' },
    result: { venue_id: 'new-venue', layout_id: 'layout-draft', overview_id: 'overview-id' },
  })
  const user = showCopilot(
    [
      {
        type: 'ConfirmAction',
        payload: {
          operation: 'SEAT_LAYOUT',
          action_id: 'approve-layout',
          version: 7,
          rows: [{ label: 'Tên sơ đồ', value: 'Sân chính' }],
          display: {
            session_id: 'session-a',
            revision: 2,
            venue_name: 'Hàng Đẫy',
            sellable_zones: 2,
            sellable_seats: 24,
            total_zones: 3,
          },
        },
      },
    ],
    'approve-layout',
  )
  const confirm = within(await screen.findByRole('region', { name: 'Cần bạn xác nhận' }))
  expect(await confirm.findByRole('img', { name: 'Sơ đồ thu nhỏ' })).toBeInTheDocument()
  expect(confirm.getByText('Sân chính')).toBeInTheDocument()
  expect(confirm.getByText('1 khu chưa thể bán vé.')).toBeInTheDocument()
  expect(streamAdminChat).not.toHaveBeenCalled()
  replyWith({
    type: 'block',
    payload: {
      type: 'ActionResult',
      operation: 'SEAT_LAYOUT',
      action_id: 'approve-layout',
      status: 'SUCCEEDED',
      message: 'Đã lưu nháp.',
    },
  })
  await act(async () => user.click(confirm.getByRole('button', { name: 'Đồng ý' })))
  expect(streamAdminChat).toHaveBeenCalledExactlyOnceWith(
    '/chat/actions/approve-layout/confirm',
    expect.objectContaining({ version: 7, command_id: expect.any(String) }),
    expect.any(Function),
    expect.any(AbortSignal),
  )
  expect(await screen.findByRole('link', { name: 'Mở trong Quản trị' })).toHaveAttribute(
    'href',
    '/admin/venues/new-venue?tab=layout&layout=layout-draft&type=CONCERT',
  )
  const panel = within(await screen.findByRole('complementary', { name: 'Sân & sơ đồ' }))
  expect(await panel.findByRole('button', { name: 'Sân chính · v2 · Nháp', pressed: true })).toBeInTheDocument()
  expect(panel.getByText(/Suất đang bán vẫn dùng bản cũ/)).toBeInTheDocument()
})
