import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Check, Terminal } from 'lucide-react'
import { Fragment, useEffect, useLayoutEffect, useRef } from 'react'

import { QuantumAtomMark } from '@/design/Logo'
import { cn } from '@/lib/cn'

import { buildDemoTimeline, DEMO_DURATION } from './demoTimeline'
import { QrMini } from './QrMini'

gsap.registerPlugin(ScrollTrigger)

const SEAT_ROWS = [
  'S....S....S...',
  '.S....S....S..',
  '..S....S....S.',
  '...S..LLS....S',
  '....S....S....',
  'S....S....S...',
]

const STEPS = ['Tìm', 'Chọn ghế', 'Đồng ý', 'Quét QR', 'Có vé']
const TICKS = ['Quét toàn bộ suất diễn', 'Đối chiếu mật độ khu B', 'Hội tụ cặp ghế liền kề']

const STAGE_W = 1280
const STAGE_H = 560

function Seat({ kind }: { kind: string }) {
  if (kind === 'S') return <span className="aspect-square rounded-[5px] bg-slate-800/45" />
  if (kind === 'L')
    return <span data-demo="seat-pick" className="aspect-square rounded-[5px] bg-cyan-400 shadow-[0_0_22px_#22d3ee]" />
  return (
    <span
      data-demo="seat-dim"
      className="aspect-square rounded-[5px] border border-cyan-400/25 bg-cyan-400/15 opacity-[0.22]"
    />
  )
}

