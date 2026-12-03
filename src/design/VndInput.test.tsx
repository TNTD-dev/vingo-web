import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { VndInput } from './VndInput'

it('hiện VNĐ và phân cách hàng nghìn khi nhập, sửa giữa số và xóa giá', async () => {
  function Form() {
    const [price, setPrice] = useState(0)
    return <VndInput aria-label="Giá vé" value={price} onValueChange={setPrice} />
  }
  const user = userEvent.setup()
  render(<Form />)
  const input = screen.getByRole('textbox', { name: 'Giá vé' }) as HTMLInputElement
  expect(screen.getByText('VNĐ')).toBeVisible()
  await user.type(input, '1234567')
  expect(input).toHaveValue('1.234.567')
  input.setSelectionRange(3, 3)
  await user.keyboard('9')
  expect(input).toHaveValue('12.934.567')
  expect(input.selectionStart).toBe(4)
  await user.keyboard('{Backspace}')
  expect(input).toHaveValue('1.234.567')
  await user.clear(input)
  expect(input).toHaveValue('')
  await user.paste('850.000')
  expect(input).toHaveValue('850.000')
  await user.keyboard('x')
  expect(input).toHaveValue('850.000')
})
