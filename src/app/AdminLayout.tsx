import {
  BarChart3,
  CalendarRange,
  LayoutDashboard,
  LogOut,
  MapPinned,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptText,
  ScanLine,
  ShieldAlert,
  Ticket,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Tooltip } from 'radix-ui'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useMatch } from 'react-router'

import { useAuth } from '@/auth/auth-context'
import '@/design/admin/admin-console-alignment.css'
import '@/design/admin/admin.css'
import '@/design/admin/admin-cosmic.css'
import { CosmicCanvas } from '@/design/CosmicCanvas'
import { Logo, QuantumAtomMark } from '@/design/Logo'
import { QuantumRouteStage } from '@/design/QuantumRouteTransition'
import { TelemetryBar } from '@/design/TelemetryBar'
import { Button } from '@/design/ui/button'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/design/ui/sheet'
import { initials } from '@/lib/initials'

import { CopilotLauncher } from './CopilotLauncher'
import { useCopilotShortcut } from './copilotShortcut'

const groups: { label: string; links: { to: string; label: string; icon: LucideIcon }[] }[] = [
  {
    label: 'Vận hành',
    links: [
      { to: '/admin', label: 'Tổng quan', icon: LayoutDashboard },
      { to: '/admin/reports', label: 'Báo cáo', icon: BarChart3 },
    ],
  },
  {
    label: 'Catalog',
    links: [
      { to: '/admin/users', label: 'Quản lý người dùng', icon: Users },
      { to: '/admin/venues', label: 'Sân & sơ đồ ghế', icon: MapPinned },
      { to: '/admin/events', label: 'Sự kiện & suất diễn', icon: CalendarRange },
    ],
  },
  {
    label: 'Bán vé',
    links: [
      { to: '/admin/orders', label: 'Đơn hàng', icon: ReceiptText },
      { to: '/admin/tickets', label: 'Vé', icon: Ticket },
      { to: '/admin/checkin', label: 'Check-in', icon: ScanLine },
    ],
  },
  { label: 'Hệ thống', links: [{ to: '/admin/audit-logs', label: 'Lịch sử hoạt động / Logs', icon: ShieldAlert }] },
]

const COLLAPSED_KEY = 'vingo.admin.sidebar-collapsed'
function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

