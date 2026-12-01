import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { User } from '@/api/generated/model'
import { AuthContext, type AuthState } from '@/auth/auth-context'
import type { MeStreamHandler } from '@/realtime/useMeStream'

const api = vi.hoisted(() => ({
  createConversation: vi.fn(),
  sendMessage: vi.fn(),
  confirmAction: vi.fn(),
  rejectAction: vi.fn(),
  listMessages: vi.fn(),
}))
// Chỉ thay các lời gọi mạng; giữ nguyên phần thuần (ChatBlockType, normalizeBlock).
vi.mock('@/features/chat/chatApi', async (importActual) => ({
  ...(await importActual<typeof import('@/features/chat/chatApi')>()),
  ...api,
}))

// Giao thức luồng V2.3: thay lời gọi mạng của transport, giữ nguyên phần thuần.
const transport = vi.hoisted(() => ({
  createAdminConversation: vi.fn(),
  streamAdminChat: vi.fn(),
  rejectAdminAction: vi.fn(),
  getAdminHistory: vi.fn(),
  uploadAdminSvg: vi.fn(),
}))
vi.mock('@/features/chat/adminChatTransport', async (importActual) => ({
  ...(await importActual<typeof import('@/features/chat/adminChatTransport')>()),
  ...transport,
}))

// Stream giả: lưu handler để test đẩy sự kiện vào, và báo "đã mở" ngay.
const stream = vi.hoisted(() => ({ handler: undefined as undefined | ((e: unknown) => void) }))
vi.mock('@/realtime/useMeStream', async () => {
  const { useEffect } = await import('react')
  return {
    useMeStream: (handler: MeStreamHandler, onOpen?: () => void) => {
      stream.handler = handler as (e: unknown) => void
      useEffect(() => {
        onOpen?.()
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])
    },
  }
})

import AgentPage from './AgentPage'

const user: User = { id: 'u1', email: 'a@b.c', full_name: 'Minh Anh', role: 'BUYER' }
const auth = (u: User | null): AuthState => ({
  status: 'ready',
  retry: vi.fn(),
  user: u,
  login: vi.fn(),
  logout: vi.fn(),
})

