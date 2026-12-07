import { Sparkles } from 'lucide-react'
import { Link } from 'react-router'

import { useAuth } from '@/auth/auth-context'
import { AdminNotifications } from '@/design/admin/AdminNotifications'
import { Logo } from '@/design/Logo'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/design/ui/dropdown-menu'
import { cn } from '@/lib/cn'
import { initials } from '@/lib/initials'

/** Thanh điều hướng trên của màn Admin Copilot: đồng bộ giao diện kính không gian Orbital HUD. */
export function AdminNav({ mode }: { mode: 'admin' | 'copilot' }) {
  const { user, logout } = useAuth()
  const name = user?.full_name ?? user?.email ?? ''
  return (
    <nav
      aria-label="Điều hướng quản trị"
      className="relative z-20 flex items-center justify-between gap-3 px-3 pt-2 sm:px-6 sm:pt-3"
    >
      <Link
        to="/admin"
        aria-label="Vingo Admin, về màn quản trị"
        className="cosmic-nav-pill flex min-w-0 shrink-0 items-center gap-3 rounded-pill p-2 sm:py-1.5 sm:pr-3.5 sm:pl-4"
      >
        <Logo />
        <span className="hidden items-center gap-1.5 rounded-pill border border-cyan-400/35 bg-cyan-400/12 px-2.5 py-1 font-mono text-[10px] tracking-[0.12em] text-cyan-200 uppercase sm:inline-flex">
          <span aria-hidden className="size-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
          Admin
        </span>
      </Link>

      <div className="flex shrink-0 items-center gap-2.5">
        <fieldset aria-label="Chế độ quản trị" className="cosmic-nav-pill flex items-center gap-1 rounded-pill p-1">
          <Link
            to="/admin"
            aria-current={mode === 'admin' ? 'page' : undefined}
            className={cn(
              'rounded-pill px-3.5 py-2 font-mono text-[11px] font-semibold tracking-[0.08em] uppercase transition-all sm:px-4',
              mode === 'admin'
                ? 'bg-linear-to-r from-cyan-300 to-indigo-300 text-[#020617] shadow-[0_0_20px_rgb(34_211_238/0.35)]'
                : 'text-ink-secondary hover:text-foreground',
            )}
          >
            Quản trị
          </Link>
          <Link
            to="/admin/copilot"
            aria-current={mode === 'copilot' ? 'page' : undefined}
            className={cn(
              'flex items-center gap-1.5 rounded-pill px-3.5 py-2 font-mono text-[11px] font-semibold tracking-[0.08em] uppercase transition-all sm:px-4',
              mode === 'copilot'
                ? 'bg-linear-to-r from-cyan-300 to-indigo-300 text-[#020617] shadow-[0_0_20px_rgb(34_211_238/0.35)]'
                : 'text-ink-secondary hover:text-foreground',
            )}
          >
            <Sparkles className="size-3.5" aria-hidden />
            Copilot
          </Link>
        </fieldset>

        <AdminNotifications triggerClassName="cosmic-nav-pill relative hidden size-12 cursor-pointer items-center justify-center rounded-pill text-cyan-200 transition-colors hover:border-cyan-400/55 hover:text-white sm:flex" />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Tài khoản"
              className="cosmic-nav-pill flex h-12 items-center gap-2.5 rounded-pill p-1.5 transition-colors hover:border-cyan-400/50 sm:pr-4"
            >
              <span className="flex size-9 items-center justify-center rounded-pill bg-cyan-400 font-mono text-[11px] font-bold text-[#020617] shadow-[0_0_16px_rgb(34_211_238/0.4)]">
                {initials(name)}
              </span>
              <span className="hidden max-w-40 truncate type-body-m-strong text-foreground sm:inline">{name}</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            sideOffset={8}
            collisionPadding={12}
            className="max-w-[calc(100vw-24px)] min-w-52 border-cyan-400/22 bg-[#070e20]/95 backdrop-blur-2xl"
          >
            <DropdownMenuLabel className="grid gap-1 break-words">
              <strong>{name}</strong>
              <span className="text-ink-secondary">{user?.email}</span>
              <span className="type-mono-small text-cyan-300">Admin</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/me">Hồ sơ của tôi</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/admin">Về màn quản trị</Link>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void logout()}>Đăng xuất</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </nav>
  )
}
