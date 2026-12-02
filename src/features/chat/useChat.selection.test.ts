import { act, renderHook, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { streamAdminChat } from './adminChatTransport'
import { useChat } from './useChat'

vi.mock('@/auth/auth-context', () => ({ useAuth: () => ({ user: { id: 'buyer' } }) }))
vi.mock('@/realtime/useMeStream', () => ({ useMeStream: vi.fn() }))
vi.mock('./adminChatTransport', () => ({
  createAdminConversation: async () => ({ conversation_id: 'chat' }),
  streamAdminChat: vi.fn(),
}))

it('gửi selection_lines trong body của buyer và bỏ trường selection', async () => {
  const { result } = renderHook(() => useChat('buyer', { streamProtocol: true }))
  const lines = [
    { zone_id: crypto.randomUUID(), seat_ids: [crypto.randomUUID()] },
    { zone_id: crypto.randomUUID(), quantity: 2 },
  ]
  act(() => result.current.sendBlockEvent('map', 'seatmap.select', { lines }, 'Mình chọn vé'))
  await waitFor(() => expect(streamAdminChat).toHaveBeenCalledTimes(1))
  const body = vi.mocked(streamAdminChat).mock.calls[0][1]
  expect(body).toMatchObject({ text: 'Mình chọn vé', selection_lines: lines })
  expect(body).not.toHaveProperty('selection')
})