function renderAt(url: string, u: User | null = user) {
  return render(
    <AuthContext.Provider value={auth(u)}>
      <MemoryRouter initialEntries={[url]}>
        <AgentPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}
const emit = (type: string, data: Record<string, unknown>) => act(() => stream.handler?.({ type, data }))

beforeEach(() => {
  vi.clearAllMocks()
  vi.unstubAllEnvs()
  // Mặc định chạy giao thức cũ (dev:mock); describe "giao thức luồng" bật lại giao thức thật.
  vi.stubEnv('VITE_USE_MOCK', 'true')
  localStorage.clear()
  api.createConversation.mockResolvedValue({ id: 'conv-1', agent: 'BUYER_AGENT' })
  api.sendMessage.mockResolvedValue({ message_id: 'm-user' })
  api.confirmAction.mockResolvedValue(undefined)
  api.rejectAction.mockResolvedValue(undefined)
})

const confirmBlock = {
  id: 'b1',
  type: 'ConfirmAction',
  payload: { action_id: 'act-1', kind: 'CREATE_HOLD', title: 'Giữ J-21, J-22', confirm_label: 'Đồng ý giữ ghế' },
}

describe('AgentPage (giao thức cũ, dev:mock)', () => {
  it('nhận ?q= từ Landing và gửi làm tin nhắn đầu, đúng một lần', async () => {
    renderAt('/vingo?q=2%20v%C3%A9%20HAGL%20cu%E1%BB%91i%20tu%E1%BA%A7n')
    await waitFor(() => expect(api.sendMessage).toHaveBeenCalledTimes(1))
    expect(api.createConversation).toHaveBeenCalledTimes(1)
    expect(api.sendMessage).toHaveBeenCalledWith('conv-1', { text: '2 vé HAGL cuối tuần' })
    expect(await screen.findAllByText('2 vé HAGL cuối tuần')).not.toHaveLength(0)
  })

  it('chưa đăng nhập: xem được màn chào nhưng không gửi tin, có lối đăng nhập', async () => {
    renderAt('/vingo?q=hello', null)
    expect(screen.getByText(/mình là Vingo/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Đăng nhập' })).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 30))
    expect(api.sendMessage).not.toHaveBeenCalled()
  })

  it('hiện câu trả lời stream và không gọi confirm cho tới khi người dùng bấm Đồng ý', async () => {
    renderAt('/vingo?q=giữ%20ghế')
    await waitFor(() => expect(api.sendMessage).toHaveBeenCalled())
    emit('chat.delta', { message_id: 'm1', text: 'Mình đề xuất J-21, J-22.' })
    emit('chat.block', { message_id: 'm1', block: confirmBlock })
    emit('chat.done', { message_id: 'm1' })

    expect(await screen.findByText('Mình đề xuất J-21, J-22.')).toBeInTheDocument()
    expect(api.confirmAction).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Đồng ý giữ ghế' }))
    await waitFor(() => expect(api.confirmAction).toHaveBeenCalledWith('act-1'))
    expect(api.rejectAction).not.toHaveBeenCalled()
    expect(await screen.findByText('Đã đồng ý')).toBeInTheDocument()
  })

  it('bấm Từ chối thì gọi reject, không confirm', async () => {
    renderAt('/vingo?q=giữ%20ghế')
    await waitFor(() => expect(api.sendMessage).toHaveBeenCalled())
    emit('chat.block', { message_id: 'm1', block: confirmBlock })
    // Buyer: kết quả chỉ hiện khi lượt xong (chat.done).
    emit('chat.done', { message_id: 'm1' })
    await userEvent.click(await screen.findByRole('button', { name: 'Từ chối' }))
    await waitFor(() => expect(api.rejectAction).toHaveBeenCalledWith('act-1'))
    expect(api.confirmAction).not.toHaveBeenCalled()
    expect(await screen.findByText('Đã từ chối')).toBeInTheDocument()
  })

  it('confirm trả 409 ACTION_STATE_INVALID thì báo đề xuất hết hạn', async () => {
    const { ApiError } = await import('@/api/problem')
    api.confirmAction.mockRejectedValue(new ApiError(409, { title: 'x', status: 409, code: 'ACTION_STATE_INVALID' }))
    renderAt('/vingo?q=giữ%20ghế')
    await waitFor(() => expect(api.sendMessage).toHaveBeenCalled())
    emit('chat.block', { message_id: 'm1', block: confirmBlock })
    // Buyer: kết quả chỉ hiện khi lượt xong (chat.done).
    emit('chat.done', { message_id: 'm1' })
    await userEvent.click(await screen.findByRole('button', { name: 'Đồng ý giữ ghế' }))
    expect(await screen.findByText(/đã hết hạn hoặc đã được xử lý/i)).toBeInTheDocument()
  })

  it('gõ tin trong ô chat thì gửi qua sendMessage', async () => {
    renderAt('/vingo?q=xin%20chào')
    await waitFor(() => expect(api.sendMessage).toHaveBeenCalledTimes(1))
    emit('chat.done', { message_id: 'm1' })
    await userEvent.type(await screen.findByLabelText('Nhắn Vingo'), 'cảm ơn{Enter}')
    await waitFor(() => expect(api.sendMessage).toHaveBeenCalledTimes(2))
    expect(api.sendMessage).toHaveBeenLastCalledWith('conv-1', { text: 'cảm ơn' })
  })

  it('vào từ trang chọn ghế: gửi ngữ cảnh cho agent, hiện chip, không hiện câu đó như tin của người dùng', async () => {
    render(
      <AuthContext.Provider value={auth(user)}>
        <MemoryRouter
          initialEntries={[
            {
              pathname: '/vingo',
              state: { context: { eventTitle: 'HAGL vs Hà Nội', zone: 'B', seats: ['D-14', 'D-15'] } },
            },
          ]}
        >
          <AgentPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    )
    await waitFor(() => expect(api.sendMessage).toHaveBeenCalledTimes(1))
    expect(api.sendMessage.mock.calls[0]?.[1]).toEqual({ text: expect.stringContaining('D-14, D-15') })
    expect(screen.getByText('Từ trang Chọn ghế · HAGL vs Hà Nội · khu B · 2 ghế đã chọn')).toBeInTheDocument()
    expect(screen.queryByText(/Giúp mình nhé/)).toBeNull()
  })
})

// ---------------------------------------------------------------------------------------------
// Giao thức luồng V2.3 (chạy thật): gửi tin / xác nhận trả luồng SSE nguyên bản từ agent.
type Frame = { turnId: string; seq: number; type: string; payload: Record<string, unknown> }
const frame = (type: string, payload: Record<string, unknown>, seq = 1): Frame => ({ turnId: 't1', seq, type, payload })
const playFrames = (...frames: Frame[]) =>
  transport.streamAdminChat.mockImplementationOnce(
    async (_path: string, _body: object, onFrame: (f: Frame) => void) => {
      for (const f of frames) onFrame(f)
    },
  )

describe('AgentPage (giao thức luồng V2.3)', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_USE_MOCK', 'false')
    transport.createAdminConversation.mockResolvedValue({ conversation_id: 'c1' })
    transport.streamAdminChat.mockResolvedValue(undefined)
    transport.rejectAdminAction.mockResolvedValue(undefined)
  })

  const eventId = '3e90779d-a42c-4fc1-b3b2-9320e0d92cc2'
  const eventsFrames = () => [
    frame('text.delta', { text: 'Có 1 trận phù hợp.' }),
    frame(
      'block',
      {
        type: 'EventList',
        items: [
          {
            event_id: eventId,
            title: 'HAGL vs Hà Nội FC',
            venue_name: 'SVĐ Pleiku',
            on_sale: true,
            price_from: 250000,
          },
        ],
      },
      2,
    ),
    frame('turn.completed', {}, 3),
  ]

  it('Buyer gửi tin qua luồng mới, không dùng giao thức cũ; câu trả lời và block hiện ra', async () => {
    playFrames(...eventsFrames())
    renderAt('/vingo?q=tìm%20HAGL')
    await waitFor(() => expect(transport.streamAdminChat).toHaveBeenCalledTimes(1))
    const [path, body] = transport.streamAdminChat.mock.calls[0] as [string, Record<string, unknown>]
    expect(path).toBe('/chat/conversations/c1/messages')
    expect(body).toMatchObject({ text: 'tìm HAGL', command_id: expect.any(String) })
    expect(api.sendMessage).not.toHaveBeenCalled()
    expect(api.createConversation).not.toHaveBeenCalled()
    expect(await screen.findByText('Có 1 trận phù hợp.')).toBeInTheDocument()
    expect(await screen.findByText('HAGL vs Hà Nội FC')).toBeInTheDocument()
  })

  it('thao tác trên block gửi cả câu hiển thị lẫn selection cho agent', async () => {
    playFrames(...eventsFrames())
    renderAt('/vingo?q=tìm%20HAGL')
    await userEvent.click(await screen.findByRole('button', { name: 'Xem chi tiết' }))
    await waitFor(() => expect(transport.streamAdminChat).toHaveBeenCalledTimes(2))
    const [path, body] = transport.streamAdminChat.mock.calls[1] as [string, Record<string, unknown>]
    expect(path).toBe('/chat/conversations/c1/messages')
    expect(body).toMatchObject({
      text: 'Xem chi tiết HAGL vs Hà Nội FC',
      selection: { type: 'EVENT', ids: [eventId] },
    })
  })

  const paymentConfirm = {
    type: 'ConfirmAction',
    action_id: 'act-1',
    version: 3,
    operation: 'CREATE_PAYMENT',
    expires_at: '2099-01-01T00:00:00Z',
    form: 'BUYER',
    display: { order_code: 'VG-1', event: 'HAGL vs Hà Nội FC', total_amount: 1200000, currency: 'VND' },
  }

  it('tạo thanh toán: cần form người mua, điền sẵn từ hồ sơ, xác nhận gửi kèm buyer rồi hiện link VNPay', async () => {
    playFrames(frame('block', paymentConfirm), frame('turn.completed', {}, 2))
    renderAt('/vingo?q=thanh%20toán')
    const confirm = await screen.findByRole('button', { name: 'Đồng ý' })
    expect(screen.getByLabelText('Họ tên')).toHaveValue('Minh Anh')
    expect(screen.getByLabelText('Email')).toHaveValue('a@b.c')
    expect(confirm).toBeDisabled() // thiếu số điện thoại
    expect(transport.streamAdminChat).toHaveBeenCalledTimes(1)

    await userEvent.type(screen.getByLabelText('Số điện thoại'), '0901234567')
    expect(screen.getByLabelText('Số điện thoại')).toHaveValue('0901234567')
    expect(confirm).toBeEnabled()
    playFrames(
      frame('block', {
        type: 'ActionResult',
        action_id: 'act-1',
        operation: 'CREATE_PAYMENT',
        status: 'SUCCEEDED',
        message: 'Thao tác thành công.',
      }),
      frame(
        'block',
        {
          type: 'PaymentLink',
          order_id: 'o1',
          payment_url: 'https://sandbox.vnpayment.vn/pay',
          expires_at: '2099-01-01T00:00:00Z',
        },
        2,
      ),
      frame('turn.completed', {}, 3),
    )
    await userEvent.click(confirm)
    await waitFor(() => expect(transport.streamAdminChat).toHaveBeenCalledTimes(2))
    const [path, body] = transport.streamAdminChat.mock.calls[1] as [string, Record<string, unknown>]
    expect(path).toBe('/chat/actions/act-1/confirm')
    expect(body).toMatchObject({
      version: 3,
      // Người dùng gõ 0901234567, backend yêu cầu dạng quốc tế.
      buyer: { full_name: 'Minh Anh', email: 'a@b.c', phone: '+84901234567' },
    })
    expect(api.confirmAction).not.toHaveBeenCalled()
    expect(await screen.findByText('Đã đồng ý · Tạo thanh toán')).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /VNPay/ })).toHaveAttribute(
      'href',
      'https://sandbox.vnpayment.vn/pay',
    )
  })

  it('Từ chối gửi reject kèm version, không cần form người mua', async () => {
    playFrames(frame('block', paymentConfirm), frame('turn.completed', {}, 2))
    renderAt('/vingo?q=thanh%20toán')
    await userEvent.click(await screen.findByRole('button', { name: 'Từ chối' }))
    await waitFor(() => expect(transport.rejectAdminAction).toHaveBeenCalledWith('act-1', 3))
    expect(await screen.findByText('Đã từ chối · Tạo thanh toán')).toBeInTheDocument()
  })
})
