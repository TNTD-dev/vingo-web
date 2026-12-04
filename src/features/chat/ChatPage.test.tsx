import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode, useEffect } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { AuthContext, type AuthState } from '@/auth/auth-context'
import AgentPage from '@/features/agent/AgentPage'

import { createAdminConversation, getAdminHistory, streamAdminChat } from './adminChatTransport'
import { ChatPage } from './ChatPage'
import { upsertHistory } from './history'

vi.mock('@/realtime/useMeStream', () => ({
  useMeStream: (_onEvent: unknown, onReady: () => void) => useEffect(onReady, [onReady]),
}))
vi.mock('./adminChatTransport', () => ({
  createAdminConversation: vi.fn(),
  getAdminHistory: vi.fn(),
  streamAdminChat: vi.fn(),
}))

const auth: AuthState = {
  status: 'ready',
  user: { id: 'buyer' },
  retry: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
}

function renderChat(path: string, state?: unknown, user = auth.user) {
  const router = createMemoryRouter(
    [
      { path: '/vingo', element: <AgentPage /> },
      { path: '/admin/copilot', element: <ChatPage agent="admin" /> },
      { path: '/me', element: <div>Tài khoản</div> },
    ],
    { initialEntries: [{ pathname: path.split('?')[0], search: new URL(path, 'http://localhost').search, state }] },
  )
  const page = (currentUser: AuthState['user']) => (
    <StrictMode>
      <AuthContext.Provider value={{ ...auth, user: currentUser }}>
        <RouterProvider router={router} />
      </AuthContext.Provider>
    </StrictMode>
  )
  return { router, view: render(page(user)), page }
}

afterEach(() => vi.unstubAllEnvs())

beforeEach(() => {
  localStorage.clear()
  vi.resetAllMocks()
  vi.stubEnv('VITE_USE_MOCK', 'false')
  vi.mocked(createAdminConversation).mockResolvedValue({ conversation_id: 'new-id' })
  vi.mocked(getAdminHistory).mockResolvedValue({ messages: [], pendingId: undefined })
})

it('tải lịch sử abc đúng một lần khi mở URL có c=abc', async () => {
  const { router } = renderChat('/vingo?c=abc')
  await waitFor(() => expect(getAdminHistory).toHaveBeenCalledWith('abc'))
  expect(getAdminHistory).toHaveBeenCalledTimes(1)
  await act(() => router.navigate('/me'))
  await act(() => router.navigate(-1))
  expect(getAdminHistory).toHaveBeenCalledTimes(2)
  expect(getAdminHistory).toHaveBeenLastCalledWith('abc')
})

it('ghi id hội thoại mới vào URL và giữ query khác cùng location state', async () => {
  const state = { from: 'dashboard' }
  const { router } = renderChat('/admin/copilot?view=compact', state)
  fireEvent.change(screen.getByRole('textbox', { name: 'Nhắn Vingo' }), { target: { value: 'Xin chào' } })
  fireEvent.click(screen.getByRole('button', { name: 'Gửi cho Vingo' }))
  await waitFor(() => expect(router.state.location.search).toBe('?view=compact&c=new-id'))
  expect(router.state.location.state).toEqual(state)
  expect(router.state.historyAction).toBe('REPLACE')
  expect(getAdminHistory).not.toHaveBeenCalled()
})

it('trên mobile, ghi id đã chọn trong Lịch sử vào URL mà chỉ tải một lần', async () => {
  upsertHistory('buyer', 'buyer-v23', {
    id: 'def',
    title: 'Hội thoại trước',
    preview: '',
    tag: 'QA',
    updatedAt: Date.now(),
  })
  const { router } = renderChat('/vingo?c=abc')
  fireEvent.click(screen.getByRole('button', { name: 'Lịch sử' }))
  fireEvent.click(screen.getByRole('button', { name: /Hội thoại trước/ }))
  await waitFor(() => expect(router.state.location.search).toBe('?c=def'))
  expect(vi.mocked(getAdminHistory).mock.calls).toEqual([['abc'], ['def']])
})

it('trên mobile, bỏ c khỏi URL khi bấm Mới', async () => {
  const { router } = renderChat('/admin/copilot?c=abc&view=compact')
  await waitFor(() => expect(getAdminHistory).toHaveBeenCalledWith('abc'))
  fireEvent.click(screen.getByRole('button', { name: 'Mới' }))
  await waitFor(() => expect(router.state.location.search).toBe('?view=compact'))
  expect(router.state.historyAction).toBe('REPLACE')
})

