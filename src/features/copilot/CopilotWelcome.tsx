import { CalendarDays, ChartColumn, Cpu, CreditCard, Lock } from 'lucide-react'

import { useAdminListOrders } from '@/api/generated/endpoints/admin-operations/admin-operations'
import { useAuth } from '@/auth/auth-context'
import { QuantumAtomMark } from '@/design/Logo'
import { StatusPill } from '@/design/StatusPill'
import { ChatInput } from '@/features/chat/ChatInput'
import type { WelcomeApi } from '@/features/chat/ChatPage'

const SUGGESTIONS = [
  { icon: CreditCard, tag: 'OPS // 01', title: 'Duyệt đơn hàng loạt', sample: 'Xử lý 4 đơn NEEDS_REVIEW' },
  { icon: CalendarDays, tag: 'OPS // 02', title: 'Tạo suất diễn', sample: 'Tạo suất HAGL vòng 13, giống vòng 12' },
  { icon: Lock, tag: 'OPS // 03', title: 'Khoá ghế', sample: 'Khoá 6 ghế khu A cho khách mời' },
  { icon: ChartColumn, tag: 'OPS // 04', title: 'Báo cáo', sample: 'Doanh thu tuần này theo khu' },
] as const

function useNeedsReview() {
  const q = useAdminListOrders({ status: 'NEEDS_REVIEW', limit: 50 })
  const count = q.data?.data?.length ?? 0
  return { count, more: !!q.data?.next_cursor }
}

/** Màn chào Buồng Lái Quản Trị Copilot (/admin/copilot): Lõi Lượng Tử Điều Hành + 4 Module Tác Vụ. */
export function CopilotWelcome({ send, canSend, onTypingChange, attach }: WelcomeApi) {
  const { user } = useAuth()
  const name = user?.full_name?.trim().split(/\s+/).at(-1)
  const review = useNeedsReview()
  return (
    <div className="mx-auto flex w-full max-w-[920px] flex-col items-center gap-6 sm:gap-7">
      <div className="relative flex flex-col items-center">
        <div
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-1/2 size-48 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400/20 blur-3xl"
        />
        <div className="relative flex size-[116px] items-center justify-center rounded-full border border-cyan-400/30 bg-[#030818]/85 shadow-[0_0_50px_rgb(34_211_238/0.25)] sm:size-[132px]">
          <svg viewBox="0 0 140 140" className="cosmic-spin-reverse absolute inset-0 size-full" aria-hidden>
            <circle cx="70" cy="70" r="64" stroke="rgb(34 211 238 / 0.28)" strokeDasharray="3 6" fill="none" />
            <circle cx="70" cy="70" r="52" stroke="rgb(129 140 248 / 0.25)" strokeWidth="1" fill="none" />
          </svg>
          <QuantumAtomMark className="cosmic-spin-slow size-16 drop-shadow-[0_0_20px_rgb(34_211_238/0.7)]" />
        </div>
        <span className="mt-4 inline-flex items-center gap-2 rounded-pill border border-cyan-400/30 bg-cyan-400/10 px-3.5 py-1 font-mono text-[10px] tracking-[0.16em] text-cyan-200 uppercase">
          <Cpu className="size-3 text-cyan-300" aria-hidden />
          OPS COPILOT v4.2 // ADMIN PRIVILEGE · AUDIT ENABLED
        </span>
      </div>

      <h1 className="cosmic-display cosmic-text-platinum text-center text-3xl font-bold tracking-[-0.02em] uppercase sm:text-5xl">
        {name ? `Chào ${name}, hôm nay mình làm gì?` : 'Hôm nay mình làm gì?'}
      </h1>

      <ChatInput
        label="Giao việc cho Copilot"
        placeholder="Truyền lệnh quản trị hoặc đính kèm sơ đồ SVG… ví dụ “xử lý 4 đơn cần duyệt”"
        onSend={send}
        onTypingChange={onTypingChange}
        canSend={canSend}
        className="max-w-[780px]"
        attachButton={attach?.button}
        attachments={attach?.chips}
      />

      <ul className="grid w-full max-w-[780px] grid-cols-2 gap-3.5 md:grid-cols-4">
        {SUGGESTIONS.map(({ icon: Icon, tag, title, sample }) => (
          <li key={title}>
            <button
              type="button"
              disabled={!canSend}
              onClick={() => send(sample)}
              className="cosmic-card cosmic-card-interactive cosmic-reticle flex h-full w-full flex-col items-start gap-2.5 rounded-[18px] p-[18px] text-left disabled:opacity-65"
            >
              <div className="flex w-full items-center justify-between">
                <span className="flex size-9 items-center justify-center rounded-[10px] border border-cyan-400/28 bg-cyan-400/10 text-cyan-300">
                  <Icon className="size-[18px]" aria-hidden />
                </span>
                <span className="font-mono text-[9.5px] tracking-[0.12em] text-cyan-300/75">{tag}</span>
              </div>
              <span className="cosmic-display text-[15px] font-bold text-foreground uppercase">{title}</span>
              <span className="type-caption text-ink-secondary">“{sample}”</span>
            </button>
          </li>
        ))}
      </ul>

      {review.count > 0 && (
        <section
          aria-label="Cần chú ý hôm nay"
          className="cosmic-card w-full max-w-[780px] rounded-[18px] border-amber-400/35 p-4 sm:p-5"
        >
          <h2 className="font-mono text-[10px] tracking-[0.15em] text-amber-300 uppercase">
            [ ALERT // CẦN CHÚ Ý HÔM NAY ]
          </h2>
          <button
            type="button"
            disabled={!canSend}
            onClick={() => send(`Xử lý ${review.count} đơn NEEDS_REVIEW`)}
            className="mt-3 flex w-full flex-wrap items-center gap-x-3 gap-y-1.5 text-left"
          >
            <StatusPill label={`${review.count}${review.more ? '+' : ''} NEEDS REVIEW`} tone="warning" />
            <span className="type-body-m text-ink-secondary">Tiền về sau hạn giữ ghế hoặc lệch số tiền</span>
          </button>
        </section>
      )}
    </div>
  )
}
