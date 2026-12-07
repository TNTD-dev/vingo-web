import { Cpu, Lock, QrCode, ShieldCheck, Sparkles, Zap } from 'lucide-react'
import { useEffect, useState } from 'react'

import { QuantumAtomMark } from '@/design/Logo'
import { QR_CELLS } from '@/design/qrPattern'
import { cn } from '@/lib/cn'
import { useInView, usePrefersReducedMotion } from '@/lib/hooks'

const qrDelay = (i: number) => ((i * 37) % 100) * 6

const CAPABILITIES_ROW_1 = [
  'VECTOR SEAT CLUSTERING',
  '60FPS ORBITAL SVG ENGINE',
  'ATOMIC 600S SERVER LOCK',
  'VNPAY TLS-1.3 CONDUIT',
  'INSTANT PHOTON QR PASS',
  'MULTI-DEVICE SESSION SYNC',
]

const CAPABILITIES_ROW_2 = [
  'ZERO UNAUTHORIZED DEBIT',
  'BUDGET TOPOLOGY OPTIMIZER',
  'AUTOMATED RECONCILIATION',
  'ISO CALENDAR .ICS EXPORT',
  'SINGLE-SCAN GATE CRYPTO',
  'VIETNAMESE NEURAL NLP CORE',
]

function QrArt({ show, className }: { show: boolean; className?: string }) {
  const reduced = usePrefersReducedMotion()
  return (
    <div
      aria-hidden
      className={cn(
        'relative overflow-hidden rounded-[14px] border border-cyan-400/50 bg-white p-3 shadow-[0_0_40px_rgb(34_211_238/0.28)]',
        className,
      )}
    >
      {QR_CELLS.map((c, i) => (
        <span
          key={i}
          className="absolute size-2 rounded-[1.5px] bg-[#020617] transition-opacity duration-150"
          style={{
            left: 12 + c.x * 9,
            top: 12 + c.y * 9,
            opacity: show || reduced ? 1 : 0,
            transitionDelay: reduced ? '0ms' : `${qrDelay(i)}ms`,
          }}
        />
      ))}
      <div className="cosmic-scanline pointer-events-none absolute inset-x-0 top-0 h-8 bg-linear-to-b from-transparent via-cyan-400/65 to-transparent" />
    </div>
  )
}

function Cell({ i, className, children }: { i: number; className?: string; children: React.ReactNode }) {
  const [ref, inView] = useInView<HTMLDivElement>()
  return (
    <div
      ref={ref}
      data-in={inView}
      className={cn(
        'lp-reveal cosmic-card cosmic-card-interactive cosmic-reticle overflow-hidden rounded-[24px] p-6 sm:p-7',
        className,
      )}
      style={{ ['--d' as string]: `${i * 90}ms` }}
    >
      {children}
    </div>
  )
}

function ExampleChat() {
  const reduced = usePrefersReducedMotion()
  const [ref, inView] = useInView<HTMLDivElement>()
  const [done, setDone] = useState(false)
  const stage = reduced || done ? 'done' : inView ? 'typing' : 'idle'

  useEffect(() => {
    if (reduced || !inView) return
    const t = setTimeout(() => setDone(true), 800 + 500)
    return () => clearTimeout(t)
  }, [inView, reduced])

  return (
    <div ref={ref} className="flex flex-col gap-3">
      <div className="flex justify-end">
        <p
          className={cn(
            'w-[260px] max-w-full rounded-[14px] rounded-tr-[3px] border border-cyan-400/25 bg-cyan-400/10 px-3.5 py-2.5 font-mono text-[11.5px] text-cyan-50 transition-opacity duration-500',
            stage === 'idle' && !reduced && 'opacity-0',
          )}
        >
          “2 vé khán đài B trận HAGL cuối tuần”
        </p>
      </div>
      <div className="w-[285px] max-w-full rounded-[14px] rounded-tl-[3px] border border-indigo-400/30 bg-[#030714]/95 px-3.5 py-3">
        <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-2">
          <div className="flex items-center gap-2">
            <QuantumAtomMark className="size-5" />
            <span className="font-mono text-[10px] tracking-[0.12em] text-cyan-300">NEURAL_AGENT</span>
          </div>
          <span className="font-mono text-[9px] text-emerald-300">SYNCED</span>
        </div>
        {stage === 'done' ? (
          <p className="mt-2.5 type-body-m text-foreground">
            Đã hội tụ cặp ghế <span className="font-mono font-semibold text-cyan-300">[D-14, D-15]</span> trung tâm.
            Kích hoạt khóa 600s ngay?
          </p>
        ) : (
          <p aria-label="Vingo đang gõ" className="mt-2.5 flex h-[21px] items-center gap-1.5">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={cn('lp-typing-dot size-1.5 rounded-full bg-cyan-400', stage === 'idle' && 'opacity-0')}
                style={{ ['--i' as string]: i }}
              />
            ))}
          </p>
        )}
      </div>
    </div>
  )
}

