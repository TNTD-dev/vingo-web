import { Armchair, ArrowUpRight, Cpu, Search, Ticket } from 'lucide-react'
import { useEffect } from 'react'
import { useOutletContext } from 'react-router'

import { useAuth } from '@/auth/auth-context'
import { QuantumAtomMark } from '@/design/Logo'
import { StatusPill } from '@/design/StatusPill'
import { ChatInput } from '@/features/chat/ChatInput'
import type { WelcomeApi } from '@/features/chat/ChatPage'

const SUGGESTIONS = [
  { icon: Search, tag: 'MOD // 01', title: 'Quét sự kiện', sample: 'Cuối tuần này Sài Gòn có gì vui?' },
  { icon: Armchair, tag: 'MOD // 02', title: 'Giải ma trận ghế', sample: '2 ghế liền nhau gần sân khấu' },
  { icon: Ticket, tag: 'MOD // 03', title: 'Truy xuất Photon QR', sample: 'Vé trận HAGL của tôi ở cổng nào?' },
] as const

/** Màn chào Buồng Lái Trí Tuệ Lượng Tử (/vingo): Lõi phản ứng đa quỹ đạo + Bảng lệnh Nơ-ron. */
export function AgentWelcome({ send, canSend, onTypingChange, resume, openConversation }: WelcomeApi) {
  const { user } = useAuth()
  const name = user?.full_name?.trim().split(/\s+/).at(-1)
  const outlet = useOutletContext<{ setBackdrop?: (on: boolean) => void } | undefined>()
  const setBackdrop = outlet?.setBackdrop
  useEffect(() => {
    setBackdrop?.(true)
    return () => setBackdrop?.(false)
  }, [setBackdrop])
  return (
    <div className="mx-auto flex w-full max-w-[920px] flex-col items-center gap-6 sm:gap-7">
      {/* Lõi Phản Ứng AI 3 Quỹ Đạo Xoay 360° */}
      <div className="relative flex flex-col items-center">
        <div
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-1/2 size-52 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-400/20 blur-3xl"
        />
        <div className="relative flex size-[126px] items-center justify-center rounded-full border border-cyan-400/30 bg-[#030818]/85 shadow-[0_0_54px_rgb(34_211_238/0.28)] sm:size-[142px]">
          <svg viewBox="0 0 140 140" className="cosmic-spin-reverse absolute inset-0 size-full" aria-hidden>
            <circle cx="70" cy="70" r="64" stroke="rgb(34 211 238 / 0.28)" strokeDasharray="3 6" fill="none" />
            <circle cx="70" cy="70" r="52" stroke="rgb(129 140 248 / 0.25)" strokeWidth="1" fill="none" />
          </svg>
          <QuantumAtomMark className="cosmic-spin-slow size-16 drop-shadow-[0_0_20px_rgb(34_211_238/0.7)] sm:size-20" />
        </div>
        <span className="mt-4 inline-flex items-center gap-2 rounded-pill border border-cyan-400/30 bg-cyan-400/10 px-3.5 py-1 font-mono text-[10px] tracking-[0.16em] text-cyan-200 uppercase">
          <Cpu className="size-3 text-cyan-300" aria-hidden />
          NEURAL CORE v4.2 // ONLINE · 0.012s
        </span>
      </div>

      <div className="flex flex-col items-center gap-2.5 text-center">
        <h1 className="cosmic-display cosmic-text-platinum text-3xl font-bold tracking-[-0.02em] uppercase sm:text-5xl">
          {name ? `Chào ${name}, mình là Vingo!` : 'Chào bạn, mình là Vingo!'}
        </h1>
        <p className="max-w-[640px] text-sm leading-relaxed text-ink-secondary sm:text-base">
          Truyền yêu cầu bằng ngôn ngữ tự nhiên — hệ thống tự động phân tích suất diễn, giải ma trận ghế liền kề trên sơ
          đồ vector 2D và kích hoạt khóa nguyên tử 600 giây.
        </p>
      </div>

      <ChatInput
        label="Bắt đầu trò chuyện với Vingo"
        placeholder="Truyền lệnh cho Lõi AI: “2 vé HAGL cuối tuần, khán đài B ngồi cạnh nhau”"
        onSend={send}
        onTypingChange={onTypingChange}
        canSend={canSend}
        className="max-w-[760px]"
      />

      <ul className="grid w-full max-w-[760px] gap-3.5 sm:grid-cols-3">
        {SUGGESTIONS.map(({ icon: Icon, tag, title, sample }) => (
          <li key={title}>
            <button
              type="button"
              disabled={!canSend}
              onClick={() => send(sample)}
              className="cosmic-card cosmic-card-interactive cosmic-reticle flex h-full w-full flex-col items-start gap-2.5 rounded-[18px] p-5 text-left disabled:opacity-65"
            >
              <div className="flex w-full items-center justify-between">
                <span className="flex size-9 items-center justify-center rounded-[10px] border border-cyan-400/28 bg-cyan-400/10 text-cyan-300">
                  <Icon className="size-[18px]" aria-hidden />
                </span>
                <span className="font-mono text-[10px] tracking-[0.12em] text-cyan-300/75">{tag}</span>
              </div>
              <span className="cosmic-display text-[16px] font-bold text-foreground uppercase">{title}</span>
              <span className="type-caption text-ink-secondary">“{sample}”</span>
            </button>
          </li>
        ))}
      </ul>

      {resume && (
        <button
          type="button"
          onClick={() => openConversation(resume.id)}
          className="cosmic-pill-dark inline-flex max-w-full items-center gap-2.5 rounded-pill py-2 pr-4 pl-2"
        >
          <StatusPill label="PENDING" tone="warning" />
          <span className="truncate type-body-m text-foreground">Tiếp tục phiên: {resume.title}</span>
          <ArrowUpRight className="size-3.5 shrink-0 text-cyan-300" aria-hidden />
        </button>
      )}
    </div>
  )
}
