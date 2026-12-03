import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'
import { AdminNav } from './AdminNav'

const logout = vi.fn()
vi.mock('@/auth/auth-context', () => ({
  useAuth: () => ({ user: { full_name: 'Admin Test', email: 'admin@vingo.test', role: 'ADMIN' }, logout }),
}))
beforeEach(() => logout.mockReset())

function showNav() {
  render(
    <MemoryRouter initialEntries={['/admin/copilot']}>
      <AdminNav mode="copilot" />
      <Routes>
        <Route path="/admin/copilot" element={<p>Chat</p>} />
        <Route path="/me" element={<p>Trang hồ sơ</p>} />
      </Routes>
    </MemoryRouter>,
  )
  return userEvent.setup()
}

it('avatar mở menu và cho phép đến hồ sơ từ Copilot', async () => {
  const user = showNav()
  await user.click(screen.getByRole('button', { name: 'Tài khoản' }))
  await user.click(screen.getByRole('menuitem', { name: 'Hồ sơ' }))
  expect(screen.getByText('Trang hồ sơ')).toBeInTheDocument()
})

it('menu avatar có thao tác đăng xuất', async () => {
  const user = showNav()
  await user.click(screen.getByRole('button', { name: 'Tài khoản' }))
  await user.click(screen.getByRole('menuitem', { name: 'Đăng xuất' }))
  expect(logout).toHaveBeenCalledOnce()
})
