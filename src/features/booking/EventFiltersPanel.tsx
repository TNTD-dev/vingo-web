import { Calendar, Check, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'

import { EventCategory } from '@/api/generated/model'
import { QuantumBlueprintRail, QuantumClamps, trackQuantumSpotlight } from '@/design/QuantumAssembly'
import { cn } from '@/lib/cn'
import { formatVnd } from '@/lib/money'
import { formatDateRange, vnDate } from '@/lib/time'

import { labelYmd, toYmd, type DateRange } from './dateRange'
import {
  CATEGORY_LABEL,
  CITY_LABEL,
  hasActiveFilters,
  PRICE_LIMIT,
  PRICE_STEP,
  WHEN,
  whenLabel,
  whenRange,
  type EventFilters,
} from './eventFilters'
import { RangeCalendar } from './RangeCalendar'

type Props = {
  filters: EventFilters
  onChange: (next: EventFilters) => void
  now: Date
  className?: string
}

export function EventFiltersPanel({ filters: f, onChange, now, className }: Props) {
  const set = (patch: Partial<EventFilters>) => onChange({ ...f, ...patch })
  const range = f.when ? whenRange(f.when, now) : undefined
  const today = (() => {
    const d = vnDate(now)
    return toYmd(d.year, d.month, d.day)
  })()
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [draft, setDraft] = useState<DateRange>({})
  const picked: DateRange = draft.from ? draft : { from: f.from, to: f.to }
  const year = vnDate(now).year

  return (
    <div
      onPointerMove={trackQuantumSpotlight}
      className={cn('cosmic-card qm-assemble qm-spotlight relative flex flex-col gap-6 rounded-[24px] p-6', className)}
    >
      <QuantumClamps variant="plasma" />
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="size-4 text-agent" aria-hidden />
            <h2 className="cosmic-display type-h4 text-foreground">Bộ lọc</h2>
          </div>
          <button
            type="button"
            disabled={!hasActiveFilters(f)}
            onClick={() => onChange({ q: f.q, sort: f.sort, available: false })}
            className="type-caption text-agent hover:underline disabled:pointer-events-none disabled:text-ink-tertiary"
          >
            Xoá lọc
          </button>
        </div>
        <span aria-hidden="true" className="font-mono text-[9px] tracking-[0.18em] text-cyan-300/65 uppercase">
          CALIBRATION RACK // V2126
        </span>
        <QuantumBlueprintRail />
      </div>

      <Section title="Thành phố" className="gap-3">
        <div className="flex flex-wrap gap-2">
          {Object.keys(CITY_LABEL).map((c) => (
            <Chip key={c} active={f.city === c} onClick={() => set({ city: f.city === c ? undefined : c })}>
              {CITY_LABEL[c]}
            </Chip>
          ))}
        </div>
      </Section>

      <Section title="Thể loại" className="gap-3.5">
        {Object.values(EventCategory).map((c) => (
          <Checkbox
            key={c}
            checked={f.category === c}
            onChange={() => set({ category: f.category === c ? undefined : c })}
          >
            {CATEGORY_LABEL[c]}
          </Checkbox>
        ))}
      </Section>

      <Section title="Thời gian" className="gap-3">
        <div className="flex flex-wrap gap-2">
          {WHEN.map((w) => (
            <Chip
              key={w}
              active={f.when === w}
              onClick={() => {
                setDraft({})
                set({ when: f.when === w ? undefined : w, from: undefined, to: undefined })
              }}
            >
              {whenLabel(w, now)}
            </Chip>
          ))}
        </div>
        <button
          type="button"
          aria-expanded={calendarOpen}
          onClick={() => setCalendarOpen((v) => !v)}
          className="flex items-center gap-2.5 rounded-[12px] border border-white/10 bg-white/[0.04] px-3.5 py-3 text-left transition-colors outline-none hover:border-white/20 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Calendar className="size-4 text-agent" aria-hidden />
          <span className={cn('type-body-m', range || (f.from && f.to) ? 'text-foreground' : 'text-ink-tertiary')}>
            {range
              ? formatDateRange(range.from, range.to)
              : f.from && f.to
                ? f.from === f.to
                  ? labelYmd(f.from, year)
                  : `${labelYmd(f.from, year)} – ${labelYmd(f.to, year)}`
                : picked.from
                  ? `${labelYmd(picked.from, year)} – …`
                  : 'Mọi thời gian'}
          </span>
        </button>
        {calendarOpen && (
          <RangeCalendar
            value={picked}
            today={today}
            onChange={(next) => {
              if (next.from && next.to) {
                setDraft({})
                set({ when: undefined, from: next.from, to: next.to })
              } else setDraft(next)
            }}
          />
        )}
      </Section>

      <PriceSlider key={f.priceMax ?? 'all'} value={f.priceMax} onCommit={(priceMax) => set({ priceMax })} />

      <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-4">
        <div className="flex flex-col gap-0.5">
          <span className="type-body-m-strong text-foreground">Chỉ hiện còn vé</span>
          <span className="type-caption text-ink-tertiary">Ẩn suất đã đóng bán</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={f.available}
          aria-label="Chỉ hiện còn vé"
          onClick={() => set({ available: !f.available })}
          className={cn(
            'flex h-[26px] w-[46px] shrink-0 items-center rounded-pill p-[3px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
            f.available ? 'justify-end bg-agent shadow-[0_0_16px_rgb(198_242_78/0.4)]' : 'justify-start bg-muted',
          )}
        >
          <span className={cn('size-5 rounded-pill', f.available ? 'bg-[#04060c]' : 'bg-ink-secondary')} />
        </button>
      </div>
    </div>
  )
}

function Section({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn('flex flex-col', className)}>
      <h3 className="type-mono-label text-ink-tertiary">{`// ${title}`}</h3>
      {children}
    </div>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'rounded-pill border px-3.5 py-2 type-body-m-strong transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active
          ? 'border-agent bg-agent text-on-ink shadow-[0_0_18px_rgb(198_242_78/0.35)]'
          : 'border-white/12 bg-white/[0.04] text-foreground hover:border-white/25 hover:bg-white/[0.08]',
      )}
    >
      {children}
    </button>
  )
}

