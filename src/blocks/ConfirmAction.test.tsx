import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { AuthContext } from '@/auth/auth-context'
import { ConfirmAction } from '@/blocks/ConfirmAction'

it('chỉ gửi xác nhận khi cụm từ khớp và giữ đúng version của thẻ', async () => {
  const onDecide = vi.fn()
  const user = userEvent.setup()
  render(
    <ConfirmAction
      block={{
        type: 'ConfirmAction',
        payload: {
          action_id: 'action-demo',
          version: 2,
          kind: 'UPDATE_EVENT',
          confirm_phrase: 'Demo Concert',
        },
      }}
      onDecide={onDecide}
    />,
  )
  expect(screen.getByRole('heading', { name: 'Sửa sự kiện' })).toBeInTheDocument()
  expect(screen.queryByText(/BƯỚC/)).not.toBeInTheDocument()
  const input = screen.getByRole('textbox', { name: 'Cụm xác nhận' })
  const confirm = screen.getByRole('button', { name: 'Đồng ý' })
  expect(confirm).toBeDisabled()
  await user.type(input, 'demo concert')
  expect(confirm).toBeDisabled()
  expect(onDecide).not.toHaveBeenCalled()
  await user.clear(input)
  await user.type(input, 'Demo Concert')
  await user.click(confirm)
  expect(onDecide).toHaveBeenCalledWith('action-demo', 'confirm', { version: 2, confirmPhrase: 'Demo Concert' })
})

it('giữ ghế hiện bước 1 và tóm tắt sự kiện, sau khi đồng ý chỉ còn dòng trạng thái', () => {
  const block = {
    type: 'ConfirmAction',
    payload: {
      kind: 'HOLD_SEATS',
      action_id: 'hold',
      title: 'Giữ hai ghế',
      order: { event_title: 'Đêm nhạc', zone: 'A1', seats: ['F05', 'F06'] },
    },
  } satisfies React.ComponentProps<typeof ConfirmAction>['block']
  const { rerender } = render(<ConfirmAction block={block} onDecide={vi.fn()} />)
  expect(screen.getByText('BƯỚC 1 / 2')).toBeInTheDocument()
  expect(screen.getByText('Đêm nhạc')).toBeInTheDocument()
  expect(screen.getByText('A1 · F05')).toBeInTheDocument()
  expect(screen.getByText(/Giữ trong 10 phút/)).toBeInTheDocument()
  rerender(<ConfirmAction block={block} actionState={{ hold: 'confirmed' }} />)
  expect(screen.getByText('Đã đồng ý · Giữ hai ghế')).toBeInTheDocument()
  expect(screen.queryByText('Đêm nhạc')).not.toBeInTheDocument()
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})

it('tạo thanh toán hiện hồ sơ đã che số điện thoại và cho sửa thông tin', async () => {
  const profile = { full_name: 'Nguyễn An', email: 'an@example.com', phone: '+84901234123' }
  const onDecide = vi.fn()
  render(
    <AuthContext.Provider value={{ status: 'ready', user: profile, retry: vi.fn(), login: vi.fn(), logout: vi.fn() }}>
      <ConfirmAction
        block={{
          type: 'ConfirmAction',
          payload: { kind: 'CREATE_PAYMENT', action_id: 'pay', version: 2, form: 'BUYER' },
        }}
        onDecide={onDecide}
      />
    </AuthContext.Provider>,
  )
  expect(screen.getByText('BƯỚC 2 / 2')).toBeInTheDocument()
  expect(screen.getByText('an@example.com · 09•• ••• 123')).toBeInTheDocument()
  expect(screen.queryByRole('textbox', { name: 'Số điện thoại' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Sửa' }))
  expect(screen.getByRole('textbox', { name: 'Số điện thoại' })).toHaveValue(profile.phone)
  await userEvent.click(screen.getByRole('button', { name: 'Đồng ý' }))
  expect(onDecide).toHaveBeenCalledWith('pay', 'confirm', { version: 2, confirmPhrase: undefined, buyer: profile })
})

it('hiển thị đúng tiêu đề, tên khu, mã khu và trạng thái trước/sau cho đề xuất UPDATE_ZONE_SALES', () => {
  render(
    <ConfirmAction
      block={{
        type: 'ConfirmAction',
        payload: {
          action_id: 'action-zone-sales',
          version: 1,
          operation: 'UPDATE_ZONE_SALES',
          rows: [
            { label: 'Sự kiện', value: 'Đêm nhạc Mùa Thu' },
            { label: 'Khán đài A trung tâm (A1-T2)', value: 'Bật bán → Không bán' },
            { label: 'Khu đứng Fanzone (GA)', value: 'Bật bán → Không bán' },
          ],
        },
      }}
      onDecide={vi.fn()}
    />,
  )
  expect(screen.getByRole('heading', { name: 'Bật/tắt bán theo khu' })).toBeInTheDocument()
  expect(screen.getByText('Khán đài A trung tâm (A1-T2)')).toBeInTheDocument()
  expect(screen.getByText('Khu đứng Fanzone (GA)')).toBeInTheDocument()
  expect(screen.getAllByText('Bật bán → Không bán')).toHaveLength(2)
})
