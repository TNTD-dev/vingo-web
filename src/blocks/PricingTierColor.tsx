import { Check } from 'lucide-react'
import { Popover } from 'radix-ui'

import { pricingPalette } from '@/blocks/eventPayloads'

export function PricingTierColor({
  index,
  color,
  used,
  disabled,
  onChange,
}: {
  index: number
  color: string
  used: string[]
  disabled: boolean
  onChange: (color: string) => void
}) {
  const current = color.toUpperCase()
  const unavailable = (candidate: string) => used.some((other) => other.toUpperCase() === candidate)
  return (
    <Popover.Root>
      <Popover.Trigger
        type="button"
        aria-label={`Chọn màu hạng ${index + 1}`}
        disabled={disabled}
        className="grid size-7 place-items-center rounded-full border border-line disabled:opacity-60"
      >
        <span className="size-3 rounded-full" style={{ backgroundColor: color }} />
      </Popover.Trigger>
      {!disabled && (
        <Popover.Content
          aria-label={`Màu hạng ${index + 1}`}
          align="start"
          sideOffset={6}
          className="z-20 space-y-2 rounded-xl border border-line bg-surface p-3 shadow-lg"
        >
          <div className="grid grid-cols-3 gap-2">
            {pricingPalette.map((candidate) => (
              <button
                key={candidate}
                type="button"
                aria-label={candidate}
                aria-pressed={candidate === current}
                disabled={unavailable(candidate) && candidate !== current}
                className="grid size-7 place-items-center rounded-full border border-line disabled:opacity-25"
                style={{ backgroundColor: candidate }}
                onClick={() => onChange(candidate)}
              >
                {candidate === current && <Check aria-hidden className="size-4 text-black" />}
              </button>
            ))}
          </div>
          <label className="flex items-center justify-between gap-2 type-caption">
            Màu tuỳ chỉnh
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : '#000000'}
              onChange={(event) => {
                const candidate = event.target.value.toUpperCase()
                if (!unavailable(candidate)) onChange(candidate)
              }}
            />
          </label>
        </Popover.Content>
      )}
    </Popover.Root>
  )
}