function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label className="group flex cursor-pointer items-center gap-2.5">
      <input type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
      <span
        className={cn(
          'flex size-5 items-center justify-center rounded-[6px] transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring',
          checked
            ? 'bg-agent text-on-ink shadow-[0_0_12px_rgb(198_242_78/0.4)]'
            : 'border border-white/16 bg-white/[0.04] group-hover:border-white/30',
        )}
      >
        {checked && <Check className="size-3.5 stroke-[3]" aria-hidden />}
      </span>
      <span className="type-body-m text-foreground">{children}</span>
    </label>
  )
}

function PriceSlider({ value, onCommit }: { value?: number; onCommit: (v: number | undefined) => void }) {
  const [draft, setDraft] = useState(value ?? PRICE_LIMIT)
  useEffect(() => {
    const current = value ?? PRICE_LIMIT
    if (draft === current) return
    const t = setTimeout(() => onCommit(draft >= PRICE_LIMIT ? undefined : draft), 300)
    return () => clearTimeout(t)
  }, [draft, value, onCommit])

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-start justify-between">
        <h3 className="type-mono-label text-ink-tertiary">{'// Giá vé'}</h3>
        <span className="type-body-m-strong text-agent">
          {draft >= PRICE_LIMIT ? 'Mọi mức giá' : `≤ ${formatVnd(draft)}`}
        </span>
      </div>
      <div className="relative h-2 rounded-pill bg-muted/90 has-focus-visible:ring-2 has-focus-visible:ring-ring">
        <div className="qm-plasma-bar h-2 rounded-pill" style={{ width: `${(draft / PRICE_LIMIT) * 100}%` }} />
        <input
          type="range"
          min={0}
          max={PRICE_LIMIT}
          step={PRICE_STEP}
          value={draft}
          onChange={(e) => setDraft(Number(e.target.value))}
          aria-label="Giá vé tối đa"
          aria-valuetext={draft >= PRICE_LIMIT ? 'Mọi mức giá' : formatVnd(draft)}
          className="absolute inset-x-0 -top-2 h-5 w-full cursor-pointer opacity-0"
        />
      </div>
      <div className="flex justify-between type-caption text-ink-tertiary">
        <span>{formatVnd(0)}</span>
        <span>{formatVnd(PRICE_LIMIT)}</span>
      </div>
    </div>
  )
}
