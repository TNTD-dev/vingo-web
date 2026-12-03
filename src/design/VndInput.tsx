import { useLayoutEffect, useRef, type ComponentProps } from 'react'

type Props = Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'type'> & {
  value: number
  onValueChange: (value: number) => void
}

export function VndInput({ value, onValueChange, ...props }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const caret = useRef<number | null>(null)
  const formatted = value ? value.toLocaleString('vi-VN') : ''
  useLayoutEffect(() => {
    if (caret.current === null || !input.current) return
    const digits = caret.current
    let position = 0
    let seen = 0
    while (position < formatted.length && seen < digits) {
      if (/\d/.test(formatted[position])) seen++
      position++
    }
    input.current.setSelectionRange(position, position)
    caret.current = null
  })
  return (
    <span className="relative block min-w-0">
      <input
        {...props}
        ref={input}
        type="text"
        inputMode="numeric"
        className={`${props.className ?? ''} pr-12`}
        value={formatted}
        onChange={(event) => {
          const raw = event.target.value.replace(/[.\s]/g, '')
          if (!/^\d*$/.test(raw) || !Number.isSafeInteger(Number(raw))) return
          caret.current = event.target.value.slice(0, event.target.selectionStart ?? 0).replace(/\D/g, '').length
          onValueChange(Number(raw))
        }}
      />
      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-ink-secondary">
        VNĐ
      </span>
    </span>
  )
}
