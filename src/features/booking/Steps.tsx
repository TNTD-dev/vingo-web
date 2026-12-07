import { Check } from 'lucide-react'

import { cn } from '@/lib/cn'

const LABELS = ['Chọn ghế', 'Thanh toán', 'Nhận vé'] as const

/** Đường dẫn Lắp Ráp 3 Bước Lượng Tử 2126: ống dẫn Plasma truyền xung photon giữa các trạm đặt vé. */
export function Steps({ current }: { current: 1 | 2 | 3 }) {
  return (
    <ol className="hidden items-center gap-2 sm:flex" aria-label="Các bước đặt vé">
      {LABELS.map((label, i) => {
        const n = i + 1
        const done = n < current
        const active = n === current
        return (
          <li key={label} className="flex items-center gap-2">
            {i > 0 && (
              <span
                aria-hidden="true"
                className={cn('h-[2px] w-9 rounded-pill', n <= current ? 'qm-conduit-pipe' : 'bg-cyan-400/15')}
              />
            )}
            <span
              aria-current={active ? 'step' : undefined}
              className={cn(
                'relative flex items-center gap-2.5 rounded-pill py-1.5 pr-4 pl-1.5 transition-all',
                active
                  ? 'border border-cyan-300/60 bg-linear-to-r from-cyan-400/22 via-indigo-500/16 to-lime-400/14 text-white shadow-[0_0_24px_rgb(34_211_238/0.25)]'
                  : done
                    ? 'border border-emerald-400/35 bg-emerald-400/10 text-emerald-100'
                    : 'border border-cyan-400/16 bg-[#060c1d]/85 text-ink-secondary',
              )}
            >
              <span
                className={cn(
                  'relative flex size-6 items-center justify-center rounded-pill font-mono text-[11px] font-bold',
                  done
                    ? 'bg-emerald-400 text-[#020617] shadow-[0_0_12px_rgb(52_211_153/0.55)]'
                    : active
                      ? 'bg-agent text-[#020617] shadow-[0_0_14px_rgb(34_211_238/0.65)]'
                      : 'bg-white/[0.06] text-ink-secondary',
                )}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="cosmic-spin-reverse pointer-events-none absolute -inset-1 rounded-full border border-dashed border-cyan-300/75"
                  />
                )}
                {done ? <Check className="size-3.5 stroke-[3]" aria-hidden /> : n}
              </span>
              <span className="type-body-m-strong">{label}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
