import { useState } from 'react'

import { StatusPill } from '@/design/StatusPill'
import { cn } from '@/lib/cn'

import { parseStatCards } from './adminPayloads'
import { MetricChart } from './MetricChart'
import type { BlockProps } from './types'

/**
 * Block `StatCards` (Figma "10 · Blocks báo cáo"): thẻ số liệu, kèm biểu đồ khi agent gửi `series`.
 * Số lấy từ agent (getAdminDashboard, queryMetric), web không tính lại.
 */
export function StatCards({ block }: BlockProps) {
  const { cards, series } = parseStatCards(block)
  const [picked, setPicked] = useState(0)
  if (cards.length === 0 && series.length === 0) return null
  const current = series[Math.min(picked, series.length - 1)]
  return (
    <div className="flex w-full max-w-[750px] flex-col gap-3">
      {cards.length > 0 && (
        <ul aria-label="Số liệu" className="grid gap-3 sm:grid-cols-3">
          {cards.map((c, i) => (
            <li key={i} className="flex flex-col gap-4 rounded-lg bg-canvas p-5">
              <span className="flex flex-col gap-1">
                <span className="type-mono-label text-ink-secondary">{c.label}</span>
                {c.period && <span className="type-caption text-ink-secondary">{c.period}</span>}
              </span>
              <span className="type-h1 whitespace-nowrap text-ink">{c.display}</span>
              {c.percent !== undefined && (
                <span aria-hidden className="h-2 overflow-hidden rounded-full bg-line">
                  <span className="block h-full rounded-full bg-agent" style={{ width: `${c.percent}%` }} />
                </span>
              )}
              {(c.delta || c.compare) && (
                <span className="flex flex-wrap items-center gap-2">
                  {c.delta && (
                    <StatusPill
                      label={c.delta.label}
                      tone={c.delta.tone === 'success' ? 'success' : c.delta.tone === 'danger' ? 'danger' : 'neutral'}
                    />
                  )}
                  {c.compare && <span className="type-caption text-ink-secondary">{c.compare}</span>}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {current && (
        <MetricChart
          series={current}
          actions={
            series.length > 1 && (
              <fieldset className="flex min-w-0 rounded-full bg-line p-1">
                <legend className="sr-only">Chọn số liệu</legend>
                {series.map((s, i) => (
                  <button
                    key={s.title}
                    type="button"
                    aria-pressed={s === current}
                    onClick={() => setPicked(i)}
                    className={cn(
                      'min-h-9 cursor-pointer rounded-full px-4 type-body-m-strong transition-colors',
                      s === current ? 'bg-surface text-ink shadow-float' : 'text-ink-secondary hover:text-ink',
                    )}
                  >
                    {s.name}
                  </button>
                ))}
              </fieldset>
            )
          }
        />
      )}
    </div>
  )
}