function NavTip({ label, show, children }: { label: string; show: boolean; children: React.ReactElement }) {
  if (!show) return children
  return (
    <Tooltip.Root delayDuration={150}>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content side="right" sideOffset={12} className="admin-nav-tip">
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

export function AdminLayout() {
  const { user, logout } = useAuth()
  const venueDetail = useMatch('/admin/venues/:venueId')
  const compact = !!venueDetail && venueDetail.params.venueId !== 'new'
  const [open, setOpen] = useState(false),
    [collapsed, setCollapsed] = useState(readCollapsed)
  const toggle = () => setCollapsed((c) => !c)

  useEffect(() => {
    if (typeof document === 'undefined') return
    document.documentElement.dataset.cosmic = 'true'
  }, [])

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0')
    } catch {
      // Không lưu được thì chỉ mất ghi nhớ giữa các lần mở trang.
    }
  }, [collapsed])

  useCopilotShortcut('/admin/copilot')

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return
      if (event.key.toLowerCase() === 'b') {
        event.preventDefault()
        toggle()
      }
      if (event.key.toLowerCase() === 'k') {
        const input = document.getElementById('admin-search')
        if (input) {
          event.preventDefault()
          input.focus()
        }
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  const navigation = (mini: boolean) => (
    <nav aria-label="Điều hướng quản trị">
      {groups.map((group) => (
        <div key={group.label}>
          <p className="admin-nav-label">{group.label}</p>
          {group.links.map((link) => {
            const Icon = link.icon
            return (
              <NavTip key={link.to} label={link.label} show={mini}>
                <NavLink
                  className="admin-nav-link"
                  to={link.to}
                  end={link.to === '/admin'}
                  aria-label={mini ? link.label : undefined}
                  onClick={() => setOpen(false)}
                >
                  <Icon className="size-[18px] shrink-0 text-cyan-300/85" aria-hidden />
                  <span className="admin-nav-text">{link.label}</span>
                </NavLink>
              </NavTip>
            )
          })}
        </div>
      ))}
    </nav>
  )

  return (
    <Tooltip.Provider>
      <div className="cosmic-theme relative min-h-dvh bg-canvas text-foreground">
        {/* Trường sao 3D, Radar Quỹ Đạo 2126 & Lưới Tọa Độ Thiên Văn phía sau Trạm Quản Trị */}
        <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
          <CosmicCanvas variant="command" density={1.15} className="opacity-85" />
          <div className="cosmic-grid-bg absolute inset-0 opacity-70" />
          <div className="admin-orbital-aurora absolute -top-48 left-1/2 h-[560px] w-[1160px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(34_211_238/0.14),rgb(99_102_241/0.1),transparent)] blur-3xl" />
        </div>

        <TelemetryBar />

        <div
          className={compact ? 'admin admin-venue-console' : 'admin'}
          data-sidebar={collapsed ? 'collapsed' : 'expanded'}
        >
          <a className="sr-only focus:not-sr-only" href="#admin-content">
            Đến nội dung
          </a>
          <aside className="admin-sidebar" data-collapsed={collapsed || undefined}>
            <div className="admin-sidebar-top">
              <Link to="/admin" className="admin-sidebar-brand" aria-label="Vingo Admin · Tổng quan">
                {collapsed ? (
                  <QuantumAtomMark className="admin-brand-gyro size-8" />
                ) : (
                  <div className="flex min-w-0 flex-col">
                    <Logo className="admin-brand-logo" />
                    <span
                      aria-hidden="true"
                      className="mt-1 pl-10 font-mono text-[9px] tracking-[0.22em] text-cyan-300/65 uppercase"
                    >
                      CMD // DECK 2126
                    </span>
                  </div>
                )}
              </Link>
              <NavTip label="Mở rộng" show={collapsed}>
                <button
                  type="button"
                  className="admin-sidebar-toggle"
                  aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
                  aria-expanded={!collapsed}
                  title={collapsed ? undefined : 'Thu gọn'}
                  onClick={toggle}
                >
                  {collapsed ? <PanelLeftOpen size={18} aria-hidden /> : <PanelLeftClose size={18} aria-hidden />}
                </button>
              </NavTip>
            </div>
            {navigation(collapsed)}
            <div className="admin-sidebar-user">
              <NavTip label={user?.full_name ?? 'Quản trị viên'} show={collapsed}>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-pill bg-cyan-400 font-mono text-xs font-bold text-[#020617] shadow-[0_0_16px_rgb(34_211_238/0.4)]">
                  {initials(user?.full_name ?? user?.email ?? 'Admin')}
                </span>
              </NavTip>
              <div className="admin-sidebar-user-text min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">{user?.full_name ?? 'Quản trị viên'}</p>
                <Link to="/events" className="text-xs text-cyan-300/80 hover:underline">
                  {import.meta.env.VITE_USE_MOCK === 'true' ? 'Dữ liệu demo · Về trang mua vé' : user?.email}
                </Link>
              </div>
              <NavTip label="Đăng xuất" show={collapsed}>
                <button
                  type="button"
                  aria-label="Đăng xuất"
                  onClick={() => void logout()}
                  className="rounded-lg p-1.5 text-ink-secondary transition-colors hover:bg-rose-500/15 hover:text-rose-300"
                >
                  <LogOut size={18} aria-hidden />
                </button>
              </NavTip>
            </div>
          </aside>
          <div className="admin-main">
            <div className="admin-mobile-bar">
              <Link to="/admin">
                <Logo />
              </Link>
              <Sheet open={open} onOpenChange={setOpen}>
                <SheetTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="Mở menu quản trị">
                    <Menu />
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="admin-mobile-nav w-72 flex-col">
                  <SheetTitle className="px-3 pt-5 text-foreground">Vingo Admin</SheetTitle>
                  {navigation(false)}
                  <Button className="mt-auto" onClick={() => void logout()}>
                    Đăng xuất
                  </Button>
                </SheetContent>
              </Sheet>
            </div>
            <main id="admin-content">
              <QuantumRouteStage>
                <Outlet />
              </QuantumRouteStage>
            </main>
          </div>
          <CopilotLauncher compact={compact} />
        </div>
      </div>
    </Tooltip.Provider>
  )
}
