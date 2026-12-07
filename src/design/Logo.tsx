import { logoMark } from '@/design/brand'
import { cn } from '@/lib/cn'

/** Biểu tượng Nguyên Tử Lượng Tử 3 Quỹ Đạo (AtomAI × Singularity Core) cho giao diện Vũ trụ. */
export function QuantumAtomMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" aria-hidden className={cn('size-8 shrink-0', className)}>
      <defs>
        <linearGradient id="vg-atom-cyan" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22d3ee" />
          <stop offset="55%" stopColor="#818cf8" />
          <stop offset="100%" stopColor="#c6f24e" />
        </linearGradient>
      </defs>
      <circle
        cx="18"
        cy="18"
        r="16"
        stroke="url(#vg-atom-cyan)"
        strokeOpacity="0.22"
        strokeWidth="0.8"
        strokeDasharray="2 3"
      />
      <ellipse
        cx="18"
        cy="18"
        rx="15"
        ry="6.2"
        transform="rotate(-30 18 18)"
        stroke="url(#vg-atom-cyan)"
        strokeWidth="1.35"
      />
      <ellipse
        cx="18"
        cy="18"
        rx="15"
        ry="6.2"
        transform="rotate(30 18 18)"
        stroke="#38bdf8"
        strokeOpacity="0.8"
        strokeWidth="1.2"
      />
      <ellipse
        cx="18"
        cy="18"
        rx="15"
        ry="6.2"
        transform="rotate(90 18 18)"
        stroke="#818cf8"
        strokeOpacity="0.75"
        strokeWidth="1.2"
      />
      <circle cx="18" cy="18" r="3.4" fill="#ffffff" />
      <circle cx="18" cy="18" r="6" fill="#22d3ee" fillOpacity="0.28" />
      <circle cx="29.5" cy="11.4" r="1.7" fill="#c6f24e" />
    </svg>
  )
}

/**
 * Logo Vingo:
 * - `theme="dark"` (dùng trong Sidebar Admin cổ điển): giữ nguyên mark gốc Vingo.
 * - `theme="light"` (mặc định trên toàn bộ giao diện Vũ trụ mới): hiển thị Lõi Nguyên Tử Lượng Tử + chữ VINGO khoa học.
 */
export function Logo({ theme = 'light', className }: { theme?: 'light' | 'dark'; className?: string }) {
  if (theme === 'dark') {
    return (
      <span className={cn('inline-flex items-center gap-2', className)}>
        <img src={logoMark.dark} alt="" className="h-[30px] w-auto shrink-0" />
        <span className="font-brand text-[26px] leading-[1.2] font-semibold tracking-[-0.02em] text-on-ink">vingo</span>
      </span>
    )
  }
  return (
    <span className={cn('group/logo inline-flex items-center gap-2.5', className)}>
      <QuantumAtomMark className="drop-shadow-[0_0_14px_rgb(34_211_238/0.55)] transition-transform duration-500 group-hover/logo:rotate-45" />
      <span className="cosmic-display flex items-baseline gap-1 text-[23px] leading-none font-bold tracking-[0.06em] text-foreground uppercase">
        vingo
        <span className="rounded-[4px] border border-cyan-400/35 bg-cyan-400/12 px-1 py-0.5 font-mono text-[8px] font-medium tracking-[0.12em] text-cyan-300">
          AI
        </span>
      </span>
    </span>
  )
}
