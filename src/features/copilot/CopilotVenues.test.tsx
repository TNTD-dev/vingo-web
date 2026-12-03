import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import {
  getAdminVenue,
  getSeatLayoutSvg,
  useGetAdminEvent,
  useGetSeatLayout,
} from '@/api/generated/endpoints/admin-catalog/admin-catalog'
import { getAdminLayoutTree } from '@/api/generated/endpoints/admin-workspace/admin-workspace'
import {
  getVenueImport,
  getVenueOverview,
  previewVenueImport,
} from '@/api/generated/endpoints/venue-imports/venue-imports'
import { suggestVenueLocations } from '@/api/generated/endpoints/venue-setup/venue-setup'
import { API_BASE } from '@/api/config'
import { AuthContext, type AuthState } from '@/auth/auth-context'
import CopilotPage from '@/features/copilot/CopilotPage'
import {
  getAdminHistory,
  streamAdminChat,
  uploadAdminSvg,
  rejectAdminAction,
  type AdminFrame,
} from '@/features/chat/adminChatTransport'
import type { ChatBlock } from '@/features/chat/chatApi'

vi.mock('@/realtime/useMeStream', () => ({
  useMeStream: (_onEvent: unknown, onReady: () => void) => useEffect(onReady, [onReady]),
}))
vi.mock('@/features/chat/adminChatTransport', async (original) => ({
  ...(await original<typeof import('@/features/chat/adminChatTransport')>()),
  getAdminHistory: vi.fn(),
  streamAdminChat: vi.fn(),
  uploadAdminSvg: vi.fn(),
  rejectAdminAction: vi.fn(),
}))
vi.mock('@/api/generated/endpoints/venue-setup/venue-setup', () => ({ suggestVenueLocations: vi.fn() }))
vi.mock('@/api/generated/endpoints/admin-catalog/admin-catalog', () => ({
  getAdminVenue: vi.fn(),
  getGetAdminEventQueryKey: (id: string) => ['event', id],
  useGetAdminEvent: vi.fn(() => ({})),
  useGetSeatLayout: vi.fn(() => ({})),
  getSeatLayoutSvg: vi.fn(async () => ''),
}))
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
    const turnId = crypto.randomUUID()
    frames.forEach((frame, seq) => onFrame({ ...frame, turnId, seq }))
    onFrame({ turnId, seq: frames.length, type: 'turn.completed', payload: {} })
  })
}

async function chooseAddress(user: ReturnType<typeof userEvent.setup>) {
  const form = await screen.findByRole('region', { name: 'Tạo sân' })
  const search = within(form)
  await user.type(search.getByRole('textbox', { name: 'Tìm địa chỉ sân' }), 'Trịnh')
  await user.click(await search.findByRole('button', { name: location.label }))
  return search
}

// jsdom không có URL.createObjectURL; form sự kiện dùng nó để vẽ sơ đồ thành ảnh.
const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:venue-map')

