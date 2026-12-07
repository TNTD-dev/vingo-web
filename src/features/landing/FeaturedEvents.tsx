import { ArrowRight, Orbit } from 'lucide-react'
import { useMemo, type PointerEvent } from 'react'
import { Link } from 'react-router'

import { useSearchEvents } from '@/api/generated/endpoints/search/search'
import type { EventSummary } from '@/api/generated/model'
import heroImg from '@/design/brand/stadium.jpg'
import { IconSweep } from '@/design/IconSweep'

import concertImg from './assets/tile-concert.jpg'
import footballImg from './assets/tile-football.jpg'
import theaterImg from './assets/tile-theater.jpg'

type Tile = { key: string; label: string; title: string; image: string; to: string }

const CATEGORY_LABEL: Record<string, string> = {
  FOOTBALL: 'Bóng đá',
  CONCERT: 'Concert',
  THEATER: 'Sân khấu',
  OTHER: 'Sự kiện',
}
const CATEGORY_IMAGE: Record<string, string> = {
  FOOTBALL: footballImg,
  CONCERT: concertImg,
  THEATER: theaterImg,
  OTHER: heroImg,
}

const FALLBACK: Tile[] = [
  { key: 'f1', label: 'Bóng đá', title: 'HAGL vs Hà Nội', image: footballImg, to: '/events?category=FOOTBALL' },
  { key: 'f2', label: 'Concert', title: 'Mùa Hè Xanh', image: concertImg, to: '/events?category=CONCERT' },
  { key: 'f3', label: 'Sân khấu', title: 'Lôi Vũ', image: theaterImg, to: '/events?category=THEATER' },
  { key: 'f4', label: 'Bóng đá', title: 'Cúp Quốc gia', image: heroImg, to: '/events?category=FOOTBALL' },
  { key: 'f5', label: 'Concert', title: 'Acoustic Night', image: concertImg, to: '/events?category=CONCERT' },
  { key: 'f6', label: 'Bóng đá', title: 'V.League V13', image: footballImg, to: '/events?category=FOOTBALL' },
]

function toTile(e: EventSummary): Tile | null {
  if (!e.id || !e.title) return null
  const cat = e.category ?? 'OTHER'
  return {
    key: e.id,
    label: CATEGORY_LABEL[cat] ?? 'Sự kiện',
    title: e.title,
    image: e.poster_url ?? CATEGORY_IMAGE[cat] ?? heroImg,
    to: `/events/${e.id}`,
  }
}

function tilt(e: PointerEvent<HTMLElement>) {
  if (e.pointerType === 'touch') return
  const el = e.currentTarget
  const r = el.getBoundingClientRect()
  el.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 12}deg`)
  el.style.setProperty('--rx', `${-((e.clientY - r.top) / r.height - 0.5) * 12}deg`)
}
function untilt(e: PointerEvent<HTMLElement>) {
  e.currentTarget.style.setProperty('--rx', '0deg')
  e.currentTarget.style.setProperty('--ry', '0deg')
}

function TileCard({ tile, index, hidden }: { tile: Tile; index: number; hidden?: boolean }) {
  return (
    <Link
      to={tile.to}
      onPointerMove={tilt}
      onPointerLeave={untilt}
      tabIndex={hidden ? -1 : undefined}
      aria-hidden={hidden || undefined}
      className="lp-tile cosmic-reticle group relative block h-[310px] w-[256px] shrink-0 overflow-hidden rounded-[22px] border border-cyan-400/25 bg-surface shadow-[0_28px_68px_rgb(0_0_0/0.8)] transition-all hover:border-cyan-300/75 hover:shadow-[0_0_42px_rgb(34_211_238/0.25)] sm:h-[380px] sm:w-[316px]"
    >
      <img src={tile.image} alt="" loading="lazy" className="lp-tile-img absolute inset-0 size-full object-cover" />
      <span className="absolute inset-0 bg-linear-to-b from-[#020512]/55 via-transparent via-40% to-[#02040c]/95" />
      <div className="absolute inset-x-4 top-4 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-pill border border-cyan-400/35 bg-[#020614]/80 px-3 py-1 font-mono text-[10px] tracking-[0.1em] text-cyan-300 uppercase backdrop-blur-md">
          <span className="size-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
          {tile.label}
        </span>
        <span className="font-mono text-[9.5px] tracking-[0.12em] text-white/60">{`SEC-0${(index % 9) + 1}`}</span>
      </div>
      <div className="absolute inset-x-5 bottom-5 flex flex-col gap-1 border-t border-cyan-400/20 pt-3">
        <span className="font-mono text-[9.5px] tracking-[0.15em] text-cyan-300/80 uppercase">
          ORBITAL PORTAL // ACTIVE
        </span>
        <span className="cosmic-display truncate text-[23px] leading-tight font-bold tracking-[-0.02em] text-white uppercase sm:text-[26px]">
          {tile.title}
        </span>
      </div>
    </Link>
  )
}

export function FeaturedEvents() {
  const { data } = useSearchEvents({ sort: 'popularity', limit: 6 })
  const tiles = useMemo(() => {
    const real = (data?.data ?? []).map(toTile).filter((t): t is Tile => t !== null)
    return real.length >= 3 ? real : FALLBACK
  }, [data])

  const strip = (hidden: boolean) =>
    tiles.map((t, i) => (
      <div key={`${hidden ? 'b' : 'a'}${t.key}${i}`} className="flex items-center gap-6">
        <TileCard tile={t} index={i} hidden={hidden} />
        <Orbit className="size-6 shrink-0 text-cyan-400/45" aria-hidden />
      </div>
    ))

  return (
    <section
      aria-labelledby="featured-title"
      className="lp-events relative h-[620px] overflow-hidden bg-canvas py-16 sm:h-[710px]"
    >
      <div aria-hidden className="pointer-events-none absolute top-[450px] left-0 w-max sm:top-[535px]">
        <div className="lp-marquee-back flex w-max whitespace-nowrap">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className="cosmic-display text-[84px] leading-none font-bold tracking-[-0.04em] text-cyan-300 uppercase opacity-[0.045] sm:text-[144px]"
            >
              {'ORBITAL EVENTS · STADIUM TELEMETRY · LIVE CONCERT · '}
            </span>
          ))}
        </div>
      </div>

      <div className="relative z-10 mx-auto flex max-w-[1376px] flex-wrap items-end justify-between gap-4 px-5 sm:px-8">
        <div>
          <p className="font-mono text-[11px] tracking-[0.16em] text-cyan-300 uppercase">
            [ SYS.04 // CỔNG SỰ KIỆN TRÊN QUỸ ĐẠO ]
          </p>
          <h2
            id="featured-title"
            className="cosmic-display cosmic-text-platinum mt-2 text-[34px] leading-none font-bold uppercase sm:text-[52px]"
          >
            Sự kiện đang phát tín hiệu
          </h2>
        </div>
        <Link
          to="/events"
          className="cosmic-pill-light group inline-flex items-center gap-2 rounded-pill px-5 py-3 font-mono text-[12px] font-bold tracking-[0.08em] uppercase transition-transform duration-150 hover:scale-105"
        >
          Truy cập toàn bộ sự kiện
          <IconSweep className="size-4">
            <ArrowRight className="size-4" />
          </IconSweep>
        </Link>
      </div>

      <div className="absolute inset-x-[-10%] top-[175px] rotate-[2.5deg] sm:top-[195px]">
        <div className="lp-marquee-track flex w-max items-center gap-6">
          {strip(false)}
          {strip(true)}
        </div>
      </div>
    </section>
  )
}
