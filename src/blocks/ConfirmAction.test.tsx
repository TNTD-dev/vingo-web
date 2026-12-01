import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { ConfirmAction } from './ConfirmAction'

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
          confirm_phrase: 'Demo Concert',
        },
      }}
      onDecide={onDecide}
    />,
  )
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
