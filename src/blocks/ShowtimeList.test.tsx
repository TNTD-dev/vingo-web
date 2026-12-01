import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { ShowtimeList } from '@/blocks/ShowtimeList'

const showtime = (id: string, startsAt: string, status = 'ON_SALE', soldOut = false) => ({
  showtime_id: id,
  starts_at: startsAt,
  status,
  sold_out: soldOut,
})
const block = (items: ReturnType<typeof showtime>[]) => ({
  id: 'list',
  type: 'ShowtimeList' as const,
  payload: { event_title: 'Trận chung kết', venue_name: 'Mỹ Đình', items },
})

it('một suất hiện thành một hàng có nút Chọn suất và gửi đúng suất khi bấm', async () => {
  const send = vi.fn()
  render(<ShowtimeList block={block([showtime('st-1', '2027-01-17T12:30:00Z')])} onBlockEvent={send} />)
  expect(screen.queryByRole('heading', { name: /THÁNG/ })).not.toBeInTheDocument()
  const row = screen.getByRole('button', { name: /19:30 · 17\/01\/2027.*Chọn suất/ })
  await userEvent.click(row)
  expect(send).toHaveBeenCalledExactlyOnceWith('showtimelist.select', { showtime_id: 'st-1' }, 'Chọn suất 19:30 17/01')
  expect(row).toHaveAttribute('aria-pressed', 'true')
  expect(row).toBeDisabled()
  expect(screen.getByText('ĐÃ CHỌN')).toBeInTheDocument()
})

it('một suất chưa mở bán không cho bấm và không hiện Chọn suất', () => {
  render(<ShowtimeList block={block([showtime('st-1', '2027-01-17T12:30:00Z', 'SCHEDULED')])} onBlockEvent={vi.fn()} />)
  expect(screen.getByRole('button', { name: /19:30/ })).toBeDisabled()
  expect(screen.queryByText('Chọn suất')).not.toBeInTheDocument()
})

it('nhiều suất nhóm theo tháng, khoá các ô khác sau khi chọn', async () => {
  const send = vi.fn()
  render(
    <ShowtimeList
      block={block([
        showtime('st-2', '2027-02-02T12:30:00Z'),
        showtime('st-1', '2027-01-17T12:30:00Z'),
        showtime('st-3', '2027-01-18T12:30:00Z', 'ON_SALE', true),
      ])}
      onBlockEvent={send}
    />,
  )
  expect(screen.getByText('THÁNG 1 / 2027')).toBeInTheDocument()
  expect(screen.getByText('THÁNG 2 / 2027')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /18\/01/ })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: /17\/01/ }))
  expect(send).toHaveBeenCalledExactlyOnceWith('showtimelist.select', { showtime_id: 'st-1' }, 'Chọn suất 19:30 17/01')
  expect(screen.getByRole('button', { name: /02\/02/ })).toBeDisabled()
})
