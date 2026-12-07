import { Bell, Search, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'

import { useAuth } from '@/auth/auth-context'
import { Logo } from '@/design/Logo'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/design/ui/dropdown-menu'
import { cn } from '@/lib/cn'
import { initials } from '@/lib/initials'

import { NotificationsMenu } from './NotificationsMenu'

/*
 * Thanh điều hướng buyer chuẩn GRAINZ × AtomAI:
 * Floating Frosted Glass Pill (blur 44px, viền ánh bạc 1px, chỉ báo tab phát sáng).
 */

type Tab = { label: string; to: string; isActive: (path: string) => boolean }

const TABS: Tab[] = [
  { label: 'Khám phá', to: '/events', isActive: (p) => p.startsWith('/events') },
  {
    label: 'Vé của tôi',
    to: '/tickets',
    isActive: (p) => p.startsWith('/tickets') || /^\/orders\/[^/]+\/success$/.test(p),
  },
  { label: 'Đơn hàng', to: '/orders', isActive: (p) => p.startsWith('/orders') && !/\/success$/.test(p) },
]

const pill = 'rounded-pill cosmic-nav-pill'
const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-ring'

function Tabs() {
  const { pathname } = useLocation()
  const activeRef = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [pathname])
  return (
    <nav aria-label="Điều hướng chính" className="flex items-center gap-1.5">
      {TABS.map((t) => {
        const active = t.isActive(pathname)
        return (
          <Link
            key={t.label}
            ref={active ? activeRef : undefined}
            to={t.to}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative flex shrink-0 items-center gap-2 rounded-pill px-4 py-2 text-[13px] tracking-[0.04em] whitespace-nowrap uppercase transition-all duration-200',
              focusRing,
              active
                ? 'qm-nav-tab-active border border-cyan-400/45 bg-cyan-400/16 font-semibold text-cyan-100 shadow-[inset_0_1px_0_rgb(186_230_253/0.28),0_0_22px_rgb(34_211_238/0.22)]'
                : 'font-medium text-ink-secondary hover:bg-white/[0.05] hover:text-foreground',
            )}
          >
            {active && <span aria-hidden className="size-1.5 rounded-full bg-cyan-300 shadow-[0_0_8px_#22d3ee]" />}
            {t.label}
          </Link>
        )
      })}
    </nav>
  )
}

const SEARCH_SCOPES = [
  { path: '/tickets', placeholder: 'Tìm trong vé của tôi' },
  { path: '/orders', placeholder: 'Tìm trong đơn hàng' },
]

function SearchBox({ wide, focusOnMount, onDone }: { wide?: boolean; focusOnMount?: boolean; onDone?: () => void }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const scope = SEARCH_SCOPES.find((s) => pathname === s.path)
  const [q, setQ] = useState(scope ? (params.get('q') ?? '') : '')
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (focusOnMount) inputRef.current?.focus()
  }, [focusOnMount])
  function submit(e: FormEvent) {
    e.preventDefault()
    const query = q.trim()
    if (scope) {
      const next = new URLSearchParams(params)
      if (query) next.set('q', query)
      else next.delete('q')
      navigate({ pathname: scope.path, search: next.toString() }, { replace: true })
    } else {
      navigate(query ? `/events?q=${encodeURIComponent(query)}` : '/events')
    }
    onDone?.()
  }
  return (
    <search>
      <form
        onSubmit={submit}
        className={cn(
          pill,
          'flex h-12 items-center gap-2.5 px-[18px] transition-colors focus-within:border-agent/50 focus-within:ring-2 focus-within:ring-ring',
          wide ? 'w-full' : 'shrink-0',
        )}
      >
        <Search className="size-[17px] shrink-0 text-ink-secondary" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={scope?.placeholder ?? 'Tìm sự kiện'}
          aria-label={scope?.placeholder ?? 'Tìm sự kiện'}
          ref={inputRef}
          className={cn(
            'appearance-none bg-transparent type-body-m text-foreground outline-none placeholder:text-ink-tertiary [&::-webkit-search-cancel-button]:hidden',
            wide ? 'min-w-0 flex-1' : 'w-24 [transition:width_200ms_ease] focus:w-48',
          )}
        />
      </form>
    </search>
  )
}

