import { render } from '@testing-library/react'
import { expect, it } from 'vitest'

import { MascotLive } from './MascotLive'

it.each([
  ['thinking', ['.mv-think-dots circle:nth-child(3)', '.mv-flat']],
  ['working', ['.mv-brows', '.mv-magnifier', '.mv-flat']],
  ['asking', ['.mv-arm-r', '.mv-o']],
  ['sorry', ['.mv-cheek', '.mv-frown']],
] as const)('renders the %s rig', (mood, layers) => {
  const { container } = render(<MascotLive mood={mood} />)
  const rig = container.querySelector(`svg[data-mood="${mood}"] .mv-rig`)
  for (const layer of layers) expect(rig?.querySelector(layer)).toBeTruthy()
})
