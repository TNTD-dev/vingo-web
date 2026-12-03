import { cleanup, render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, expect, it, vi } from 'vitest'
import { AdminNav } from './AdminNav'

const logout = vi.fn()
vi.mock('@/auth/auth-context', () => ({
  useAuth: () => ({ user: { full_name: 'Admin Test', email: 'admin@vingo.test' }, logout }),
}))
vi.mock('@/api/generated/endpoints/admin-operations/admin-operations', () => ({
  useAdminListOrders: () => ({ data: { data: [{ id: 'o1', code: 'VG-01' }] } }),
}))

afterEach(cleanup)

function setup() {
  const router = createMemoryRouter(
    [
      { path: '/admin/copilot', element: <AdminNav mode="copilot" /> },
      { path: '*', element: <p>Trang đích</p> },
    ],
    { initialEntries: ['/admin/copilot'] },
  )
  render(<RouterProvider router={router} />)
  return { router, user: userEvent.setup() }
}

it.each([
  [/VG-01/, '/admin/orders/o1'],
  [/Xem tất cả đơn cần xử lý/, '/admin/orders?status=NEEDS_REVIEW'],
] as const)('điều hướng từ chuông tới %s', async (name, destination) => {
  const { router, user } = setup()
  await user.click(screen.getByRole('button', { name: 'Thông báo' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('link', { name }))
  expect(router.state.location.pathname + router.state.location.search).toBe(destination)
})

it.each(['{Enter}', '[Space]'])('mở tài khoản bằng %s và trả focus khi nhấn Esc', async (key) => {
  const { user } = setup()
  const trigger = screen.getByRole('button', { name: 'Tài khoản', expanded: false })
  expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
  trigger.focus()
  await user.keyboard(key)
  const menu = within(screen.getByRole('menu'))
  expect(trigger).toHaveAttribute('aria-expanded', 'true')
  for (const label of ['Admin Test', 'admin@vingo.test', 'Admin']) expect(menu.getByText(label)).toBeVisible()
  expect(menu.getByRole('menuitem', { name: 'Hồ sơ của tôi' })).toHaveAttribute('href', '/me')
  expect(menu.getByRole('menuitem', { name: 'Về màn quản trị' })).toHaveAttribute('href', '/admin')
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  await waitFor(() => expect(trigger).toHaveFocus())
})

it('đăng xuất từ menu tài khoản', async () => {
  const { user } = setup()
  await user.click(screen.getByRole('button', { name: 'Tài khoản' }))
  await user.click(screen.getByRole('menuitem', { name: 'Đăng xuất' }))
  expect(logout).toHaveBeenCalledTimes(1)
})
