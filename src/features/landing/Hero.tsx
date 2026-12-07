import { Activity, ArrowUpRight, Compass, Cpu, Radio, ShieldCheck, Sparkles, Terminal } from 'lucide-react'
import { useRef, type PointerEvent } from 'react'
import { Link, useNavigate } from 'react-router'

import { UserPill } from '@/app/AppNav'
import { AskBar } from '@/design/AskBar'
import { CosmicCanvas } from '@/design/CosmicCanvas'
import { Logo } from '@/design/Logo'
import { usePrefersReducedMotion } from '@/lib/hooks'

import { agentPath } from './agentLink'
import { EXAMPLE_PROMPTS, HERO_CHIPS } from './prompts'

const NAV = [
  { to: '/events', label: 'Khám phá' },
  { to: '/tickets', label: 'Vé của tôi' },
  { to: '/orders', label: 'Đơn hàng' },
]

const ORBITAL_SECTORS = [
  'SECTOR // V.LEAGUE 1',
  'ARENA // MỸ ĐÌNH NATIONAL STADIUM',
  'SIGNAL // LIVE SYMPHONY & CONCERT',
  'STAGE // NHÀ HÁT LỚN',
  'TOURNAMENT // CÚP QUỐC GIA',
  'NEXUS // E-SPORTS CHAMPIONSHIP',
  'PROTOCOL // VNPAY TLS-1.3',
  'MATRIX // PHOTON QR E-PASS',
]

