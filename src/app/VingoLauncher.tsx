import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'

import { QuantumAtomMark } from '@/design/Logo'
import { AGENT_PATH } from '@/features/landing/agentLink'
import { cn } from '@/lib/cn'

import { isLauncherHidden } from './launcherRoutes'
import './vingo-launcher.css'

const INVITE_MS = 4000
const SEEN_KEY = 'vingo-launcher-invited'

function invitedThisSession(): boolean {
  try {
    if (sessionStorage.getItem(SEEN_KEY)) return true
    sessionStorage.setItem(SEEN_KEY, '1')
  } catch {
    // sessionStorage bị chặn
  }
  return false
}

/** Quả Cầu Lõi Lượng Tử nổi góc dưới phải các trang Buyer, dẫn thẳng vào Buồng Lái AI. */
export function VingoLauncher() {
  const { pathname } = useLocation()
  const [inviting, setInviting] = useState(() => !invitedThisSession())
  const [hover, setHover] = useState(false)

  useEffect(() => {
    if (!inviting) return
    const t = setTimeout(() => setInviting(false), INVITE_MS)
    return () => clearTimeout(t)
  }, [inviting])

  if (isLauncherHidden(pathname)) return null

  const open = inviting || hover
  return (
    <Link
      to={AGENT_PATH}
      aria-label="Mở Vingo — để Vingo đặt vé giúp bạn"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      className="group fixed right-4 bottom-4 z-40 block rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring sm:right-7 sm:bottom-7"
    >
      <span
        aria-hidden
        data-open={open}
        className={cn(
          'vl-bubble cosmic-terminal absolute right-[calc(100%+10px)] bottom-[18px] flex flex-col gap-0.5 rounded-[16px] rounded-br-[4px] px-4 py-3 text-foreground',
          !open && 'pointer-events-none',
        )}
      >
        <span className="font-mono text-[9.5px] tracking-[0.14em] text-cyan-300 uppercase">NEURAL_CORE // ONLINE</span>
        <span className="type-body-m-strong whitespace-nowrap text-foreground">
          {hover ? 'Mở Vingo →' : 'Để Vingo đặt cho nè!'}
        </span>
        <span className="type-caption whitespace-nowrap text-ink-secondary">
          {hover ? 'Kích hoạt buồng lái AI' : 'Truyền một tín hiệu, AI khóa ghế ngay'}
        </span>
      </span>

      <span className="relative flex size-[68px] items-center justify-center rounded-full border border-cyan-400/45 bg-[#040a1a]/90 shadow-[0_0_36px_rgb(34_211_238/0.4)] backdrop-blur-xl transition-transform duration-300 group-hover:scale-110 sm:size-[76px]">
        <span
          aria-hidden
          className="cosmic-spin-reverse pointer-events-none absolute inset-1 rounded-full border border-dashed border-cyan-300/35"
        />
        <QuantumAtomMark className="cosmic-spin-slow size-10 drop-shadow-[0_0_16px_rgb(34_211_238/0.75)] sm:size-11" />
      </span>
    </Link>
  )
}