function Ticket() {
  return (
    <div className="cosmic-reticle w-[352px] max-w-full overflow-hidden rounded-[20px] border border-cyan-400/40 bg-[#050b1c]/95 text-foreground shadow-[0_32px_80px_rgb(0_0_0/0.85),0_0_48px_rgb(34_211_238/0.22)] backdrop-blur-2xl">
      <div className="flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[9.5px] tracking-[0.14em] text-cyan-300 uppercase">
            PHOTON PASS // #VG-8F2K
          </span>
          <span className="flex items-center gap-1.5 rounded-pill bg-cyan-400 px-2.5 py-0.5 font-mono text-[8.5px] font-bold tracking-[0.1em] text-[#020617] uppercase">
            <span className="size-1.5 rounded-full bg-[#020617]" />
            ISSUED
          </span>
        </div>
        <p className="cosmic-display text-[20px] leading-[1.15] font-bold tracking-[-0.01em] text-white uppercase">
          HAGL vs Hà Nội FC
        </p>
        <dl className="flex gap-6">
          {[
            ['Ngày', 'T7 21/11'],
            ['Giờ', '17:00'],
            ['Khu', 'B'],
            ['Tọa độ', 'D-14 · 15'],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-col gap-[3px]">
              <dt className="font-mono text-[8px] tracking-[0.12em] text-ink-tertiary uppercase">{k}</dt>
              <dd className="font-mono text-[11.5px] leading-[1.4] font-semibold text-cyan-100">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="mx-4 border-t border-dashed border-cyan-400/25" />
      <div className="mt-3 flex items-center gap-3.5 bg-cyan-400/[0.04] p-4">
        <QrMini className="size-[76px] shrink-0 p-1 shadow-[0_0_24px_rgb(34_211_238/0.3)]" />
        <div className="flex flex-col gap-1 text-[10.5px] leading-[1.45]">
          <p className="font-medium text-foreground">Đưa mã quang học qua trạm quét Cổng 03.</p>
          <p className="font-mono text-[9.5px] text-cyan-300">✓ ENCRYPTED MAIL: m***@gmail.com</p>
        </div>
      </div>
    </div>
  )
}

const CONFETTI = [
  { cls: 'left-[860px] top-[37px] -rotate-[20deg] bg-cyan-400' },
  { cls: 'left-[1222px] top-[90px] rotate-[25deg] bg-indigo-400' },
  { cls: 'left-[900px] top-[414px] -rotate-[35deg] bg-[#c6f24e]' },
  { cls: 'left-[1200px] top-[38px] -rotate-[10deg] bg-white' },
  { cls: 'left-[1045px] top-[30px] rotate-[15deg] bg-cyan-300' },
]

export function DemoPinned() {
  const rootRef = useRef<HTMLElement>(null)
  const areaRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const area = areaRef.current
    if (!area || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([entry]) => {
      if (!entry) return
      const { width, height } = entry.contentRect
      const s = Math.min(1, width / STAGE_W, height / STAGE_H)
      area.style.setProperty('--s', String(Math.max(s, 0.3)))
    })
    ro.observe(area)
    return () => ro.disconnect()
  }, [])

  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root) return
    const mm = gsap.matchMedia()
    const ctx = gsap.context(() => {
      mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
        const tl = buildDemoTimeline(root)
        ScrollTrigger.create({
          trigger: root,
          start: 'top top',
          end: '+=200%',
          pin: true,
          scrub: 0.6,
          anticipatePin: 1,
          animation: tl,
        })
      })
      mm.add('(max-width: 1023px) and (prefers-reduced-motion: no-preference)', () => {
        const tl = buildDemoTimeline(root)
        tl.timeScale(DEMO_DURATION / 6)
        if (typeof IntersectionObserver === 'undefined') {
          tl.play()
          return
        }
        const io = new IntersectionObserver(
          ([entry]) => {
            if (entry?.isIntersecting) {
              tl.play()
              io.disconnect()
            }
          },
          { threshold: 0.3 },
        )
        io.observe(root)
        return () => io.disconnect()
      })
    }, root)
    return () => {
      mm.revert()
      ctx.revert()
    }
  }, [])

  const abs = 'lg:absolute'
  return (
    <section
      ref={rootRef}
      aria-labelledby="demo-title"
      className="relative isolate flex flex-col overflow-hidden border-y border-cyan-400/18 bg-[#02040d] text-foreground lg:h-svh lg:min-h-[660px]"
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="cosmic-grid-bg absolute inset-0 opacity-75" />
        <div className="absolute top-1/2 left-1/2 h-[560px] w-[1020px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(34_211_238/0.14),rgb(99_102_241/0.1),transparent)] blur-3xl" />
      </div>

      <div className="relative mx-auto w-full max-w-[1376px] px-5 pt-12 sm:px-8 lg:pt-9">
        <p className="font-mono text-[11px] tracking-[0.16em] text-cyan-300 uppercase">
          [ SYS.05 // MÔ PHỎNG BUỒNG LÁI 5 PHA ]
        </p>
        <div className="mt-2 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <h2
            id="demo-title"
            className="cosmic-display cosmic-text-platinum text-[40px] leading-[0.98] font-bold uppercase sm:text-[62px] lg:text-[clamp(40px,7svh,72px)]"
          >
            Bạn ra lệnh. <span className="cosmic-text-aurora">Lõi AI thực thi.</span>
          </h2>
          <p className="max-w-[450px] type-body-m text-ink-secondary">
            Theo dõi quá trình tín hiệu ngôn ngữ đi qua bộ giải ma trận ghế 2D đến khi vé Photon QR được khởi tạo.
          </p>
        </div>
      </div>

      <div
        ref={areaRef}
        className="relative mt-6 px-4 sm:px-8 lg:mt-4 lg:min-h-0 lg:flex-1 lg:px-[calc(var(--lp-gutter)+3rem)]"
        style={{ ['--s' as string]: 1 }}
      >
        <div className="relative h-full lg:flex lg:justify-center">
          <div
            className={cn(
              'cosmic-card cosmic-reticle relative flex flex-col gap-4 rounded-[28px] p-5 sm:p-8',
              'lg:block lg:h-[560px] lg:w-[1280px] lg:shrink-0 lg:origin-top lg:[transform:scale(var(--s))] lg:p-0',
            )}
          >
            {/* Lệnh người dùng */}
            <div
              data-demo="user"
              className={cn(
                'w-full max-w-[370px] rounded-[16px] rounded-tr-[4px] border border-cyan-400/30 bg-cyan-400/10 px-4 py-3.5 font-mono text-[12px] text-cyan-50 backdrop-blur-xl',
                abs,
                'lg:top-10 lg:left-10',
              )}
            >
              <span className="text-cyan-300">{'CMD > '}</span>“2 vé HAGL cuối tuần, khán đài B, ngồi cạnh nhau”
            </div>

            {/* Phản hồi từ Lõi AI */}
            <div
              data-demo="assistant"
              className={cn(
                'cosmic-terminal w-full max-w-[420px] rounded-[16px] rounded-tl-[4px] px-4 py-3.5 text-foreground',
                abs,
                'lg:top-[138px] lg:left-10',
              )}
            >
              <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-2">
                <div className="flex items-center gap-2">
                  <QuantumAtomMark className="size-6" />
                  <span className="font-mono text-[10px] tracking-[0.14em] text-cyan-300">VINGO // QUANTUM_SOLVER</span>
                </div>
                <Terminal className="size-3.5 text-cyan-300/70" aria-hidden />
              </div>
              <p className="mt-2.5 type-body-m text-ink-secondary">
                Xác định suất <span className="font-mono text-foreground">17:00 T7</span>. Hội tụ cặp ghế{' '}
                <span className="font-mono font-semibold text-cyan-300">[D-14, D-15]</span> trung tâm — kích hoạt khóa
                nguyên tử?
              </p>
            </div>

            {/* 3 bước xử lý AI */}
            <ul className={cn('flex flex-col gap-2.5', abs, 'lg:top-[296px] lg:left-10')}>
              {TICKS.map((t) => (
                <li key={t} data-demo="tick" className="flex items-center gap-2.5">
                  <span
                    data-demo="tick-dot"
                    className="flex size-[20px] items-center justify-center rounded-full bg-cyan-400 text-[#020617] shadow-[0_0_12px_#22d3ee]"
                  >
                    <Check className="size-3 stroke-[3]" aria-hidden />
                  </span>
                  <span className="font-mono text-[11px] tracking-[0.06em] text-ink-secondary uppercase">{t}</span>
                </li>
              ))}
            </ul>

            {/* Ma trận ghế Vector */}
            <div
              data-demo="seatcard"
              className={cn(
                'cosmic-terminal flex w-full max-w-[430px] flex-col items-center gap-[7px] self-center rounded-[22px] p-4 sm:p-[22px]',
                abs,
                'lg:top-[56px] lg:left-[470px] lg:self-auto',
              )}
            >
              <div className="flex h-6 w-full items-center justify-center rounded-[6px] border border-cyan-400/35 bg-cyan-400/12 font-mono text-[10px] tracking-[0.22em] text-cyan-200 uppercase">
                FIELD // TÂM SÂN KHẤU
              </div>
              {SEAT_ROWS.map((row, r) => (
                <div key={r} className="grid w-full grid-cols-[repeat(14,minmax(0,1fr))] gap-1.5">
                  {[...row].map((kind, c) => (
                    <Seat key={c} kind={kind} />
                  ))}
                </div>
              ))}
            </div>

            <div className={cn('hidden justify-center', abs, 'lg:top-[322px] lg:left-[470px] lg:flex lg:w-[430px]')}>
              <span
                data-demo="seat-label"
                className="rounded-pill bg-cyan-400 px-3.5 py-1.5 font-mono text-[11px] font-bold tracking-[0.12em] text-[#020617] uppercase shadow-[0_0_24px_rgb(34_211_238/0.55)]"
              >
                VECTOR LOCKED · D-14 / D-15
              </span>
            </div>

            {/* Nút ủy quyền khóa ghế */}
            <div className={cn('relative', abs, 'lg:top-[436px] lg:left-10')}>
              <button
                type="button"
                data-demo="consent"
                tabIndex={-1}
                aria-hidden
                className="cosmic-pill-light cursor-default rounded-[14px] px-6 py-4 font-mono text-[12px] font-bold tracking-[0.1em] uppercase"
              >
                ✓ Xác nhận khóa nguyên tử
              </button>
              <span
                data-demo="ripple"
                aria-hidden
                className="pointer-events-none absolute top-6 left-[116px] size-11 rounded-full border-2 border-cyan-300 opacity-0"
              />
            </div>

            {/* Vé quang học phát hành */}
            <div className={cn('flex justify-center', abs, 'lg:top-[80px] lg:left-[866px] lg:block')}>
              <div data-demo="ticket" className="origin-center">
                <div className="rotate-[4deg]">
                  <Ticket />
                </div>
              </div>
            </div>

            {/* Lõi Nguyên Tử Hoàn Tất Phiên */}
            <div data-demo="mascot" className={cn('mx-auto', abs, 'lg:top-[352px] lg:left-[1112px]')}>
              <div className="flex size-[132px] flex-col items-center justify-center rounded-full border border-cyan-400/35 bg-[#040a1a]/90 shadow-[0_0_48px_rgb(34_211_238/0.28)]">
                <QuantumAtomMark className="cosmic-spin-slow size-16" />
                <span className="mt-1 font-mono text-[9px] tracking-[0.16em] text-cyan-300">VERIFIED</span>
              </div>
            </div>

            {CONFETTI.map((c, i) => (
              <span
                key={i}
                data-demo="confetti"
                aria-hidden
                className={cn('absolute hidden h-[18px] w-1.5 rounded-full lg:block', c.cls)}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Trục tiến trình 5 pha */}
      <ol
        aria-label="5 bước đặt vé"
        className="relative mx-auto mt-6 mb-8 flex w-full max-w-[1030px] items-start justify-center px-4 sm:px-8 lg:mt-3 lg:mb-6"
      >
        {STEPS.map((s, i) => (
          <Fragment key={s}>
            <li className="flex w-14 shrink-0 flex-col items-center gap-2 sm:w-[150px]">
              <span data-demo="step-dot" className="size-3.5 rounded-full bg-cyan-400 shadow-[0_0_16px_#22d3ee]" />
              <span
                data-demo="step-label"
                className="font-mono text-[10px] tracking-[0.12em] whitespace-nowrap text-foreground uppercase max-sm:text-[8.5px]"
              >
                {`0${i + 1} · ${s}`}
              </span>
            </li>
            {i < STEPS.length - 1 && (
              <li
                aria-hidden
                className="mt-1.5 h-0.5 min-w-2 flex-1 bg-linear-to-r from-cyan-400 to-indigo-400 sm:w-[70px] sm:flex-none"
                data-demo="step-line"
              />
            )}
          </Fragment>
        ))}
      </ol>
    </section>
  )
}
