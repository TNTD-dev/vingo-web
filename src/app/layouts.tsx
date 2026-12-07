import { Cpu, ShieldCheck, Zap } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, Outlet, useMatch } from 'react-router'

import { AdminNav } from '@/design/AdminNav'
import { AppNav } from '@/design/AppNav'
import stadium from '@/design/brand/stadium.jpg'
import { CosmicCanvas } from '@/design/CosmicCanvas'
import { Logo } from '@/design/Logo'
import { QuantumRouteStage } from '@/design/QuantumRouteTransition'
import { ScrollPane } from '@/design/ScrollPane'
import { TelemetryBar } from '@/design/TelemetryBar'
import { cn } from '@/lib/cn'

import { AppNav as BuyerNav } from './AppNav'
import { useCopilotShortcut } from './copilotShortcut'
import { VingoLauncher } from './VingoLauncher'

function useCosmicDocumentTheme(enabled = true) {
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return
    document.documentElement.dataset.cosmic = 'true'
    return () => {
      delete document.documentElement.dataset.cosmic
    }
  }, [enabled])
}

export function BuyerLayout() {
  useCosmicDocumentTheme(true)
  const onEvents = useMatch('/events')
  const onTickets = useMatch('/tickets')
  const onOrders = useMatch('/orders')
  const ownScroll = onEvents !== null || onTickets !== null || onOrders !== null
  const page = (
    <div className="cosmic-theme relative isolate flex min-h-dvh flex-col overflow-x-clip bg-canvas pb-16 text-foreground">
      {/* Trường sao 3D, Radar Quỹ Đạo 2126 & Lưới Thiên Văn cố định phía sau toàn bộ các trang Buyer */}
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <CosmicCanvas variant="command" density={1.15} className="opacity-80" />
        <div className="cosmic-grid-bg absolute inset-0 opacity-75" />
        <div className="qm-aurora-drift absolute -top-52 left-1/2 h-[560px] w-[1140px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(34_211_238/0.14),rgb(99_102_241/0.1),transparent)] blur-3xl" />
      </div>

      <TelemetryBar />
      <div className="px-4 pt-4 sm:px-8">
        <BuyerNav />
        <main className="relative z-10 mx-auto mt-7 flex w-full max-w-[1376px] min-w-0 flex-1 flex-col">
          <QuantumRouteStage className="flex min-w-0 flex-1 flex-col">
            <Outlet />
          </QuantumRouteStage>
        </main>
      </div>
      <VingoLauncher />
    </div>
  )
  return ownScroll ? <ScrollPane className="cosmic-theme h-dvh bg-canvas">{page}</ScrollPane> : page
}

export function CopilotLayout() {
  useCosmicDocumentTheme(true)
  useCopilotShortcut('/admin')
  return (
    <div className="cosmic-theme relative isolate flex h-dvh min-h-[560px] flex-col overflow-hidden bg-canvas text-foreground">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <CosmicCanvas variant="singularity" density={1.1} />
        <div className="cosmic-grid-bg absolute inset-0 opacity-65" />
      </div>
      <TelemetryBar />
      <div className="flex min-h-0 flex-1 flex-col gap-3 pt-1 sm:gap-3.5">
        <AdminNav mode="copilot" />
        <main className="relative z-10 flex min-h-0 flex-1 flex-col">
          <QuantumRouteStage className="flex min-h-0 flex-1 flex-col">
            <Outlet />
          </QuantumRouteStage>
        </main>
      </div>
    </div>
  )
}

export type AgentOutletContext = { setBackdrop: (on: boolean) => void }

export function AgentLayout() {
  useCosmicDocumentTheme(true)
  const [backdrop, setBackdrop] = useState(false)
  const ctx = useMemo<AgentOutletContext>(() => ({ setBackdrop }), [])
  return (
    <div className="cosmic-theme relative isolate flex h-dvh min-h-[560px] flex-col overflow-hidden bg-canvas text-foreground">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        {backdrop && (
          <>
            <img src={stadium} alt="" className="size-full object-cover opacity-12 mix-blend-luminosity" />
            <div className="absolute inset-0 bg-linear-to-b from-canvas/85 via-canvas/75 to-canvas" />
          </>
        )}
        <CosmicCanvas variant={backdrop ? 'singularity' : 'ambient'} density={1.1} />
        <div className="cosmic-grid-bg absolute inset-0 opacity-65" />
      </div>
      <TelemetryBar />
      <div className="flex min-h-0 flex-1 flex-col gap-3 pt-1 sm:gap-3.5">
        <AppNav />
        <main className="relative z-10 flex min-h-0 flex-1 flex-col">
          <QuantumRouteStage className="flex min-h-0 flex-1 flex-col">
            <Outlet context={ctx} />
          </QuantumRouteStage>
        </main>
      </div>
    </div>
  )
}

