import { ChevronDown } from 'lucide-react'
import { useEffect, type ComponentProps, type ReactNode } from 'react'
import { useVenuePanel } from '@/blocks/venuePanelContext'
import { Button } from '@/design/ui/button'
import { targetForEvent } from '@/features/copilot/eventPanelTarget'
import type { ChatBlock } from '@/features/chat/chatApi'
import type { EventPreview } from '@/blocks/eventPanelState'
import { formatVnd } from '@/lib/money'
import { cn } from '@/lib/cn'

export const eventCardClass = 'w-full min-w-0 max-w-lg space-y-3.5 rounded-[20px] bg-canvas p-[18px]'
export const eventInputClass =
  'block h-11 w-full min-w-0 truncate rounded-xl border border-line bg-surface px-3 text-sm text-ink focus-visible:outline-2 focus-visible:outline-agent'
export const eventLabelClass = 'block font-mono text-[10px] font-medium uppercase tracking-wide text-ink-tertiary'
export const eventPrimaryClass = 'h-11 rounded-xl bg-ink text-on-ink hover:bg-ink/90'
export const eventSecondaryClass = 'h-11 rounded-xl border-line bg-surface'
export const eventVnd = (value: number) => formatVnd(value).replace(/\s*₫$/, ' đ')

const steps = ['Thông tin', 'Suất diễn', 'Giá', 'Công bố']

export function EventFormHeading({ title, step }: { title: string; step: 1 | 2 | 3 | 4 }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-lg leading-tight font-medium text-ink">{title}</h3>
      <span className={cn(eventLabelClass, 'rounded-full border border-line bg-surface px-2 py-1')}>
        {step}/4 · {steps[step - 1]}
      </span>
    </header>
  )
}

export function EventField({
  label,
  suggested,
  children,
  hint,
}: {
  label: string
  suggested?: boolean
  children: ReactNode
  hint?: string
}) {
  return (
    <label
      className={cn(
        'block min-w-0 space-y-1',
        suggested && '[&_:is(input,select,textarea)]:border-[1.5px] [&_:is(input,select,textarea)]:border-agent',
      )}
    >
      <span className={eventLabelClass}>{label}</span>
      {children}
      {hint && (
        <span aria-hidden className="block type-caption text-ink-tertiary">
          {hint}
        </span>
      )}
    </label>
  )
}

export function EventSelect({ children, className, ...props }: ComponentProps<'select'>) {
  return (
    <span className="relative block min-w-0">
      <select className={cn(eventInputClass, 'appearance-none pr-9', className)} {...props}>
        {children}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-tertiary"
      />
    </span>
  )
}

export function useEventPreview(id: string | undefined, preview: EventPreview | undefined) {
  const update = useVenuePanel()?.setEventPreview
  useEffect(() => {
    if (preview) update?.(id, preview)
  }, [id, preview, update])
}

export function OpenEventPanel({ block }: { block: ChatBlock }) {
  const panel = useVenuePanel()
  if (!panel || (panel.target?.mode === 'event' && panel.target.block === block)) return null
  const target = targetForEvent(block, [])
  if (!target) return null
  return (
    <Button type="button" size="sm" variant="outline" onClick={() => panel.open(target)}>
      Mở panel sự kiện
    </Button>
  )
}
