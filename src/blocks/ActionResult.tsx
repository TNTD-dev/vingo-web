import { StatusPill, type PillTone } from '@/design/StatusPill'

import { parseActionResult } from './listPayloads'
import type { BlockProps } from './types'

const VIEW: Record<string, { label: string; tone: PillTone }> = {
  SUCCEEDED: { label: 'THÀNH CÔNG', tone: 'success' },
  FAILED: { label: 'KHÔNG THÀNH CÔNG', tone: 'danger' },
  UNKNOWN: { label: 'CHƯA RÕ KẾT QUẢ', tone: 'warning' },
}

/** Block `ActionResult`: kết quả sau khi người dùng bấm Đồng ý trên một ConfirmAction. Chỉ hiển thị. */
export function ActionResult({ block }: BlockProps) {
  const r = parseActionResult(block)
  if (!r.message) return null
  const view = VIEW[r.status] ?? { label: r.status || '—', tone: 'neutral' as const }
  return (
    <section
      aria-label="Kết quả thao tác"
      className="w-full max-w-[420px] rounded-lg border border-line bg-surface p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="type-mono-small text-ink-tertiary">KẾT QUẢ THAO TÁC</span>
        <StatusPill label={view.label} tone={view.tone} />
      </div>
      <p className="mt-2 type-body-m text-ink">{r.message}</p>
    </section>
  )
}