/** Cổng Truy Cập Lượng Tử (AuthLayout): bên trái là Lõi Lỗ Đen 3D tương tác trực tiếp + bên phải là Trạm Sinh Trắc. */
export function AuthLayout() {
  useCosmicDocumentTheme(true)
  return (
    <div className="cosmic-theme relative grid min-h-dvh gap-4 overflow-hidden bg-canvas p-4 text-foreground lg:grid-cols-[1.15fr_0.85fr]">
      <aside className="cosmic-card cosmic-reticle relative hidden flex-col justify-between overflow-hidden rounded-[28px] p-10 lg:flex">
        <CosmicCanvas variant="singularity" density={1.25} />
        <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-[#020309] via-transparent to-[#020309]/55" />

        <div className="relative z-10 flex items-center justify-between">
          <Link to="/" aria-label="Vingo" className="w-fit">
            <Logo />
          </Link>
          <span className="inline-flex items-center gap-2 rounded-pill border border-cyan-400/30 bg-cyan-400/10 px-3.5 py-1.5 font-mono text-[10px] tracking-[0.14em] text-cyan-300 uppercase backdrop-blur-xl">
            <span className="size-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
            QUANTUM ENCRYPTION // ACTIVE
          </span>
        </div>

        <div className="relative z-10 flex flex-col gap-5">
          <div className="flex items-center gap-3 font-mono text-[11px] tracking-[0.16em] text-cyan-300 uppercase">
            <span>[ SECTOR 00 // AUTH_GATEWAY ]</span>
            <span className="h-px flex-1 bg-linear-to-r from-cyan-400/40 to-transparent" />
          </div>
          <p className="cosmic-display text-[clamp(36px,4.2vw,58px)] leading-[1.04] font-bold tracking-[-0.03em]">
            <span className="cosmic-text-platinum">KẾT NỐI TRẠM ĐIỀU HÀNH</span>
            <br />
            <span className="cosmic-text-aurora">SĂN VÉ LƯỢNG TỬ.</span>
          </p>
          <p className="max-w-[500px] type-body-l text-ink-secondary">
            Xác thực phiên làm việc để kích hoạt cơ chế khóa ghế nguyên tử 600 giây, đồng bộ sơ đồ radar 2D và nhận mã
            vé photon QR tức thì.
          </p>
          <div className="grid grid-cols-3 gap-2.5 pt-2">
            {[
              { icon: Zap, code: '600.0s', text: 'Khóa nguyên tử' },
              { icon: ShieldCheck, code: 'TLS 1.3', text: 'Chuẩn VNPay' },
              { icon: Cpu, code: '0.012s', text: 'Lõi AI Nơ-ron' },
            ].map(({ icon: Icon, code, text }) => (
              <div key={text} className="rounded-[14px] border border-cyan-400/18 bg-[#050b1a]/80 p-3 backdrop-blur-md">
                <div className="flex items-center justify-between text-cyan-300">
                  <Icon className="size-4" aria-hidden />
                  <span className="font-mono text-[10px] tracking-[0.1em]">{code}</span>
                </div>
                <p className="mt-1.5 type-caption text-ink-secondary">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </aside>

      <main className="cosmic-card cosmic-reticle relative flex items-center justify-center overflow-hidden rounded-[28px] px-6 py-10 sm:px-12">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-28 left-1/2 h-64 w-96 -translate-x-1/2 rounded-full bg-cyan-400/12 blur-3xl"
        />
        <div className={cn('relative z-10 flex w-full max-w-[460px] flex-col gap-8')}>
          <Link to="/" aria-label="Vingo" className="w-fit lg:hidden">
            <Logo />
          </Link>
          <QuantumRouteStage className="flex flex-col gap-8">
            <Outlet />
          </QuantumRouteStage>
        </div>
      </main>
    </div>
  )
}

export function PlainLayout() {
  useCosmicDocumentTheme(true)
  return (
    <main className="cosmic-theme flex min-h-dvh flex-col bg-canvas text-foreground">
      <QuantumRouteStage className="flex min-h-dvh flex-1 flex-col">
        <Outlet />
      </QuantumRouteStage>
    </main>
  )
}