export function Bento() {
  const [qrRef, qrIn] = useInView<HTMLDivElement>()
  return (
    <section aria-label="Vì sao đặt vé với Vingo" className="mx-auto w-full max-w-[1376px] px-5 pb-24 sm:px-8 lg:pb-32">
      <div className="mb-12 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] tracking-[0.16em] text-cyan-300 uppercase">
            [ SYS.03 // PHÒNG THÍ NGHIỆM CƠ CHẾ LÕI ]
          </p>
          <h2 className="cosmic-display cosmic-text-platinum mt-2 text-[clamp(30px,4.4vw,52px)] leading-[1.06] font-bold uppercase">
            Bốn trụ cột công nghệ lượng tử.
          </h2>
        </div>
        <p className="max-w-[400px] type-body-m text-ink-secondary">
          Mọi phân hệ từ đồng hồ nguyên tử giữ ghế đến mã hóa cổng thanh toán đều được thiết kế theo chuẩn chính xác
          khoa học.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {/* Lab 01: Đồng hồ con quay hồi chuyển 600s */}
        <Cell i={0} className="flex min-h-[380px] flex-col justify-between lg:min-h-[440px]">
          <div className="flex items-center justify-between">
            <span className="flex size-11 items-center justify-center rounded-[12px] border border-cyan-400/40 bg-cyan-400/15 text-cyan-300 shadow-[0_0_24px_rgb(34_211_238/0.25)]">
              <Lock className="size-5" />
            </span>
            <span className="font-mono text-[10px] tracking-[0.14em] text-cyan-300">LAB // 01</span>
          </div>

          {/* Gyroscope Chronometer SVG */}
          <div className="relative my-4 flex items-center justify-center py-2">
            <svg viewBox="0 0 140 140" className="cosmic-spin-slow size-[132px]" aria-hidden>
              <circle
                cx="70"
                cy="70"
                r="62"
                stroke="rgb(34 211 238 / 0.25)"
                strokeWidth="1.2"
                strokeDasharray="4 6"
                fill="none"
              />
              <circle
                cx="70"
                cy="70"
                r="50"
                stroke="#22d3ee"
                strokeWidth="2"
                strokeDasharray="220 95"
                strokeLinecap="round"
                fill="none"
              />
              <circle cx="70" cy="70" r="38" stroke="#818cf8" strokeOpacity="0.45" strokeWidth="1" fill="none" />
            </svg>
            <div className="absolute flex flex-col items-center">
              <span className="font-mono text-[19px] font-bold tracking-tight text-foreground tabular-nums">
                600.0s
              </span>
              <span className="font-mono text-[8.5px] tracking-[0.16em] text-cyan-300">CONTAINMENT</span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <p className="cosmic-display text-[26px] leading-none font-bold text-foreground uppercase">
              Khóa nguyên tử 10 phút
            </p>
            <p className="type-body-m text-ink-secondary">
              Tọa độ ghế được cô lập độc quyền cho phiên của bạn. Quá chu kỳ 600 giây hệ thống tự động giải phóng.
            </p>
          </div>
        </Cell>

        {/* Lab 02: Giao thức Đồng Thuận + VNPay */}
        <div className="flex flex-col gap-5">
          <Cell i={1} className="flex flex-1 flex-col justify-between gap-3">
            <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.14em] text-cyan-300">
              <span>PROTOCOL // CONSENT</span>
              <span className="text-[#c6f24e]">HUMAN-VERIFIED</span>
            </div>
            <div className="rounded-[12px] border border-cyan-400/20 bg-[#020613] p-3 font-mono text-[10px]">
              <div className="flex items-center justify-between text-ink-tertiary">
                <span>WRITE_LOCK_GATE</span>
                <span className="text-emerald-300">ARMED</span>
              </div>
              <div className="mt-2 rounded-[8px] border border-cyan-400/35 bg-cyan-400/12 py-1.5 text-center font-semibold text-cyan-200">
                [ CHỜ BẠN BẤM ĐỒNG Ý ]
              </div>
            </div>
            <p className="type-caption text-ink-secondary">
              AI chỉ tính toán và đề xuất; quyền kích hoạt giữ ghế hay thanh toán thuộc về bạn 100%.
            </p>
          </Cell>

          <Cell i={1} className="flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <p className="cosmic-display text-[24px] leading-none font-bold text-foreground uppercase">
                VNPay Conduit
              </p>
              <ShieldCheck className="size-5 text-cyan-300" aria-hidden />
            </div>
            <p className="type-caption text-ink-secondary">
              Đường truyền thanh toán mã hóa đa kênh: QR Mobile Banking, thẻ ATM nội địa, Visa / Mastercard / JCB.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {['QR_BANK', 'DOMESTIC_ATM', 'ISO_CARD'].map((tag) => (
                <span
                  key={tag}
                  className="rounded-[6px] border border-cyan-400/20 bg-cyan-400/[0.06] px-2 py-0.5 font-mono text-[9.5px] text-cyan-200"
                >
                  {tag}
                </span>
              ))}
            </div>
          </Cell>
        </div>

        {/* Lab 03: Ma trận Photon QR */}
        <Cell i={2} className="flex min-h-[380px] flex-col justify-between gap-5 lg:min-h-[440px]">
          <div className="flex items-start justify-between">
            <div ref={qrRef}>
              <QrArt show={qrIn} className="size-[120px]" />
            </div>
            <span className="inline-flex items-center gap-1 rounded-[6px] border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 font-mono text-[9.5px] text-cyan-300">
              <QrCode className="size-3" aria-hidden />
              PHOTON_ID
            </span>
          </div>

          <div className="rounded-[10px] border border-white/8 bg-[#020614] px-3 py-2 font-mono text-[9.5px] text-ink-tertiary">
            HASH // <span className="text-cyan-300">0x8F2A...9C4E</span> · SINGLE-SCAN
          </div>

          <div className="flex flex-col gap-2">
            <p className="cosmic-display text-[23px] leading-tight font-bold text-foreground uppercase">
              Vé quang học Photon QR
            </p>
            <p className="type-body-m text-ink-secondary">
              Khởi tạo ngay khi VNPay đối soát hoàn tất. Chống sao chép với cơ chế vô hiệu hóa sau lần quét đầu tiên.
            </p>
          </div>
        </Cell>

        {/* Lab 04: Kênh Liên Lạc Nơ-ron */}
        <Cell i={3} className="flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <p className="font-mono text-[10px] tracking-[0.14em] text-cyan-300 uppercase">LAB // 04 · COMMS</p>
            <Cpu className="size-4 text-cyan-300" aria-hidden />
          </div>
          <ExampleChat />
          <div className="rounded-[10px] border border-cyan-400/15 bg-[#020614] px-3 py-2 font-mono text-[9.5px] text-cyan-300/80">
            {'▸ REALTIME 2D SEATMAP BRIDGE: ACTIVE'}
          </div>
        </Cell>
      </div>

      {/* Băng Tần Khảăng Lượng Tử Kép */}
      <div
        aria-hidden
        className="mt-9 flex flex-col gap-3 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]"
      >
        <div className="lp-marquee-track flex w-max items-center gap-3">
          {[...CAPABILITIES_ROW_1, ...CAPABILITIES_ROW_1].map((item, idx) => (
            <span
              key={`r1-${idx}`}
              className="cosmic-pill-dark inline-flex items-center gap-2 rounded-pill px-4 py-2 font-mono text-[10.5px] tracking-[0.12em] text-cyan-100/85"
            >
              <Zap className="size-3.5 text-cyan-300" />
              {item}
            </span>
          ))}
        </div>
        <div className="lp-marquee-back flex w-max items-center gap-3">
          {[...CAPABILITIES_ROW_2, ...CAPABILITIES_ROW_2].map((item, idx) => (
            <span
              key={`r2-${idx}`}
              className="cosmic-pill-dark inline-flex items-center gap-2 rounded-pill px-4 py-2 font-mono text-[10.5px] tracking-[0.12em] text-indigo-200/85"
            >
              <Sparkles className="size-3.5 text-[#c6f24e]" />
              {item}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}
