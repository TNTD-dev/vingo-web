import { Bell, Sparkles } from 'lucide-react'
import { Link, NavLink } from 'react-router'

import { useAuth } from '@/auth/auth-context'
import { Logo } from '@/design/Logo'
import { cn } from '@/lib/cn'

const LINKS = [
  { to: '/events', label: 'Khám phá' },
  { to: '/tickets', label: 'Vé của tôi' },
  { to: '/orders', label: 'Đơn hàng' },
] as const

function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '')).toUpperCase()
}

/** AppNav của Agent mode (/vingo): giao diện kính vũ trụ đồng bộ GRAINZ × AtomAI. */
export function AppNav() {
  const { user } = useAuth()
  const name = user?.full_name ?? user?.email ?? ''
  return (
    <nav
      aria-label="Điều hướng chính"
      className="relative z-20 flex items-center justify-between gap-3 px-3 pt-3 sm:px-6 sm:pt-4"
    >
      <div className="cosmic-nav-pill flex min-w-0 items-center gap-6 rounded-pill py-1.5 pr-4 pl-4 lg:pr-6">
        <Link to="/" className="flex items-center gap-2 py-0.5" aria-label="Vingo, về trang chủ">
          <Logo />
        </Link>
        <span className="hidden items-center gap-1.5 rounded-pill border border-agent/30 bg-agent/12 px-3 py-1 type-mono-small text-agent sm:inline-flex">
          <Sparkles className="size-3" aria-hidden />
          NEURAL AGENT
        </span>
        <ul className="hidden items-center gap-1.5 lg:flex">
          {LINKS.map((l) => (
            <li key={l.label}>
              <NavLink
                to={l.to}
                className={({ isActive }) =>
                  cn(
                    'rounded-pill px-3.5 py-1.5 type-body-m transition-colors',
                    isActive
                      ? 'bg-white/12 text-foreground'
                      : 'text-ink-secondary hover:bg-white/[0.05] hover:text-foreground',
                  )
                }
              >
                {l.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex shrink-0 items-center gap-2.5">
        <button
          type="button"
          disabled
          aria-label="Thông báo (sắp có)"
          className="cosmic-nav-pill hidden size-12 items-center justify-center rounded-pill text-ink-secondary opacity-65 sm:flex"
        >
          <Bell className="size-[18px]" aria-hidden />
        </button>
        {user ? (
          <Link
            to="/me"
            className="cosmic-nav-pill flex h-12 items-center gap-2.5 rounded-pill p-1.5 transition-colors hover:border-white/25 sm:pr-4"
            aria-label="Tài khoản"
          >
            <span className="flex size-9 items-center justify-center rounded-pill bg-agent type-mono-small font-medium text-on-ink shadow-[0_0_16px_rgb(198_242_78/0.35)]">
              {initials(name)}
            </span>
            <span className="hidden type-body-m-strong text-foreground sm:inline">{name}</span>
          </Link>
        ) : (
          <Link
            to="/login"
            className="cosmic-pill-light flex h-12 items-center rounded-pill px-5 text-[13px] font-medium tracking-[0.04em] uppercase"
          >
            Đăng nhập
          </Link>
        )}
      </div>
    </nav>
  )
}