it.each([
  ['/vingo?q=Xin+chào&c=abc&view=compact', undefined, 'Xin chào'],
  [
    '/vingo?c=abc&view=compact',
    { context: { eventTitle: 'Trận A', zone: 'B', seats: ['A1'] } },
    'Mình đang ở trang chọn ghế Trận A, khu B, đã chọn ghế A1. Giúp mình nhé.',
  ],
])('ưu tiên handoff tại %s và ghi id mới sau khi gửi', async (path, state, message) => {
  const { router } = renderChat(path, state)
  await waitFor(() => expect(router.state.location.search).toBe('?c=new-id&view=compact'))
  expect(router.state.location.state).toBeNull()
  expect(getAdminHistory).not.toHaveBeenCalled()
  expect(createAdminConversation).toHaveBeenCalledTimes(1)
  expect(streamAdminChat).toHaveBeenCalledWith(
    '/chat/conversations/new-id/messages',
    expect.objectContaining({ text: message }),
    expect.any(Function),
    expect.any(AbortSignal),
  )
})

it('chờ đăng nhập mới tải hội thoại từ URL', async () => {
  const { view, page } = renderChat('/vingo?c=abc', undefined, null)
  expect(getAdminHistory).not.toHaveBeenCalled()
  view.rerender(page(auth.user))
  await waitFor(() => expect(getAdminHistory).toHaveBeenCalledExactlyOnceWith('abc'))
})

it('bỏ c khi tải lịch sử thất bại và giữ query khác', async () => {
  vi.mocked(getAdminHistory).mockRejectedValueOnce(new Error('Không tìm thấy'))
  const { router } = renderChat('/vingo?c=abc&view=compact')
  await waitFor(() => expect(router.state.location.search).toBe('?view=compact'))
  expect(getAdminHistory).toHaveBeenCalledExactlyOnceWith('abc')
})

it('tải hội thoại theo URL khi Back giữa hai hội thoại', async () => {
  const { router } = renderChat('/vingo?c=abc')
  await act(() => router.navigate('/vingo?c=def'))
  await act(() => router.navigate(-1))
  expect(vi.mocked(getAdminHistory).mock.calls).toEqual([['abc'], ['def'], ['abc']])
})

it('gửi tin bằng Enter và giữ Shift Enter để xuống dòng', async () => {
  renderChat('/admin/copilot')
  const input = screen.getByRole('textbox', { name: 'Nhắn Vingo' })
  expect(input.tagName).toBe('TEXTAREA')
  fireEvent.change(input, { target: { value: 'Tạo sân mới' } })
  fireEvent.keyDown(input, { key: 'Enter', shiftKey: true })
  expect(createAdminConversation).not.toHaveBeenCalled()
  fireEvent.keyDown(input, { key: 'Enter' })
  await waitFor(() => expect(createAdminConversation).toHaveBeenCalledTimes(1))
  expect(streamAdminChat).toHaveBeenCalledWith(
    '/chat/conversations/new-id/messages',
    expect.objectContaining({ text: 'Tạo sân mới' }),
    expect.any(Function),
    expect.any(AbortSignal),
  )
})

it.each(['/vingo', '/admin/copilot'])('ẩn hai nút header từ lg và mở lại sidebar trên %s', (path) => {
  renderChat(path)
  for (const name of ['Lịch sử', 'Mới']) {
    const button = screen.getByRole('button', { name })
    expect(button.closest('header')).toContainElement(button)
    expect(button.parentElement).toHaveClass('flex', 'lg:hidden')
  }
  expect(screen.getByRole('complementary', { name: 'Lịch sử trò chuyện' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Thu gọn lịch sử' }))
  expect(screen.queryByRole('complementary', { name: 'Lịch sử trò chuyện' })).not.toBeInTheDocument()
  expect(screen.getByRole('navigation', { name: 'Thanh lịch sử thu gọn' })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Mở rộng lịch sử' }))
  expect(screen.getByRole('complementary', { name: 'Lịch sử trò chuyện' })).toBeInTheDocument()
  expect(screen.queryByRole('navigation', { name: 'Thanh lịch sử thu gọn' })).not.toBeInTheDocument()
})