function IconButton({
  label,
  children,
  to,
  onClick,
  pressed,
}: {
  label: string
  children: ReactNode
  to?: string
  onClick?: () => void
  pressed?: boolean
}) {
  const cls = cn(
    pill,
    focusRing,
    'flex size-12 shrink-0 items-center justify-center text-ink-secondary transition-colors hover:border-white/25 hover:text-foreground',
  )
  return to ? (
    <Link to={to} aria-label={label} className={cls}>
      {children}
    </Link>
  ) : (
    <button type="button" aria-label={label} aria-expanded={pressed} onClick={onClick} className={cls}>
      {children}
    </button>
  )
}

/** Pill tài khoản; landing dùng chung để đồng nhất khắp ứng dụng. */
export function UserPill() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  if (!user) {
    return (
      <Link
        to="/login"
        className={cn(
          'cosmic-pill-light rounded-pill',
          focusRing,
          'flex h-12 shrink-0 items-center px-5 text-[13px] font-medium tracking-[0.04em] uppercase',
        )}
      >
        Đăng nhập
      </Link>
    )
  }

  const name = user.full_name || user.email || ''
  const item = (to: string, label: ReactNode) => (
    <DropdownMenuItem onSelect={() => navigate(to)}>{label}</DropdownMenuItem>
  )
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          pill,
          focusRing,
          'flex h-12 shrink-0 items-center gap-2.5 p-1.5 transition-colors hover:border-white/25 lg:pr-4',
        )}
        aria-label="Tài khoản"
      >
        <span className="flex size-9 items-center justify-center rounded-pill bg-agent type-mono-small font-medium text-on-ink shadow-[0_0_16px_rgb(198_242_78/0.35)]">
          {initials(name)}
        </span>
        <span className="hidden max-w-40 truncate type-body-m-strong text-foreground lg:inline">{name}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="min-w-52 rounded-md border-white/12 bg-surface/95 backdrop-blur-2xl"
      >
        {user.role === 'ADMIN' && item('/admin', 'Quản trị')}
        {item('/me', 'Hồ sơ')}
        {item('/me/security', 'Tài khoản & bảo mật')}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void logout()}>Đăng xuất</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function AppNav() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const agent = pathname.startsWith('/vingo')
  const [openAt, setOpenAt] = useState<string>()
  const searchOpen = openAt === pathname

  return (
    <header className="relative z-30 mx-auto w-full max-w-[1376px]">
      <div className="flex items-center justify-between gap-2.5">
        <div className={cn(pill, 'flex shrink-0 items-center gap-6 py-1.5 pr-3 pl-4 xl:pr-4')}>
          <Link to="/" aria-label="Vingo — trang chủ" className={cn('rounded-sm py-0.5', focusRing)}>
            <Logo />
          </Link>
          <div className="hidden xl:block">
            <Tabs />
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {!agent && (
            <Link
              to="/vingo"
              className={cn(
                'cosmic-pill-dark hidden h-12 items-center gap-2 rounded-pill px-4 font-mono text-[11px] tracking-[0.1em] text-cyan-300 uppercase sm:inline-flex',
                focusRing,
              )}
            >
              <Sparkles className="size-3.5 text-cyan-300" aria-hidden />
              <span>NEURAL AI</span>
            </Link>
          )}
          {!agent && (
            <>
              <div className="hidden md:block">
                <SearchBox />
              </div>
              <div className="md:hidden">
                <IconButton
                  label={SEARCH_SCOPES.find((x) => x.path === pathname)?.placeholder ?? 'Tìm sự kiện'}
                  pressed={searchOpen}
                  onClick={() => setOpenAt(searchOpen ? undefined : pathname)}
                >
                  <Search className="size-[18px]" aria-hidden />
                </IconButton>
              </div>
            </>
          )}
          {user ? (
            <NotificationsMenu />
          ) : (
            <IconButton label="Thông báo" to="/login">
              <Bell className="size-[18px]" aria-hidden />
            </IconButton>
          )}
          <UserPill />
        </div>
      </div>

      {!agent && searchOpen && (
        <div className="mt-2.5 md:hidden">
          <SearchBox wide focusOnMount onDone={() => setOpenAt(undefined)} />
        </div>
      )}

      <div className="mt-2.5 flex [scrollbar-width:none] items-center gap-2.5 overflow-x-auto xl:hidden">
        <div className={cn(pill, 'flex h-12 shrink-0 items-center px-2')}>
          <Tabs />
        </div>
      </div>
    </header>
  )
}
