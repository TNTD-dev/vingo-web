import { useEffect, type ReactNode } from 'react'
import { useVenuePanel } from '@/blocks/venuePanelContext'
import { Button } from '@/design/ui/button'
import { targetForEvent } from '@/features/copilot/eventPanelTarget'
import type { ChatBlock } from '@/features/chat/chatApi'
import type { EventPreview } from '@/blocks/eventPanelState'
import { formatVnd } from '@/lib/money'
import { cn } from '@/lib/cn'

export const eventInputClass = 'block w-full min-w-0 rounded-md border border-line bg-surface px-3 py-2 text-ink'
export const eventVnd = (value: number) => formatVnd(value).replace(/\s*₫$/, ' đ')

export function EventField({
  label,
  suggested,
  children,
}: {
  label: string
  suggested?: boolean
  children: ReactNode
}) {
  return (
    <label
      className={cn('block min-w-0 space-y-1 type-caption', suggested && '[&_:is(input,select,textarea)]:border-agent')}
    >
      <span>{label}</span>
      {suggested && (
        <span aria-hidden className="ml-2 text-ink-secondary" title="Vingo điền">
          ✦
        </span>
      )}
      {children}
    </label>
  )
}

export function useEventPreview(id: string | undefined, preview: EventPreview) {
  const update = useVenuePanel()?.setEventPreview
  useEffect(() => {
    update?.(id, preview)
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
