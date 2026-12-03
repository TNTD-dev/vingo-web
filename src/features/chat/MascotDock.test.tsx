import { render } from '@testing-library/react'
import { expect, it } from 'vitest'

import { MascotDock } from './MascotDock'

it.each(['wave', 'listening', 'thinking', 'working', 'asking', 'celebrate', 'sorry'] as const)(
  'shows the %s mood beside the bubble',
  (state) => {
    const { container } = render(<MascotDock state={state} bubble="Vingo" />)
    const dock = container.querySelector('[aria-live="polite"]')
    expect(dock?.textContent).toBe('Vingo')
    expect(dock?.querySelector(`svg[data-mood="${state}"]`)).toBeTruthy()
  },
)
