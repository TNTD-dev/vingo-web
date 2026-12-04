import { ArrowUpRight, Armchair, Search, Ticket } from 'lucide-react'
import { useEffect } from 'react'
import { useOutletContext } from 'react-router'

import { useAuth } from '@/auth/auth-context'
import { MascotLive } from '@/design/MascotLive'
import { ChatInput } from '@/features/chat/ChatInput'
import { StatusPill } from '@/design/StatusPill'
import type { WelcomeApi } from '@/features/chat/ChatPage'

const SUGGESTIONS = [
  { icon: Search, title: 'Tìm & so sánh', sample: 'Cuối tuần này Sài Gòn có gì vui?' },
  { icon: Armchair, title: 'Chọn ghế giúp', sample: '2 ghế liền nhau gần sân khấu' },
  { icon: Ticket, title: 'Tra vé', sample: 'Vé trận HAGL của tôi ở cổng nào?' },
] as const

/** Màn chào (Figma M1): mascot, ô hỏi lớn, 3 thẻ gợi ý, chip tiếp tục đơn đang dở. */
export function AgentWelcome({ send, canSend, onTypingChange, resume, openConversation }: WelcomeApi) {
  const { user } = useAuth()
  const name = user?.full_name?.trim().split(/\s+/).at(-1)
  // Màn chào nằm trên nền ảnh sân (AgentLayout vẽ); rời màn chào thì tắt nền.
  const outlet = useOutletContext<{ setBackdrop?: (on: boolean) => void } | undefined>()
  const setBackdrop = outlet?.setBackdrop
  useEffect(() => {
    setBackdrop?.(false)
    return () => setBackdrop?.(false)
  }, [setBackdrop])
  return (
    <div className="mx-auto flex w-full max-w-[900px] flex-col items-center gap-6 sm:gap-8">
      <MascotLive mood="wave" className="size-[120px] sm:size-[160px]" />
      <h1 className="text-center text-2xl font-medium tracking-tight sm:text-4xl">
        {name ? `Chào ${name}, mình là Vingo!` : 'Chào bạn, mình là Vingo!'}
      </h1>
      <p className="max-w-[640px] text-center text-sm leading-relaxed text-ink-secondary sm:text-base">
        Nói mình nghe bạn muốn xem gì — mình tìm suất, chọn ghế, giữ chỗ giúp bạn.
      </p>
      <ChatInput
        label="Bắt đầu trò chuyện với Vingo"
        placeholder="Bạn muốn đi xem gì? Ví dụ “2 vé HAGL cuối tuần, khán đài B”"
        onSend={send}
        onTypingChange={onTypingChange}
        canSend={canSend}
        className="max-w-[760px]"
      />
      <ul className="grid w-full max-w-[760px] gap-3 sm:grid-cols-3">
        {SUGGESTIONS.map(({ icon: Icon, title, sample }) => (
          <li key={title}>
            <button
              type="button"
              disabled={!canSend}
              onClick={() => send(sample)}
              className="flex h-full w-full flex-col items-start gap-2.5 rounded-lg border border-line bg-canvas p-[18px] text-left transition enabled:hover:-translate-y-0.5 enabled:hover:border-ink-tertiary disabled:opacity-70"
            >
              <span className="flex size-9 items-center justify-center rounded-sm bg-surface">
                <Icon className="size-[18px]" aria-hidden />
              </span>
              <span className="type-body-m-strong">{title}</span>
              <span className="type-caption text-ink-secondary">“{sample}”</span>
            </button>
          </li>
        ))}
      </ul>
      {resume && (
        <button
          type="button"
          onClick={() => openConversation(resume.id)}
          className="inline-flex max-w-full items-center gap-2.5 rounded-pill border border-line bg-surface py-2 pr-4 pl-2"
        >
          <StatusPill label="PENDING" tone="warning" />
          <span className="truncate type-body-m">Tiếp tục: {resume.title}</span>
          <ArrowUpRight className="size-3.5 shrink-0" aria-hidden />
        </button>
      )}
    </div>
  )
}