beforeEach(() => {
  vi.resetAllMocks()
  createObjectURL.mockImplementation(() => 'blob:venue-map')
  URL.createObjectURL = createObjectURL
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

it('chọn địa điểm, tự điền toạ độ và tự kiểm tra khi đủ hai tệp theo đúng thứ tự', async () => {
  const user = showCopilot([venueForm])
  expect(await screen.findByRole('textbox', { name: 'Tên sân' })).toHaveValue('Hàng Đẫy')
  expect(screen.queryByLabelText('SVG nền sân (venue_map)')).not.toBeInTheDocument()
  const form = await chooseAddress(user)
  expect(form.getByRole('textbox', { name: /Thành phố/ })).toHaveValue('Hà Nội')
  expect(form.getByText(String(location.lat))).toBeInTheDocument()
  expect(form.getByText(String(location.lng))).toBeInTheDocument()
  await user.click(form.getByRole('button', { name: 'Xác nhận địa điểm' }))
  const overview = new File([svg], 'overview.svg', { type: 'image/svg+xml' })
  const seats = new File([svg], 'football.svg', { type: 'image/svg+xml' })
  vi.mocked(uploadAdminSvg).mockImplementation(async (file) => file.name)
  await user.upload(form.getByLabelText('SVG nền sân (venue_map)'), overview)
  expect(streamAdminChat).not.toHaveBeenCalled()
  replyWith()
  await user.upload(form.getByLabelText('SVG sơ đồ chỗ ngồi (seat_map)'), seats)
  await waitFor(() => expect(streamAdminChat).toHaveBeenCalledTimes(1))
  expect(streamAdminChat).toHaveBeenCalledWith(
    '/chat/conversations/copilot-1/messages',
    expect.objectContaining({
      upload_ids: ['overview.svg', 'football.svg'],
      venue_draft: {
        name: 'Hàng Đẫy',
        address: location.address,
        city: location.city,
        district: location.district,
        lat: location.lat,
        lng: location.lng,
        layout_name: 'Sơ đồ ghế Hàng Đẫy',
        layout_type: 'FOOTBALL',
        seat_map_types: ['FOOTBALL'],
      },
    }),
    expect.any(Function),
    expect.any(AbortSignal),
  )
})

it('giữ địa điểm khi SVG lỗi, hiện preview lỗi và tự gửi lại khi thay tệp', async () => {
  const user = showCopilot([venueForm])
  const form = await chooseAddress(user)
  await user.click(form.getByRole('button', { name: 'Xác nhận địa điểm' }))
  vi.mocked(uploadAdminSvg).mockImplementation(async (file) => file.name)
  await user.upload(
    form.getByLabelText('SVG nền sân (venue_map)'),
    new File([svg], 'overview.svg', { type: 'image/svg+xml' }),
  )
  replyWith(invalidPreview)
  await user.upload(
    form.getByLabelText('SVG sơ đồ chỗ ngồi (seat_map)'),
    new File([svg], 'seats.svg', { type: 'image/svg+xml' }),
  )
  const preview = within(await screen.findByRole('region', { name: 'Xem trước nhập sơ đồ' }))
  expect(preview.getByText('Trùng mã khu A1')).toBeInTheDocument()
  expect(form.getByText(/Vingo chưa trả về đề xuất/)).toBeInTheDocument()
  expect(form.getByText(location.address)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Đóng panel sân' }))
  await user.click(preview.getByRole('button', { name: /Xem trên sơ đồ/ }))
  expect(screen.getByRole('complementary', { name: 'Xem trước sơ đồ' })).toBeInTheDocument()
  replyWith()
  await user.upload(
    form.getByLabelText('SVG sơ đồ chỗ ngồi (seat_map)'),
    new File([svg], 'seats-fixed.svg', { type: 'image/svg+xml' }),
  )
  await waitFor(() => expect(streamAdminChat).toHaveBeenCalledTimes(2))
  expect(streamAdminChat).toHaveBeenLastCalledWith(
    '/chat/conversations/copilot-1/messages',
    expect.objectContaining({
      upload_ids: ['overview.svg', 'seats-fixed.svg'],
      venue_draft: expect.objectContaining({ lat: location.lat, lng: location.lng }),
    }),
    expect.any(Function),
    expect.any(AbortSignal),
  )
})

it('thêm nhiều sơ đồ gửi đúng loại từng tệp và giới hạn ba sơ đồ ghế', async () => {
  const user = showCopilot([venueForm])
  const form = await chooseAddress(user)
  await user.click(form.getByRole('button', { name: 'Xác nhận địa điểm' }))
  vi.mocked(uploadAdminSvg).mockImplementation(async (file) => file.name)
  await user.upload(
    form.getByLabelText('SVG nền sân (venue_map)'),
    new File([svg], 'overview.svg', { type: 'image/svg+xml' }),
  )
  replyWith()
  await user.upload(form.getByLabelText('Tệp SVG sơ đồ chỗ ngồi bổ sung'), [
    new File([svg], 'football.svg', { type: 'image/svg+xml' }),
    new File([svg], 'concert.svg', { type: 'image/svg+xml' }),
  ])
  await waitFor(() => expect(streamAdminChat).toHaveBeenCalledTimes(1))
  expect(streamAdminChat).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({
      upload_ids: ['overview.svg', 'football.svg', 'concert.svg'],
      venue_draft: expect.objectContaining({ seat_map_types: ['FOOTBALL', 'CONCERT'] }),
    }),
    expect.any(Function),
    expect.any(AbortSignal),
  )
  await waitFor(() => expect(form.getByRole('button', { name: /Thêm sơ đồ/ })).toBeEnabled())
  await user.upload(form.getByLabelText('Tệp SVG sơ đồ chỗ ngồi bổ sung'), [
    new File([svg], 'four.svg', { type: 'image/svg+xml' }),
    new File([svg], 'five.svg', { type: 'image/svg+xml' }),
  ])
  expect(form.getByRole('alert')).toHaveTextContent('tối đa 3')
  expect(streamAdminChat).toHaveBeenCalledTimes(1)
})

it('thay sơ đồ phải từ chối đề xuất cũ trước khi tải tệp và hiện đang kiểm tra', async () => {
  const user = showCopilot([venueForm])
  const form = await chooseAddress(user)
  await user.click(form.getByRole('button', { name: 'Xác nhận địa điểm' }))
  vi.mocked(uploadAdminSvg).mockImplementation(async (file) => file.name)
  await user.upload(
    form.getByLabelText('SVG nền sân (venue_map)'),
    new File([svg], 'overview.svg', { type: 'image/svg+xml' }),
  )
  replyWith({
    type: 'block',
    payload: {
      type: 'ConfirmAction',
      action_id: 'proposal-1',
      version: 1,
      operation: 'SEAT_LAYOUT',
      expires_at: '2099-01-01T00:00:00Z',
      display: {},
      rows: [],
    },
  })
  await user.upload(
    form.getByLabelText('SVG sơ đồ chỗ ngồi (seat_map)'),
    new File([svg], 'football.svg', { type: 'image/svg+xml' }),
  )
  expect(await form.findByText(/Các tệp SVG hợp lệ/)).toBeInTheDocument()
  vi.mocked(rejectAdminAction).mockImplementation(async () => {
    expect(uploadAdminSvg).toHaveBeenCalledTimes(2)
  })
  let release!: () => void
  vi.mocked(streamAdminChat).mockImplementationOnce(async (_url, _body, onFrame) => {
    await new Promise<void>((resolve) => {
      release = resolve
    })
    onFrame({ turnId: 'second-turn', seq: 1, type: 'turn.completed', payload: {} })
  })
  await user.upload(
    form.getByLabelText('SVG sơ đồ chỗ ngồi (seat_map)'),
    new File([svg], 'fixed.svg', { type: 'image/svg+xml' }),
  )
  expect(rejectAdminAction).toHaveBeenCalledExactlyOnceWith('proposal-1', 1)
  expect(await form.findByText(/Vingo đang kiểm tra tính hợp lệ/)).toBeInTheDocument()
  await waitFor(() => expect(streamAdminChat).toHaveBeenCalledTimes(2))
  expect(screen.queryByRole('button', { name: 'Đồng ý' })).not.toBeInTheDocument()
  await act(async () => release())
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

it('gửi đúng JSON event_draft từ EventForm đến API tin nhắn', async () => {
  const layoutId = '9569917d-7288-4916-83e4-95c5419725d4'
  const { streamAdminChat: realStream } = await vi.importActual<typeof import('@/features/chat/adminChatTransport')>(
    '@/features/chat/adminChatTransport',
  )
  vi.mocked(streamAdminChat).mockImplementationOnce(realStream)
  const response =
    'data: ' + JSON.stringify({ turn_id: crypto.randomUUID(), seq: 1, type: 'turn.completed', payload: {} }) + '\n\n'
  const fetchMessage = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) =>
    String(input).endsWith('/messages')
      ? new Response(response, { headers: { 'Content-Type': 'text/event-stream' } })
      : Response.json({ data: [] }),
  )
  vi.stubGlobal('fetch', fetchMessage)
  const user = showCopilot([
    {
      id: 'event-form',
      type: 'EventForm',
      payload: {
        layout: { layout_id: layoutId, layout_type: 'FOOTBALL', layout_name: 'Sân chính', venue_name: 'Hàng Đẫy' },
        prefill: { category: 'FOOTBALL', home_team: 'Hà Nội', away_team: 'CAHN' },
      },
    },
  ])

  const form = within(await screen.findByRole('form', { name: 'Thông tin sự kiện' }))
  await user.type(form.getByRole('textbox', { name: 'Vòng' }), '8')
  await user.type(form.getByRole('textbox', { name: 'Poster desktop (URL)' }), 'https://example.com/poster.jpg')
  await user.click(form.getByRole('button', { name: 'Xem lại & tạo' }))

  expect(await form.findByText('Đã gửi để xem lại.')).toBeInTheDocument()
  const messages = fetchMessage.mock.calls.filter(([, init]) => init?.method === 'POST')
  expect(messages).toHaveLength(1)
  const [[url, init]] = messages
  expect(url).toBe(`${API_BASE}/chat/conversations/copilot-1/messages`)
  expect(init?.method).toBe('POST')
  expect(typeof init?.body).toBe('string')
  expect(JSON.parse(String(init?.body))).toStrictEqual({
    command_id: expect.stringMatching(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i),
    text: 'Tạo sự kiện Hà Nội vs CAHN · Vòng 8',
    event_draft: {
      category: 'FOOTBALL',
      title: 'Hà Nội vs CAHN · Vòng 8',
      description: null,
      home_team: 'Hà Nội',
      away_team: 'CAHN',
      league: null,
      round: '8',
      max_tickets_per_order: 6,
      seat_layout_id: layoutId,
      poster_mobile_url: null,
      poster_desktop_url: 'https://example.com/poster.jpg',
    },
  })
})

it('mở panel theo block sự kiện mới nhất, dùng dữ liệu admin và gửi các bản soạn qua chat', async () => {
  const seatId = 'SEAT__A__A__01'
  vi.mocked(useGetSeatLayout).mockReturnValue({
    data: { name: 'Sân chính', overview_id: 'overview-id' },
  } as ReturnType<typeof useGetSeatLayout>)
  vi.mocked(getSeatLayoutSvg).mockResolvedValue(
    new Blob([
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
      <rect id="ZONE__A__SEATED" width="50" height="60"/>
      <g id="CONTENT__A"><circle id="${seatId}" cx="10" cy="10" r="2"/></g>
    </svg>`,
    ]),
  )
  const user = showCopilot([{ type: 'StatCards', payload: {} }])
  const layout = {
    layout_id: 'layout-event',
    layout_type: 'FOOTBALL',
    layout_name: 'Sân chính',
    venue_name: 'Hàng Đẫy',
    venue_id: 'venue-1',
    zone_count: 1,
  }
  const input = await screen.findByRole('textbox', { name: 'Nhắn Vingo' })
  async function send(text: string) {
    await user.type(input, text)
    await user.keyboard('{Enter}')
  }
  const panel = () => within(screen.getByRole('complementary', { name: 'Sự kiện' }))
  const step = (name: string) => expect(panel().getByText(name).closest('li')).toHaveAttribute('aria-current', 'step')
  replyWith({
    type: 'block',
    payload: {
      type: 'EventForm',
      layout,
      prefill: { category: 'FOOTBALL', home_team: 'Hà Nội', away_team: 'CAHN' },
    },
  })
  await send('Tạo sự kiện')
  await screen.findByRole('complementary', { name: 'Sự kiện' })
  step('Thông tin')
  const eventForm = await screen.findByRole('form', { name: 'Thông tin sự kiện' })
  // Form vẽ bản ghép sân thành ảnh tĩnh: không dựng phần tử ghế trong thread.
  const mapImage = await within(eventForm).findByRole('img', { name: 'Sơ đồ sân' })
  expect(mapImage).toHaveAttribute('src', 'blob:venue-map')
  const [mapBlob] = createObjectURL.mock.lastCall ?? [new Blob()]
  const mapSvg = await mapBlob.text()
  expect(mapSvg).toContain(`id="${areaId}"`)
  expect(mapSvg).toContain(`id="${seatId}"`)
  expect(eventForm.querySelector(`[id="${seatId}"]`)).not.toBeInTheDocument()
  expect(panel().getByText('Để công bố cần')).toBeInTheDocument()
  await user.type(screen.getByRole('textbox', { name: 'Vòng' }), '8')
  expect(panel().getByRole('heading', { level: 2 })).toHaveTextContent('Hà Nội vs CAHN · Vòng 8')
  await user.click(panel().getByRole('button', { name: 'Đóng panel sự kiện' }))

  replyWith(
    {
      type: 'block',
      payload: { type: 'ActionResult', operation: 'CREATE_EVENT', status: 'SUCCEEDED', event_id: 'event-1' },
    },
    {
      type: 'block',
      payload: {
        type: 'ShowtimeDraftForm',
        layout,
        event_id: 'event-1',
        event_title: 'Derby',
        event_status: 'DRAFT',
        showtimes: [],
        prefill: {
          starts_at: '2026-12-12T12:00:00Z',
          ends_at: '2026-12-12T14:00:00Z',
          sale_opens_at: '2026-12-07T02:00:00Z',
          sale_closes_at: '2026-12-12T10:00:00Z',
        },
      },
    },
  )
  await user.click(screen.getByRole('button', { name: 'Xem lại & tạo' }))
  await waitFor(() => step('Suất diễn'))
  expect(panel().getByText('Đang soạn · 19:00 12/12/2026')).toBeInTheDocument()
  expect(streamAdminChat).toHaveBeenLastCalledWith(
    expect.any(String),
    expect.objectContaining({
      command_id: expect.any(String),
      event_draft: expect.objectContaining({ title: 'Hà Nội vs CAHN · Vòng 8', seat_layout_id: 'layout-event' }),
    }),
    expect.any(Function),
    expect.anything(),
  )

  replyWith({
    type: 'block',
    payload: {
      type: 'EventPricingForm',
      layout,
      event_id: 'event-1',
      event_status: 'DRAFT',
      tiers: [{ price_tier_id: null, name: 'VIP', price: 800000, color: '#E4572E', suggested: true }],
      zones: [
        {
          zone_id: 'zone-a',
          code: 'A',
          label: 'Khu A',
          kind: 'STANDING',
          capacity: 100,
          tier_name: 'VIP',
          sales_enabled: true,
          suggested: true,
        },
      ],
    },
  })
  await user.click(screen.getByRole('button', { name: 'Xem lại & tạo suất' }))
  await waitFor(() => step('Giá'))
  await panel().findByRole('button', { name: 'Phóng to' })
  const eventPanel = screen.getByRole('complementary', { name: 'Sự kiện' })
  expect(eventPanel.querySelector(`[id="${areaId}"]`)).toBeInTheDocument()
  const zone = eventPanel.querySelector('[data-map-zone="A"]')!
  expect(zone).toBeInTheDocument()
  expect(panel().getByRole('button', { name: 'VIP · 1 khu' })).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(zone)
  expect(screen.getByRole('button', { name: 'Xem lại & lưu' })).toBeDisabled()
  expect(screen.getByText('Còn 1 khu bật bán chưa được gán hạng vé.')).toBeInTheDocument()
  fireEvent.click(zone)
  expect(screen.getByRole('button', { name: 'Xem lại & lưu' })).toBeEnabled()
  expect(eventPanel.querySelector(`[id="${seatId}"]`)).not.toBeInTheDocument()
  expect(streamAdminChat).toHaveBeenLastCalledWith(
    expect.any(String),
    expect.objectContaining({
      showtime_draft: expect.objectContaining({ event_id: 'event-1', starts_at: '2026-12-12T12:00:00.000Z' }),
    }),
    expect.any(Function),
    expect.anything(),
  )

  const originalPricing = screen.getByRole('form', { name: 'Hạng vé và giá theo khu' })
  await user.click(within(originalPricing).getByRole('button', { name: 'Chọn màu hạng 1' }))
  expect(screen.getByRole('button', { name: '#E4572E' })).toHaveAttribute('aria-pressed', 'true')
  await user.click(screen.getByRole('button', { name: '#4EA8DE' }))
  const surface = eventPanel.querySelector<SVGElement>('[id="ZONE__A__SEATED"]')!
  expect(surface.style.getPropertyValue('--zone-custom-fill')).toBe('#4EA8DE')
  fireEvent.change(screen.getByLabelText('Màu tuỳ chỉnh'), { target: { value: '#123456' } })
  expect(surface.style.getPropertyValue('--zone-custom-fill')).toBe('#123456')
  await user.keyboard('{Escape}')
  fireEvent.change(within(originalPricing).getByRole('textbox', { name: 'Giá hạng 1' }), {
    target: { value: '810000' },
  })

  replyWith({
    type: 'block',
    payload: {
      type: 'EventPricingForm',
      layout,
      event_id: 'event-1',
      event_status: 'DRAFT',
      tiers: [],
      zones: [
        {
          zone_id: 'zone-a',
          code: 'A',
          label: 'Khu A',
          kind: 'STANDING',
          capacity: 100,
          tier_name: null,
          sales_enabled: true,
        },
      ],
    },
  })
  await send('Mở lại form giá')
  expect(await within(originalPricing).findByText('Đã thay bằng form mới')).toBeInTheDocument()
  expect(within(originalPricing).getByRole('textbox', { name: 'Giá hạng 1' })).toBeDisabled()
  const forms = screen.getAllByRole('form', { name: 'Hạng vé và giá theo khu' })
  const refreshedPricing = within(forms[1])
  expect(refreshedPricing.getByRole('textbox', { name: 'Giá hạng 1' })).toHaveValue('810.000')
  expect(refreshedPricing.getByRole('combobox', { name: 'Hạng vé gán nhanh' })).toHaveValue('0')

  replyWith({
    type: 'block',
    payload: {
      type: 'PublishCheck',
      event_id: 'event-1',
      title: 'Derby',
      checks: [{ key: 'PRICES', state: 'FAIL', label: 'Giá', detail: 'Khu A thiếu giá' }],
    },
  })
  await user.click(screen.getByRole('button', { name: 'Xem lại & lưu' }))
  await waitFor(() => step('Công bố'))
  expect(useGetAdminEvent).toHaveBeenCalledWith('event-1', expect.objectContaining({ query: { enabled: true } }))
  expect(useGetSeatLayout).toHaveBeenCalledWith('layout-event', expect.anything())
  expect(streamAdminChat).toHaveBeenLastCalledWith(
    expect.any(String),
    expect.objectContaining({
      pricing_draft: {
        event_id: 'event-1',
        tiers: [{ name: 'VIP', price: 810000, color: '#123456' }],
        zones: [{ zone_id: 'zone-a', tier_name: 'VIP' }],
      },
    }),
    expect.any(Function),
    expect.anything(),
  )
  expect(screen.getAllByRole('complementary', { name: 'Sự kiện' })).toHaveLength(1)

  replyWith({
    type: 'block',
    payload: {
      type: 'ConfirmAction',
      operation: 'PUBLISH_EVENT',
      action_id: 'publish-1',
      version: 1,
      display: { event_id: 'event-1', checks: [{ key: 'PRICES', state: 'PASS', label: 'Giá', detail: 'Đủ giá' }] },
    },
  })
  await user.click(screen.getByRole('button', { name: 'Cấu hình hạng vé và giá cho sự kiện này' }))
  expect(streamAdminChat).toHaveBeenLastCalledWith(
    expect.any(String),
    expect.objectContaining({
      text: 'Cấu hình hạng vé và giá cho sự kiện này',
    }),
    expect.any(Function),
    expect.anything(),
  )

  replyWith({
    type: 'block',
    payload: {
      type: 'ActionResult',
      action_id: 'publish-1',
      operation: 'PUBLISH_EVENT',
      status: 'SUCCEEDED',
      message: 'Thao tác thành công.',
    },
  })
  await user.click(await screen.findByRole('button', { name: 'Đồng ý' }))
  expect(await screen.findByRole('link', { name: 'Mở trang sự kiện' })).toHaveAttribute('href', '/events/event-1')
  expect(await screen.findByRole('button', { name: 'Xem doanh thu của sự kiện' })).toBeInTheDocument()
})

it('gán hạng trực tiếp và đổi màu khi mã SVG khác mã zone API', async () => {
  vi.mocked(useGetSeatLayout).mockReturnValue({
    data: {
      zones: [{ id: 'zone-a', code: 'A1', label: 'Khu A1', kind: 'STANDING', capacity: 100 }],
    },
  } as ReturnType<typeof useGetSeatLayout>)
  vi.mocked(getSeatLayoutSvg).mockResolvedValue(
    new Blob([
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
    <g id="ZONE__A1-T1__STANDING__100"><title>Khu A1</title><g><rect width="100" height="100" fill="#eeeeee"/></g></g>
  </svg>`,
    ]),
  )
  const user = showCopilot([
    {
      id: 'pricing-alias',
      type: 'EventPricingForm',
      payload: {
        event_id: 'event-1',
        event_status: 'DRAFT',
        layout: {
          layout_id: 'layout-event',
          venue_id: 'venue-1',
          venue_name: 'Sân chính',
          layout_name: 'Sơ đồ',
          layout_type: 'FOOTBALL',
          zone_count: 1,
        },
        tiers: [
          { price_tier_id: null, name: 'VIP', price: 800000, color: '#E4572E' },
          { price_tier_id: null, name: 'Phổ thông', price: 450000, color: '#4EA8DE' },
        ],
        zones: [
          {
            zone_id: 'zone-a',
            code: 'A1',
            label: 'Khu A1',
            tier_name: 'VIP',
            sales_enabled: true,
            kind: 'STANDING',
            capacity: 100,
          },
        ],
      },
    },
  ])
  const panel = await screen.findByRole('complementary', { name: 'Sự kiện' })
  await within(panel).findByRole('button', { name: 'Phóng to' })
  const zone = panel.querySelector<SVGElement>('[id="ZONE__A1-T1__STANDING__100"]')!
  expect(zone.style.getPropertyValue('--zone-custom-fill')).toBe('#E4572E')
  await user.click(within(panel).getByRole('button', { name: 'Phổ thông · 0 khu' }))
  fireEvent.click(zone.querySelector('rect')!)
  expect(zone.style.getPropertyValue('--zone-custom-fill')).toBe('#4EA8DE')
  expect(within(panel).getByRole('button', { name: 'Phổ thông · 1 khu' })).toBeInTheDocument()
  const form = within(screen.getByRole('form', { name: 'Hạng vé và giá theo khu' }))
  expect(form.queryByText(/Còn 1 khu/)).not.toBeInTheDocument()
})

it('tô SVG ghép theo đề xuất, khoá Đồng ý khi đổi khu và gửi đầy đủ pricing_draft', async () => {
  const code = 'A-T2-Z01'
  const complexZoneId = `ZONE__${code}__SEATED`
  const zones = [
    { id: 'zone-a', code, kind: 'SEATED' },
    { id: 'zone-b', code: 'B-T2-Z01', kind: 'SEATED' },
  ]
  vi.mocked(useGetSeatLayout).mockReturnValue({
    data: { overview_id: 'overview-id', zones },
  } as ReturnType<typeof useGetSeatLayout>)
  vi.mocked(getSeatLayoutSvg).mockResolvedValue(
    new Blob([
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
      <g id="${complexZoneId}"><path d="M 10 10 H 70 V 60 H 10 Z"/></g>
      <g id="CONTENT__${code}"><circle id="SEAT__${code}__A__01" cx="15" cy="16" r="2"/></g>
      <rect id="ZONE__B-T2-Z01__SEATED" x="100" y="100" width="50" height="50"/>
    </svg>`,
    ]),
  )
  const tiers = [
    { name: 'VIP', price: 800000, color: '#E4572E' },
    { name: 'Phổ thông', price: 450000, color: '#4EA8DE' },
  ]
  const display = {
    changes: [{ field: 'price_tiers', after: [{ ...tiers[0], id: 'existing-tier' }, tiers[1]] }],
    pricing: {
      event_id: 'event-1',
      layout_id: 'layout-event',
      tiers,
      zones: [
        { zone_id: 'zone-a', code, tier_name: 'VIP', sales_enabled: true },
        { zone_id: 'zone-b', code: 'B-T2-Z01', tier_name: null, sales_enabled: false },
      ],
    },
    summary: {
      enabled_zones: 1,
      total_zones: 2,
      tiers: [
        { ...tiers[0], zone_count: 1, seat_count: 1 },
        { ...tiers[1], zone_count: 0, seat_count: 0 },
      ],
    },
  }
  const user = showCopilot(
    [
      {
        id: 'proposal',
        type: 'ConfirmAction',
        payload: { action_id: 'proposal-1', version: 1, operation: 'UPDATE_EVENT_PRICING', display },
      },
    ],
    'proposal-1',
  )

  const panel = await screen.findByRole('complementary', { name: 'Sự kiện' })
  const withinPanel = within(panel)
  await withinPanel.findByRole('button', { name: 'Phóng to' })
  const surface = panel.querySelector<SVGElement>(`[id="${complexZoneId}"]`)!
  expect(panel.querySelector(`[id="${areaId}"]`)).toBeInTheDocument()
  expect(surface).toHaveAttribute('data-map-colored')
  expect(surface.style.getPropertyValue('--zone-custom-fill')).toBe('#E4572E')
  expect(panel.querySelector('[id="ZONE__B-T2-Z01__SEATED"]')).toHaveAttribute('data-map-status', 'off')
  const card = within(screen.getByRole('region', { name: 'Cần bạn xác nhận' }))
  expect(card.getByRole('list', { name: 'Tóm tắt hạng vé' })).toHaveTextContent('1 khu · 1 ghế')
  expect(card.getByText('Không bán: 1 khu')).toBeInTheDocument()
  expect(card.getByText('Xem chi tiết khu').closest('details')).not.toHaveAttribute('open')
  await user.click(withinPanel.getByRole('button', { name: 'Đóng panel sự kiện' }))
  await user.click(card.getByRole('button', { name: 'Xem trên sơ đồ' }))

  const newPanel = await screen.findByRole('complementary', { name: 'Sự kiện' })
  const editPanel = within(newPanel)
  await editPanel.findByRole('button', { name: 'Phóng to' })
  const editableZone = newPanel.querySelector<SVGElement>(`[id="${complexZoneId}"]`)!
  const agree = card.getByRole('button', { name: 'Đồng ý' })
  expect(agree).toBeEnabled()
  await user.click(editPanel.getByRole('button', { name: 'Phổ thông · 0 khu' }))
  fireEvent.click(editableZone)
  expect(editableZone.style.getPropertyValue('--zone-custom-fill')).toBe('#4EA8DE')
  expect(editPanel.getByText('Đã đổi 1 khu')).toBeInTheDocument()
  expect(agree).toBeDisabled()
  expect(card.getByText(/Cập nhật đề xuất hoặc bỏ thay đổi/)).toBeInTheDocument()
  await user.click(editPanel.getByRole('button', { name: 'Bỏ thay đổi' }))
  expect(editableZone.style.getPropertyValue('--zone-custom-fill')).toBe('#E4572E')
  expect(agree).toBeEnabled()

  fireEvent.click(editableZone)
  replyWith({
    type: 'block',
    payload: {
      type: 'ConfirmAction',
      action_id: 'proposal-2',
      operation: 'UPDATE_EVENT_PRICING',
      display: {
        ...display,
        pricing: {
          ...display.pricing,
          zones: [{ ...display.pricing.zones[0], tier_name: 'Phổ thông' }, display.pricing.zones[1]],
        },
      },
    },
  })
  await user.click(editPanel.getByRole('button', { name: 'Cập nhật đề xuất' }))
  expect(streamAdminChat).toHaveBeenLastCalledWith(
    expect.any(String),
    expect.objectContaining({
      pricing_draft: {
        event_id: 'event-1',
        tiers: [{ ...tiers[0], price_tier_id: 'existing-tier' }, tiers[1]],
        zones: [
          { zone_id: 'zone-a', tier_name: 'Phổ thông' },
          { zone_id: 'zone-b', tier_name: null },
        ],
      },
    }),
    expect.any(Function),
    expect.anything(),
  )
  await waitFor(() => expect(screen.getAllByRole('region', { name: 'Cần bạn xác nhận' })).toHaveLength(2))
  expect(card.queryByRole('button', { name: 'Đồng ý' })).not.toBeInTheDocument()
})
