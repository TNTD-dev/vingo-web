import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronsRight, SlidersHorizontal } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'

import { getSearchEventsQueryKey, searchEvents } from '@/api/generated/endpoints/search/search'
import type { SearchEventsSort } from '@/api/generated/model'
import { Mascot } from '@/design/Mascot'
import {
  QuantumClamps,
  QuantumGyroCompass,
  QuantumTelemetryStrip,
  trackQuantumSpotlight,
} from '@/design/QuantumAssembly'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/design/ui/dropdown-menu'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/design/ui/sheet'
import { cn } from '@/lib/cn'

import { EventCard, EventCardSkeleton } from './EventCard'
import {
  CITY_FULL_NAME,
  effectiveSort,
  hasActiveFilters,
  readFilters,
  SORT_LABEL,
  sortOptions,
  toSearchParams,
  writeFilters,
} from './eventFilters'
import type { EventFilters } from './eventFilters'
import { EventFiltersPanel } from './EventFiltersPanel'

export default function EventsPage() {
  const [params, setParams] = useSearchParams()
  const filters = readFilters(params)
  const [now] = useState(() => new Date())
  const apiParams = toSearchParams(filters, now)

  const query = useInfiniteQuery({
    queryKey: [...getSearchEventsQueryKey(apiParams), 'infinite'],
    queryFn: ({ pageParam, signal }) => searchEvents({ ...apiParams, cursor: pageParam }, { signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    placeholderData: keepPreviousData,
  })

  const setFilters = (next: EventFilters) => setParams(writeFilters(next), { replace: true })
  const events = (query.data?.pages.flatMap((p) => p.data ?? []) ?? []).filter(
    (e) => !filters.available || e.on_sale !== false,
  )

  const count = query.isSuccess ? `${events.length}${query.hasNextPage ? '+' : ''} sự kiện · ` : ''
  const where = filters.city ? CITY_FULL_NAME[filters.city] : 'Toàn quốc'
  const panel = (className?: string) => (
    <EventFiltersPanel filters={filters} onChange={setFilters} now={now} className={className} />
  )

  return (
    <section className="flex flex-col gap-7 pt-1">
      <header
        onPointerMove={trackQuantumSpotlight}
        className="cosmic-card qm-assemble qm-spotlight qm-horizon-laser relative flex flex-col gap-5 overflow-hidden rounded-[26px] p-5 sm:p-7"
      >
        <QuantumClamps />
        <QuantumGyroCompass className="pointer-events-none absolute -top-12 -right-10 hidden size-56 opacity-65 md:block" />

        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <QuantumTelemetryStrip sector="SECTOR 01 // QUANTUM DISCOVERY" status="RADAR LOCK // 60HZ" />
              <p className="type-mono-label tracking-[0.12em] text-agent">
                {'// '}
                {count}
                {filters.q && `“${filters.q}” · `}
                {where}
              </p>
            </div>
            <h1 className="cosmic-display cosmic-text-platinum type-display-l font-bold">Khám phá sự kiện</h1>
          </div>

          <div className="relative z-10 flex items-center gap-2.5">
            <Sheet>
              <SheetTrigger className="cosmic-pill-dark flex items-center gap-2 rounded-pill px-4 py-2.5 type-body-m-strong text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden">
                <SlidersHorizontal className="size-4 text-agent" aria-hidden />
                Bộ lọc
                {hasActiveFilters(filters) && (
                  <span className="size-1.5 rounded-pill bg-agent shadow-[0_0_8px_#c6f24e]" />
                )}
              </SheetTrigger>
              <SheetContent
                side="left"
                className="w-full overflow-y-auto border-white/10 bg-canvas p-4 sm:max-w-[340px]"
              >
                <SheetTitle className="sr-only">Bộ lọc</SheetTitle>
                {panel('mt-8')}
              </SheetContent>
            </Sheet>

            <span className="hidden type-body-m text-ink-secondary sm:inline">Sắp xếp</span>
            <DropdownMenu>
              <DropdownMenuTrigger className="cosmic-pill-dark flex items-center gap-2 rounded-pill px-4 py-2.5 type-body-m-strong text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {SORT_LABEL[effectiveSort(filters)]}
                <ChevronDown className="size-4 text-ink-secondary" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                sideOffset={8}
                className="min-w-44 rounded-md border-white/12 bg-surface/95 backdrop-blur-2xl"
              >
                <DropdownMenuRadioGroup
                  value={effectiveSort(filters)}
                  onValueChange={(v) => setFilters({ ...filters, sort: v as SearchEventsSort })}
                >
                  {sortOptions(filters).map((s) => (
                    <DropdownMenuRadioItem key={s} value={s}>
                      {SORT_LABEL[s]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div
          aria-hidden="true"
          className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-cyan-400/15 pt-3.5 font-mono text-[10px] tracking-[0.16em] text-cyan-200/70 uppercase"
        >
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-cyan-300">
              <span className="size-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />[ ASTRO-SCANNER: ONLINE ]
            </span>
            <span className="hidden sm:inline">[ HOLO-FABRICATOR: ARMED ]</span>
            <span className="hidden md:inline">[ ATOMIC SEAT-LOCK: 600.0S ]</span>
          </div>
          <span className="text-lime-300/80">PROTOCOL // V2126.4</span>
        </div>
      </header>

      <div className="flex items-start gap-6">
        <aside className="hidden w-[300px] shrink-0 lg:block">{panel()}</aside>

        <div className="flex min-w-0 flex-1 flex-col gap-6">
          {query.isPending ? (
            <Grid>
              {Array.from({ length: 6 }, (_, i) => (
                <EventCardSkeleton key={i} />
              ))}
            </Grid>
          ) : query.isError ? (
            <Empty
              title="Không tải được danh sách sự kiện"
              hint="Kiểm tra kết nối rồi thử lại."
              action={{ label: 'Thử lại', onClick: () => void query.refetch() }}
            />
          ) : events.length === 0 ? (
            <Empty
              title="Chưa có sự kiện phù hợp"
              hint="Thử bỏ bớt bộ lọc hoặc đổi từ khoá tìm kiếm."
              action={
                hasActiveFilters(filters) || filters.q
                  ? { label: 'Xoá lọc', onClick: () => setFilters({ sort: filters.sort, available: false }) }
                  : undefined
              }
            />
          ) : (
            <Grid className={cn(query.isPlaceholderData && 'opacity-60 transition-opacity')}>
              {events.map((e, index) => (
                <EventCard key={e.id} event={e} index={index} />
              ))}
            </Grid>
          )}

          {query.hasNextPage && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => void query.fetchNextPage()}
                disabled={query.isFetchingNextPage}
                className="cosmic-pill-dark flex items-center gap-4 rounded-[16px] py-[5px] pr-6 pl-[5px] outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              >
                <span className="flex h-11 w-12 items-center justify-center rounded-[11px] bg-agent text-on-ink">
                  <ChevronsRight className="size-5" aria-hidden />
                </span>
                <span className="type-body-m-strong text-foreground">
                  {query.isFetchingNextPage ? 'Đang tải…' : 'Xem thêm sự kiện'}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function Grid({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 gap-4 min-[640px]:grid-cols-2 min-[1280px]:grid-cols-3 min-[1416px]:grid-cols-[repeat(3,332px)]',
        className,
      )}
    >
      {children}
    </div>
  )
}

function Empty({
  title,
  hint,
  action,
}: {
  title: string
  hint: string
  action?: { label: string; onClick: () => void }
}) {
  return (
    <div className="cosmic-card flex flex-col items-center gap-3 rounded-[24px] px-6 py-14 text-center">
      <Mascot state="sorry" className="h-28 w-auto" />
      <h2 className="type-h4 text-foreground">{title}</h2>
      <p className="type-body-m text-ink-secondary">{hint}</p>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="cosmic-pill-light mt-2 rounded-pill px-5 py-2.5 type-body-m-strong outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {action.label}
        </button>
      )}
    </div>
  )
}
