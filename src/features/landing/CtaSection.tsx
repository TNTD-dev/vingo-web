import { useNavigate } from 'react-router'

import { AskBar } from '@/design/AskBar'
import { CosmicCanvas } from '@/design/CosmicCanvas'
import { QuantumAtomMark } from '@/design/Logo'
import { useVisible } from '@/lib/hooks'

import { agentPath } from './agentLink'
import { EXAMPLE_PROMPTS } from './prompts'

export function CtaSection() {
  const navigate = useNavigate()
  const [ref, visible] = useVisible<HTMLElement>(0.6)
  return (
    <section
      ref={ref}
      aria-labelledby="cta-title"
      className="cosmic-card cosmic-reticle relative isolate mx-4 overflow-hidden rounded-[30px] px-4 py-24 text-center sm:mx-8 sm:py-28 lg:mx-auto lg:max-w-[1376px] lg:py-[120px]"
    >
      <CosmicCanvas variant="singularity" density={1.2} />
      <div
        aria-hidden
        className="lp-breathe pointer-events-none absolute top-[-12%] left-1/2 h-[78%] w-[88%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgb(34_211_238/0.2),rgb(99_102_241/0.14),transparent)] blur-2xl"
      />

      {/* Con dấu Tinh Đồ Thiên Văn xoay góc trên phải */}
      <div
        aria-hidden
        className="pointer-events-none absolute top-8 right-10 hidden size-32 items-center justify-center lg:flex"
      >
        <svg viewBox="0 0 120 120" className="cosmic-spin-slow size-full">
          <defs>
            <path id="vingo-astro-seal" d="M 60,60 m -44,0 a 44,44 0 1,1 88,0 a 44,44 0 1,1 -88,0" />
          </defs>
          <circle cx="60" cy="60" r="54" stroke="rgb(34 211 238 / 0.25)" strokeDasharray="2 4" fill="none" />
          <text className="fill-cyan-200/65 font-mono text-[8.6px] tracking-[0.2em] uppercase">
            <textPath href="#vingo-astro-seal">VINGO SINGULARITY • QUANTUM AI •</textPath>
          </text>
        </svg>
        <QuantumAtomMark className="absolute size-8" />
      </div>

      <p className="relative inline-flex items-center gap-2 rounded-pill border border-cyan-400/30 bg-cyan-400/10 px-4 py-1.5 font-mono text-[10.5px] tracking-[0.16em] text-cyan-200 uppercase backdrop-blur-md">
        [ LAUNCH_SEQUENCE // SẴN SÀNG KÍCH HOẠT ]
      </p>

      <h2
        id="cta-title"
        className="cosmic-display cosmic-text-platinum relative mx-auto mt-5 max-w-[920px] text-[40px] leading-[1.02] font-bold uppercase sm:text-[68px] lg:text-[88px]"
      >
        Truyền tín hiệu đặt vé đầu tiên.
      </h2>

      <div className="relative mx-auto mt-10 flex max-w-[840px] flex-col items-center sm:mt-12">
        <AskBar
          size="cta"
          sentences={EXAMPLE_PROMPTS}
          idleText="Nhập tọa độ sự kiện hoặc câu hỏi cho Lõi AI…"
          typing={visible}
          focusOnTyping
          onSubmit={(q) => void navigate(agentPath(q))}
        />
        <p className="mt-5 font-mono text-[11px] tracking-[0.1em] text-ink-secondary uppercase">
          [ CHẾ ĐỘ AN TOÀN: XEM TRƯỚC TỌA ĐỘ GHẾ & BIỂU PHÍ TRƯỚC KHI KHÓA CHỖ ]
        </p>
      </div>
    </section>
  )
}