function Navbar() {
  return (
    <nav
      aria-label="Điều hướng chính"
      className="relative z-30 mx-auto flex w-full max-w-[1376px] items-center justify-between gap-3"
    >
      <div className="cosmic-nav-pill flex items-center gap-6 rounded-pill py-1.5 pr-4 pl-4 lg:pr-6">
        <Link
          to="/"
          aria-label="Vingo, trang chủ"
          className="rounded-sm py-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Logo />
        </Link>
        <div className="hidden h-4 w-px bg-cyan-400/20 lg:block" />
        <div className="hidden items-center gap-1 lg:flex">
          {NAV.map((n) => (
            <Link
              key={n.label}
              to={n.to}
              className="rounded-pill px-3.5 py-1.5 font-mono text-[11px] font-medium tracking-[0.1em] text-ink-secondary uppercase transition-colors hover:bg-cyan-400/10 hover:text-cyan-200"
            >
              {n.label}
            </Link>
          ))}
          <a
            href="#faq"
            className="rounded-pill px-3.5 py-1.5 font-mono text-[11px] font-medium tracking-[0.1em] text-ink-secondary uppercase transition-colors hover:bg-cyan-400/10 hover:text-cyan-200"
          >
            Thông số
          </a>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <Link
          to="/vingo"
          className="cosmic-pill-dark hidden h-12 items-center gap-2 rounded-pill px-4 font-mono text-[11px] tracking-[0.12em] text-cyan-300 uppercase sm:inline-flex"
        >
          <Cpu className="size-3.5 text-cyan-300" aria-hidden />
          <span>NEURAL CONSOLE</span>
        </Link>
        <UserPill />
      </div>

      <ul className="cosmic-nav-pill absolute top-full left-0 mt-3 flex items-center gap-1 rounded-pill p-1 lg:hidden">
        {NAV.map((n) => (
          <li key={n.label}>
            <Link
              to={n.to}
              className="block rounded-pill px-3.5 py-1.5 font-mono text-[10px] tracking-[0.08em] text-ink-secondary uppercase transition-colors hover:bg-cyan-400/10 hover:text-foreground"
            >
              {n.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** Module Radar Quét Ghế Sân Vận Động 360° Thời Gian Thực */
function OrbitalRadarModule() {
  return (
    <div className="cosmic-terminal cosmic-reticle relative overflow-hidden rounded-[22px] p-4">
      <div className="flex items-center justify-between border-b border-cyan-400/15 pb-2.5 font-mono text-[10px] tracking-[0.12em]">
        <span className="flex items-center gap-2 text-cyan-300">
          <Radio className="size-3.5" aria-hidden />
          SECTOR_RADAR // 2D VECTOR SCAN
        </span>
        <span className="text-ink-tertiary">AZIMUTH 248.4°</span>
      </div>

      <div className="mt-3 flex items-center gap-4">
        {/* Đĩa Radar SVG Quét Tia Xoay */}
        <div className="relative size-[116px] shrink-0 overflow-hidden rounded-full border border-cyan-400/30 bg-[#020614]">
          <svg viewBox="0 0 120 120" className="size-full" aria-hidden>
            <circle cx="60" cy="60" r="52" stroke="rgb(56 189 248 / 0.18)" strokeWidth="1" fill="none" />
            <circle
              cx="60"
              cy="60"
              r="36"
              stroke="rgb(56 189 248 / 0.2)"
              strokeWidth="1"
              strokeDasharray="3 3"
              fill="none"
            />
            <circle cx="60" cy="60" r="18" stroke="rgb(129 140 248 / 0.28)" strokeWidth="1" fill="none" />
            <line x1="60" y1="4" x2="60" y2="116" stroke="rgb(56 189 248 / 0.14)" strokeWidth="0.8" />
            <line x1="4" y1="60" x2="116" y2="60" stroke="rgb(56 189 248 / 0.14)" strokeWidth="0.8" />
            {/* Điểm ghế mục tiêu được khóa */}
            <circle cx="82" cy="40" r="3" fill="#22d3ee" />
            <circle cx="88" cy="43" r="3" fill="#c6f24e" />
            <circle cx="85" cy="41.5" r="9" stroke="#22d3ee" strokeOpacity="0.6" strokeWidth="1" fill="none" />
            <circle cx="38" cy="76" r="2" fill="#818cf8" opacity="0.7" />
          </svg>
          {/* Tia quét conic xoay 360 */}
          <div
            aria-hidden
            className="cosmic-radar-sweep pointer-events-none absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,transparent_0deg,transparent_285deg,rgb(34_211_238/0.38)_360deg)]"
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2 font-mono text-[10.5px]">
          <div className="flex items-center justify-between rounded-lg border border-cyan-400/20 bg-cyan-400/[0.06] px-2.5 py-1.5">
            <span className="text-ink-secondary">TARGET CLUSTER</span>
            <span className="font-semibold text-cyan-300">KHU A1 · [07, 08]</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-1.5">
              <p className="text-[9px] text-ink-tertiary">NODES SCANNED</p>
              <p className="mt-0.5 text-foreground">24,820 GHẾ</p>
            </div>
            <div className="rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-1.5">
              <p className="text-[9px] text-ink-tertiary">VIEW SCORE</p>
              <p className="mt-0.5 text-[#c6f24e]">99.4% OPTIMAL</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function Hero() {
  const navigate = useNavigate()
  const reduced = usePrefersReducedMotion()
  const rootRef = useRef<HTMLElement>(null)

  const go = (q?: string) => void navigate(agentPath(q))

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const el = rootRef.current
    if (reduced || !el || e.pointerType === 'touch') return
    const r = el.getBoundingClientRect()
    el.style.setProperty('--mx', String(((e.clientX - r.left) / r.width - 0.5) * 2))
    el.style.setProperty('--my', String(((e.clientY - r.top) / r.height - 0.5) * 2))
  }

  return (
    <header
      ref={rootRef}
      onPointerMove={onPointerMove}
      className="relative isolate flex min-h-[880px] flex-col justify-between overflow-hidden px-4 pt-4 pb-8 sm:px-8 lg:min-h-[940px] lg:px-[calc(var(--lp-gutter)+2.5rem)]"
    >
      {/* Không Gian Vũ Trụ Đa Tầng: Lưới Thiên Văn + Đĩa Tinh Đồ SVG + Động Cơ Hạt Lượng Tử 3D */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(90%_70%_at_65%_38%,rgb(34_211_238/0.14)_0%,rgb(99_102_241/0.11)_36%,#020309_76%)]" />
        <div className="cosmic-grid-bg absolute inset-0 opacity-85" />

        {/* Vòng Tinh Đồ Thiên Văn (Astrolabe Degree Dial) xoay quanh tâm Lõi 3D */}
        <svg
          viewBox="0 0 800 800"
          className="cosmic-spin-slow absolute top-[6%] right-[-140px] hidden size-[780px] opacity-35 lg:block xl:right-[2%]"
        >
          <circle
            cx="400"
            cy="400"
            r="370"
            stroke="rgb(56 189 248 / 0.25)"
            strokeWidth="1"
            strokeDasharray="2 8"
            fill="none"
          />
          <circle cx="400" cy="400" r="310" stroke="rgb(129 140 248 / 0.2)" strokeWidth="1" fill="none" />
          <circle
            cx="400"
            cy="400"
            r="240"
            stroke="rgb(34 211 238 / 0.16)"
            strokeWidth="1"
            strokeDasharray="12 6"
            fill="none"
          />
          <line x1="400" y1="10" x2="400" y2="70" stroke="rgb(34 211 238 / 0.5)" strokeWidth="1.2" />
          <line x1="400" y1="730" x2="400" y2="790" stroke="rgb(34 211 238 / 0.5)" strokeWidth="1.2" />
          <line x1="10" y1="400" x2="70" y2="400" stroke="rgb(34 211 238 / 0.5)" strokeWidth="1.2" />
          <line x1="730" y1="400" x2="790" y2="400" stroke="rgb(34 211 238 / 0.5)" strokeWidth="1.2" />
        </svg>

        <CosmicCanvas variant="hero" density={1.3} />
        <div className="absolute inset-x-0 bottom-0 h-44 bg-linear-to-t from-canvas via-canvas/75 to-transparent" />
      </div>

      <Navbar />

      {/* Bàn Điều Khiển Chiến Lược Trung Tâm */}
      <div className="relative z-10 mx-auto mt-16 grid w-full max-w-[1376px] flex-1 items-center gap-12 lg:mt-10 lg:grid-cols-[1.18fr_0.82fr] lg:gap-10">
        <div className="flex flex-col items-start gap-6">
          {/* Dải Tọa Độ Khoa Học */}
          <div className="cosmic-pill-dark inline-flex flex-wrap items-center gap-2.5 rounded-pill px-4 py-2 backdrop-blur-xl">
            <span className="lp-badge-dot size-2 rounded-full bg-cyan-400 shadow-[0_0_12px_#22d3ee]" />
            <span className="font-mono text-[10.5px] tracking-[0.15em] text-cyan-200 uppercase">
              SYS.01 // TRÍ TUỆ NHÂN TẠO ĐẶT VÉ LƯỢNG TỬ
            </span>
            <span className="hidden rounded-[5px] border border-cyan-400/35 bg-cyan-400/15 px-2 py-0.5 font-mono text-[9.5px] text-cyan-200 sm:inline">
              SINGULARITY v4.2
            </span>
          </div>

          {/* Đại Tiêu Đề Vũ Trụ — Sắc Lạnh, Không Hộp Nền Hoạt Hình */}
          <h1 className="cosmic-display flex flex-col items-start text-[clamp(40px,6.2vw,86px)] leading-[0.98] font-bold tracking-[-0.03em] uppercase">
            <span className="block overflow-hidden pb-[0.06em]">
              {'Săn vé mọi sự kiện'.split(' ').map((w, i) => (
                <span key={i} className="lp-word cosmic-text-platinum" style={{ ['--i' as string]: i }}>
                  {w}
                  {'\u00A0'}
                </span>
              ))}
            </span>
            <span className="lp-marker-text cosmic-text-aurora mt-1 block">Chỉ bằng một tín hiệu.</span>
          </h1>

          {/* Thước Đo Thông Số Kỹ Thuật Mảnh */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-l-2 border-cyan-400/60 pl-4 font-mono text-[11px] tracking-[0.08em] text-cyan-200/80 uppercase">
            <span>QUÉT 24.800+ GHẾ / 12MS</span>
            <span className="text-cyan-400/40">/</span>
            <span>KHÓA NGUYÊN TỬ 600S</span>
            <span className="text-cyan-400/40">/</span>
            <span>PHOTON QR CHỐNG GIẢ MẠO</span>
          </div>

          <p className="max-w-[610px] text-[16px] leading-[1.68] font-light text-ink-secondary sm:text-[17.5px]">
            Hệ điều hành AI phân tích toàn bộ cấu trúc khán đài trong phần nghìn giây — tự động hội tụ cặp ghế liền kề
            tối ưu góc nhìn, thiết lập vùng khóa độc quyền 10 phút trên máy chủ và kết nối cổng thanh toán mã hóa VNPay.
          </p>

          {/* Bảng Điều Khiển Lệnh Lượng Tử */}
          <AskBar
            sentences={EXAMPLE_PROMPTS}
            idleText="Truyền tín hiệu yêu cầu: “2 vé HAGL cuối tuần, khán đài B ngồi cạnh nhau”"
            onSubmit={go}
          />

          {/* Các Tần Số Truy Vấn Mẫu */}
          <div className="flex w-full max-w-[800px] flex-wrap items-center gap-2">
            <span className="mr-1 font-mono text-[10px] tracking-[0.14em] text-cyan-300/70 uppercase">
              [ PRESET_VECTORS ]:
            </span>
            {HERO_CHIPS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => go(c)}
                className="cosmic-pill-dark flex items-center gap-1.5 rounded-pill px-3.5 py-2 text-left type-caption text-ink-secondary backdrop-blur-xl hover:text-cyan-100"
              >
                <Sparkles className="size-3 shrink-0 text-cyan-300" aria-hidden />
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* Cột Phải: Bộ Đôi Thiết Bị Đo Đạc Vũ Trụ (Radar 360° + Neural Telemetry Terminal) */}
        <div className="lp-slide-right flex w-full max-w-[470px] flex-col gap-4 justify-self-center lg:justify-self-end">
          <OrbitalRadarModule />

          <aside
            aria-label="Ví dụ Vingo đang giữ ghế"
            className="cosmic-terminal cosmic-reticle relative overflow-hidden rounded-[22px] p-5"
          >
            <div className="flex items-center justify-between border-b border-cyan-400/15 pb-3">
              <div className="flex items-center gap-2">
                <Terminal className="size-3.5 text-cyan-300" aria-hidden />
                <span className="font-mono text-[10.5px] tracking-[0.14em] text-cyan-200 uppercase">
                  QUANTUM_CORE // EXEC_STREAM
                </span>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-pill border border-emerald-400/35 bg-emerald-400/12 px-2.5 py-0.5 font-mono text-[9.5px] text-emerald-300">
                <Activity className="size-3" aria-hidden />
                LOCKED · 0.012s
              </span>
            </div>

            <div className="mt-4 flex flex-col gap-3">
              <div className="rounded-[12px] border border-cyan-400/20 bg-cyan-400/[0.06] px-3.5 py-2.5 font-mono text-[11.5px] text-cyan-100">
                <span className="text-cyan-400">{'INPUT > '}</span>“2 vé concert tối T7, dưới 2tr/vé, ngồi cạnh nhau”
              </div>

              <div className="space-y-1.5 rounded-[12px] border border-white/8 bg-[#01040c]/90 p-3.5 font-mono text-[10.5px] leading-relaxed">
                <p className="text-ink-tertiary">{'[00:00.004] TOPOLOGY_INDEX: 18,420 vectors mapped'}</p>
                <p className="text-sky-300">{'[00:00.009] ADJACENCY_MATCH: Sector A1 -> [A1-07, A1-08]'}</p>
                <p className="text-[#c6f24e]">{'[00:00.012] CONTAINMENT_FIELD: Hold TTL=600.00s ARMED'}</p>
              </div>

              <div className="flex items-center justify-between rounded-[14px] border border-cyan-400/30 bg-linear-to-r from-cyan-400/14 via-indigo-500/10 to-transparent px-3.5 py-3">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1.5 rounded-pill bg-cyan-400 px-2.5 py-1 font-mono text-[9.5px] font-bold tracking-[0.08em] text-[#020617] uppercase">
                    <span className="lp-badge-dot size-1.5 rounded-full bg-[#020617]" />
                    ĐANG GIỮ GHẾ
                  </span>
                  <div>
                    <p className="font-mono text-[13px] font-semibold text-foreground">A1-07 · A1-08</p>
                    <p className="font-mono text-[10px] text-cyan-300/75">TTL 09:58.4 · VNPAY STANDBY</p>
                  </div>
                </div>
                <Link
                  to="/events"
                  aria-label="Khám phá sự kiện"
                  className="flex size-9 items-center justify-center rounded-full border border-cyan-400/30 bg-cyan-400/10 text-cyan-200 transition-all hover:scale-105 hover:bg-cyan-400 hover:text-[#020617]"
                >
                  <ArrowUpRight className="size-4" />
                </Link>
              </div>
            </div>

            <div className="mt-3.5 flex items-center justify-between border-t border-white/8 pt-3 font-mono text-[10px] text-ink-tertiary">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="size-3.5 text-cyan-300" aria-hidden />
                HUMAN-IN-THE-LOOP AUTHORIZATION
              </span>
              <span className="flex items-center gap-1 text-indigo-300">
                <Compass className="size-3" aria-hidden />
                SYNCED
              </span>
            </div>
          </aside>
        </div>
      </div>

      {/* Băng Tần Quỹ Đạo Dưới Đáy Hero */}
      <div className="relative z-10 mx-auto mt-14 flex w-full max-w-[1376px] flex-col gap-5 border-t border-cyan-400/15 pt-5 lg:flex-row lg:items-center lg:justify-between">
        <p className="shrink-0 font-mono text-[10px] tracking-[0.14em] text-cyan-300/80 uppercase">
          [ TELEMETRY // VERIFIED ]: KHÓA NGUYÊN TỬ 10 PHÚT · CỔNG MÃ HÓA VNPAY · PHOTON QR
        </p>
        <div
          aria-hidden
          className="relative min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_15%,black_85%,transparent)] lg:max-w-[660px]"
        >
          <div className="lp-marquee-track flex w-max items-center gap-10">
            {[...ORBITAL_SECTORS, ...ORBITAL_SECTORS].map((t, i) => (
              <span
                key={`${t}-${i}`}
                className="flex items-center gap-3 font-mono text-[10.5px] tracking-[0.15em] text-ink-tertiary uppercase"
              >
                <span className="size-1.5 rotate-45 bg-cyan-400/75" />
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>
    </header>
  )
}
