import { Check, CircleAlert, X } from 'lucide-react'
import { OpenEventPanel } from '@/blocks/eventFormUi'
import { readChecks } from '@/blocks/eventPayloads'
import { root, str } from '@/blocks/payloads'
import type { BlockProps } from '@/blocks/types'
import { Button } from '@/design/ui/button'
import { StatusPill } from '@/design/StatusPill'

export function PublishChecks({
  checks,
  onContinue,
}: {
  checks: ReturnType<typeof readChecks>
  onContinue?: (message: string) => void
}) {
  return (
    <ul className="space-y-3">
      {checks.map(({ key, state, label, detail }, i) => {
        const Icon = state === 'PASS' ? Check : state === 'WARN' ? CircleAlert : X
        const message =
          key === 'SHOWTIMES'
            ? 'Thêm suất cho sự kiện này'
            : key === 'PRICES' || key === 'ZONES_ENABLED'
              ? 'Cấu hình hạng vé và giá cho sự kiện này'
              : undefined
        return (
          <li key={`${key}-${i}`} className="flex items-start gap-2">
            <Icon
              aria-label={state}
              className={`mt-0.5 size-4 shrink-0 ${state === 'WARN' ? 'text-warning' : state === 'FAIL' ? 'text-danger' : 'text-ink'}`}
            />
            <div className="min-w-0">
              <p className="type-body-m-strong">{label}</p>
              <p className="type-caption text-ink-secondary">{detail}</p>
              {state === 'FAIL' && message && onContinue && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-1 h-auto text-left whitespace-normal"
                  onClick={() => onContinue(message)}
                >
                  {message}
                </Button>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export function PublishCheck({ block, onQuickReply, readOnly, awaiting }: BlockProps) {
  const data = root(block)
  const checks = readChecks(data.checks)
  if (!str(data.event_id) || !str(data.title) || !checks.length) return null
  return (
    <section className="w-full max-w-lg space-y-3 rounded-lg border border-line bg-surface p-4">
      <h3 className="type-h4">Chưa công bố được</h3>
      <p>{str(data.title)}</p>
      <OpenEventPanel block={block} />
      <StatusPill tone="warning" label={`${checks.filter((check) => check.state === 'FAIL').length} VIỆC CÒN THIẾU`} />
      <PublishChecks checks={checks} onContinue={readOnly || awaiting ? undefined : onQuickReply} />
    </section>
  )
}
