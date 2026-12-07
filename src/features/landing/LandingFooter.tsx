import { ChevronsRight, Cpu } from 'lucide-react'
import { useRef, type FormEvent } from 'react'
import { Link } from 'react-router'

import { IconSweep } from '@/design/IconSweep'
import { Logo } from '@/design/Logo'
import { usePrefersReducedMotion, useScrollProgress } from '@/lib/hooks'

const COLUMNS: { title: string; links: { label: string; to: string }[] }[] = [
  {
    title: 'Phân khu',
    links: [
      { label: 'Bóng đá', to: '/events?category=FOOTBALL' },
      { label: 'Concert', to: '/events?category=CONCERT' },
      { label: 'Sân khấu', to: '/events?category=THEATER' },
      { label: 'Sự kiện khác', to: '/events' },
    ],
  },
  {
    title: 'Trạm cá nhân',
    links: [
      { label: 'Vé của tôi', to: '/tickets' },
      { label: 'Đơn hàng', to: '/orders' },
      { label: 'Hồ sơ', to: '/me' },
      { label: 'Neural Console', to: '/vingo' },
    ],
  },
  {
    title: 'Tài liệu',
    links: [{ label: 'Thông số vận hành', to: '/#faq' }],
  },
]
const STATIC_SUPPORT = ['Điều khoản giao thức', 'Mã hóa dữ liệu', 'Trạm hỗ trợ']

export function LandingFooter() {
  const reduced = usePrefersReducedMotion()
  const ref = useScrollProgress<HTMLElement>({ startAt: 1, endAt: 0.2, enabled: !reduced, fallback: 1 })
  const mailRef = useRef<HTMLInputElement>(null)

  const subscribe = (e: FormEvent) => {
    e.preventDefault()
    mailRef.current?.setCustomValidity('Tính năng nhận tin sắp có')
    mailRef.current?.reportValidity()
    mailRef.current?.setCustomValidity('')
  }

  return (
    <footer
      ref={ref}
      className="relative mx-auto mt-12 flex w-full max-w-[1440px] flex-col gap-14 overflow-hidden px-5 pt-16 sm:px-8 lg:px-12"
    >
      <div className="cosmic-card cosmic-reticle grid gap-10 rounded-[26px] p-7 sm:p-10 lg:grid-cols-[1.15fr_1.4fr_0.85fr] lg:gap-12">
        <div className="flex flex-col items-start gap-5">
          <Link to="/" aria-label="Vingo, trang chủ">
            <Logo />
          </Link>
          <p className="max-w-[340px] type-body-m text-ink-secondary">
            Hệ điều hành đặt vé sự kiện ứng dụng trí tuệ nhân tạo lượng tử. Khóa nguyên tử 600 giây, cổng mã hóa VNPay,
            vé quang học Photon QR.
          </p>
          <form
            onSubmit={subscribe}
            className="flex w-full max-w-[360px] items-center gap-2 rounded-[14px] border border-cyan-400/25 bg-[#020614] py-1.5 pr-1.5 pl-4 focus-within:border-cyan-300"
          >
            <input
              ref={mailRef}
              type="email"
              aria-label="Email nhận tin"
              placeholder="tinhieu@ten-mien.vn"
              className="min-w-0 flex-1 bg-transparent font-mono text-[12px] text-foreground outline-none placeholder:text-ink-tertiary"
            />
            <button
              type="submit"
              className="cosmic-pill-light group flex shrink-0 items-center gap-1.5 rounded-[10px] px-3.5 py-2.5 font-mono text-[11px] font-bold uppercase"
            >
              <IconSweep className="size-4">
                <ChevronsRight className="size-4" />
              </IconSweep>
              Nhận tín hiệu
            </button>
          </form>
        </div>

        <nav
          aria-label="Chân trang"
          className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:border-x lg:border-cyan-400/15 lg:px-10"
        >
          {COLUMNS.map((col) => (
            <div key={col.title} className="flex flex-col gap-3.5">
              <p className="font-mono text-[10.5px] tracking-[0.15em] text-cyan-300 uppercase">{`// ${col.title}`}</p>
              {col.links.map((l) => (
                <Link
                  key={l.label}
                  to={l.to}
                  className="type-body-m text-ink-secondary transition-colors hover:text-cyan-200"
                >
                  {l.label}
                </Link>
              ))}
              {col.title === 'Tài liệu' &&
                STATIC_SUPPORT.map((t) => (
                  <span key={t} className="type-body-m text-ink-tertiary">
                    {t}
                  </span>
                ))}
            </div>
          ))}
        </nav>

        <div className="flex flex-col justify-between gap-4 rounded-[18px] border border-cyan-400/18 bg-[#030716]/85 p-5">
          <div className="flex items-center gap-2 text-cyan-300">
            <Cpu className="size-4" aria-hidden />
            <span className="font-mono text-[10px] tracking-[0.15em]">SYSTEM_DIAGNOSTICS</span>
          </div>
          <div className="space-y-2 font-mono text-[11px]">
            <div className="flex justify-between">
              <span className="text-ink-tertiary">UPTIME</span>
              <span className="text-emerald-300">99.998%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-tertiary">VECTOR ENGINE</span>
              <span className="text-cyan-200">60.0 FPS</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-tertiary">SECURITY</span>
              <span className="text-indigo-300">TLS 1.3 / VNPAY</span>
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-cyan-400/15 pt-3">
            <span className="font-mono text-[10px] text-ink-tertiary">NODE // VN-01</span>
            <Link to="/vingo" className="font-mono text-[10.5px] font-semibold text-cyan-300 hover:underline">
              OPEN CONSOLE →
            </Link>
          </div>
        </div>
      </div>

      {/* Khối Chữ Khổng Lồ Quang Phổ Lượng Tử */}
      <div
        aria-hidden
        className="relative -mb-[0.04em] flex h-[clamp(110px,21vw,290px)] items-start justify-center overflow-hidden"
      >
        <span
          className="cosmic-display bg-linear-to-b from-cyan-200/80 via-indigo-300/25 to-transparent bg-clip-text text-[clamp(110px,26vw,380px)] leading-[0.82] font-bold tracking-[0.04em] whitespace-nowrap text-transparent uppercase select-none"
          style={{ transform: 'translateY(calc((1 - var(--p, 1)) * 110px))' }}
        >
          VINGO
        </span>
      </div>
    </footer>
  )
}
