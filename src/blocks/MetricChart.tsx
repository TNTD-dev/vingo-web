import { type ReactNode, useId, useState } from 'react'

import { cn } from '@/lib/cn'
import { formatVnd } from '@/lib/money'

import { chartScale, formatMetric, type MetricSeries } from './adminPayloads'

const short = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })

/** Biểu đồ cột cho chuỗi ngày/tháng của dashboard. Số lấy từ agent, web chỉ chia tỷ lệ để vẽ. */
export function MetricChart({ series, actions }: { series: MetricSeries; actions?: ReactNode }) {
  const [showTable, setShowTable] = useState(false)
  const tableId = useId()
  const { points } = series
  const full = (v: number) => (series.unit === 'VND' ? formatVnd(v) : formatMetric(v, series.unit))
  const scale = chartScale(Math.max(0, ...points.map((p) => p.value)), series.unit)
  const every = Math.ceil(points.length / 7)
  const showValues = points.length <= 8
  const pct = (v: number) => Math.min(100, (v / scale.divisor / scale.top) * 100)

  return (
    <section aria-label={series.title} className="w-full max-w-[750px] rounded-lg bg-canvas p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h3 className="type-mono-label text-ink-secondary">{series.title}</h3>
          {points.length > 0 && scale.unitLabel && (
            <span className="type-caption text-ink-secondary">Đơn vị: {scale.unitLabel}</span>
          )}
        </div>
        {actions}
      </div>
      {points.length === 0 ? (
        <p className="mt-3 type-body-m text-ink-secondary">Không có dữ liệu trong kỳ đã chọn.</p>
      ) : (
        <>
          <div className="mt-5 flex gap-2">
            <div aria-hidden className="flex h-40 flex-col justify-between text-right type-caption text-ink-secondary">
              {[scale.top, scale.top / 2, 0].map((t) => (
                <span key={t} className="-my-2 leading-4">
                  {short.format(t)}
                </span>
              ))}
            </div>
            <div className="min-w-0 flex-1">
              <div
                role="img"
                aria-label={`${series.title}. ${points.map((p) => `${p.label}: ${full(p.value)}`).join('; ')}`}
                className="relative flex h-40 items-end gap-[3px] border-b border-line sm:gap-1.5"
              >
                <span aria-hidden className="absolute inset-x-0 top-0 border-t border-line" />
                <span aria-hidden className="absolute inset-x-0 top-1/2 border-t border-line" />
                {points.map((p, i) => (
                  <div key={p.key} className="group relative flex h-full min-w-0 flex-1 items-end justify-center">
                    <span
                      className={
                        p.value > 0
                          ? 'relative w-full max-w-7 rounded-t-[4px] bg-agent'
                          : 'relative h-0.5 w-full max-w-7 bg-line'
                      }
                      style={p.value > 0 ? { height: `${Math.max(1.5, pct(p.value))}%` } : undefined}
                    >
                      {showValues && p.value > 0 && (
                        <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 type-caption whitespace-nowrap text-ink">
                          {short.format(p.value / scale.divisor)}
                        </span>
                      )}
                      {/* Tooltip ngay trên cột; cột ở mép thì neo theo mép để không tràn khỏi khung. */}
                      <span
                        className={cn(
                          'pointer-events-none absolute bottom-full z-10 mb-2 hidden flex-col rounded-md border border-line bg-surface px-3 py-2 whitespace-nowrap shadow-float group-hover:flex',
                          i < points.length / 3
                            ? 'left-0'
                            : i >= (points.length * 2) / 3
                              ? 'right-0'
                              : 'left-1/2 -translate-x-1/2',
                        )}
                      >
                        <span className="type-mono-small text-ink-secondary">{p.label}</span>
                        <span className="type-body-m-strong text-ink">{full(p.value)}</span>
                      </span>
                    </span>
                  </div>
                ))}
              </div>
              <div aria-hidden className="mt-2 flex gap-[3px] sm:gap-1.5">
                {points.map((p, i) => (
                  <span key={p.key} className="relative h-4 min-w-0 flex-1">
                    {i % every === 0 && (
                      <span className="absolute left-1/2 -translate-x-1/2 type-caption whitespace-nowrap text-ink-secondary">
                        {p.label}
                      </span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <span className="type-caption text-ink-secondary">
              {points.length} {series.grain === 'month' ? 'tháng' : 'ngày'}
            </span>
            <button
              type="button"
              aria-expanded={showTable}
              aria-controls={tableId}
              onClick={() => setShowTable((v) => !v)}
              className="cursor-pointer type-body-m-strong text-ink underline underline-offset-4"
            >
              {showTable ? 'Ẩn bảng số liệu' : 'Xem bảng số liệu'}
            </button>
          </div>
          {showTable && (
            <table id={tableId} className="mt-3 w-full border-collapse text-left">
              <thead>
                <tr>
                  <th scope="col" className="py-2 type-mono-small font-normal text-ink-secondary">
                    {series.grain === 'month' ? 'THÁNG' : 'NGÀY'}
                  </th>
                  <th scope="col" className="py-2 text-right type-mono-small font-normal text-ink-secondary">
                    SỐ LIỆU
                  </th>
                </tr>
              </thead>
              <tbody>
                {points.map((p) => (
                  <tr key={p.key} className="border-t border-line">
                    <td className="py-2 type-body-m">{p.label}</td>
                    <td className="py-2 text-right type-body-m tabular-nums">{full(p.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </section>
  )
}
