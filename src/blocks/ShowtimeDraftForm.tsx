import { useMemo, useState } from 'react'
import { Button } from '@/design/ui/button'
import { formatDateTime, formatDayMonthTime } from '@/lib/time'
import { localDateTime, toUtc } from '@/features/admin-catalog/catalog'
import { type ShowtimeDraft, readShowtimeForm, timeKeys } from '@/blocks/eventPayloads'
import {
  EventField,
  eventInputClass,
  useEventPreview,
  OpenEventPanel,
  EventFormHeading,
  eventCardClass,
  eventPrimaryClass,
  eventLabelClass,
} from '@/blocks/eventFormUi'
import type { Showtime } from '@/blocks/eventPanelState'
import { cn } from '@/lib/cn'
import type { BlockProps } from '@/blocks/types'

const labels = ['Mở bán', 'Đóng bán', 'Bắt đầu', 'Kết thúc'] as const

export function ShowtimeDraftForm(props: BlockProps) {
  const form = useMemo(() => readShowtimeForm(props.block), [props.block])
  return form ? <ShowtimeFields {...props} form={form} /> : <p>Thông tin suất diễn không hợp lệ.</p>
}

function ShowtimeFields({ form, block, onEventDraft, awaiting, readOnly }: BlockProps & { form: Showtime }) {
  const [fields, setFields] = useState(() =>
    timeKeys.map((key) => {
      const [date = '', time = ''] = localDateTime(form.prefill[key]).split('T')
      return { date, time }
    }),
  )
  const [sent, setSent] = useState(false)
  const locked = readOnly || sent || form.eventStatus === 'CANCELLED'
  const draft = useMemo(() => {
    const result: Partial<ShowtimeDraft> = { event_id: form.eventId }
    fields.forEach(({ date, time }, index) => {
      const value = `${date}T${time}`
      const key = timeKeys[index]
      const suggested = form.prefill[key]
      if (suggested && value === localDateTime(suggested)) result[key] = new Date(suggested).toISOString()
      else if (date && time && Number.isFinite(Date.parse(`${value}+07:00`))) result[key] = toUtc(value)
    })
    return result
  }, [fields, form.eventId, form.prefill])
  const preview = useMemo(() => ({ step: 2 as const, form, draft }), [form, draft])
  useEventPreview(block.id, preview)
  const times = timeKeys.map((key) => Date.parse(draft[key] ?? ''))
  const wrong = [times[0] >= times[1], times[1] > times[2], times[2] >= times[3]]
  const hours = Math.floor((times[1] - times[0]) / 3600000)
  const known = times.filter(Number.isFinite)
  const first = Math.min(...known)
  const duration = Math.max(...known) - first
  const positions = times.map((time) => (duration > 0 ? ((time - first) / duration) * 100 : 50))
  const [sale_opens_at, sale_closes_at, starts_at, ends_at] = timeKeys.map((key) => draft[key])
  return (
    <form
      aria-label="Soạn suất diễn"
      className={eventCardClass}
      onSubmit={(e) => {
        e.preventDefault()
        if (locked || awaiting || wrong.some(Boolean) || !sale_opens_at || !sale_closes_at || !starts_at || !ends_at)
          return
        if (
          onEventDraft?.('Tạo suất diễn ' + formatDateTime(starts_at), {
            showtime_draft: { event_id: form.eventId, sale_opens_at, sale_closes_at, starts_at, ends_at },
          })
        )
          setSent(true)
      }}
    >
      <EventFormHeading title="Soạn suất diễn" step={2} />
      <OpenEventPanel block={block} />
      <div className="space-y-3 rounded-xl border border-line bg-surface p-3">
        <div aria-hidden className="relative mx-1 h-4">
          <div className="absolute inset-x-0 top-1/2 border-t border-line" />
          {positions.slice(0, 3).map((start, i) => {
            if (!Number.isFinite(times[i]) || !Number.isFinite(times[i + 1])) return null
            const end = positions[i + 1]
            return (
              <span
                key={timeKeys[i]}
                style={{ left: `${Math.min(start, end)}%`, width: `${Math.abs(end - start)}%` }}
                className={cn(
                  'absolute top-1/2 min-w-px -translate-y-1/2 border-t-2',
                  i === 1 && 'border-dashed',
                  wrong[i]
                    ? 'border-danger'
                    : i === 0
                      ? 'border-agent'
                      : i === 1
                        ? 'border-ink-tertiary'
                        : 'border-ink',
                )}
              />
            )
          })}
          {positions.map(
            (position, i) =>
              Number.isFinite(times[i]) && (
                <span
                  key={timeKeys[i]}
                  style={{ left: `${position}%` }}
                  className={cn(
                    'absolute top-1/2 h-2 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full',
                    wrong[i] || wrong[i - 1] ? 'bg-danger' : i < 2 ? 'bg-agent' : 'bg-ink',
                  )}
                />
              ),
          )}
        </div>
        <ol aria-label="Trục thời gian" className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
          {labels.map((label, i) => {
            const iso = draft[timeKeys[i]]
            return (
              <li key={label} className={cn('type-caption', (wrong[i] || wrong[i - 1]) && 'text-danger')}>
                <span className={eventLabelClass}>{label}</span>
                {iso ? <time dateTime={iso}>{formatDayMonthTime(iso)}</time> : '—'}
              </li>
            )
          })}
        </ol>
      </div>
      {hours >= 0 && (
        <p className="type-caption">
          Mở bán {Math.floor(hours / 24)} ngày {hours % 24} giờ
        </p>
      )}
      {wrong.some(Boolean) && (
        <p role="alert" className="type-caption text-danger">
          Giờ không đúng thứ tự. Mở bán phải trước đóng bán, đóng bán không muộn hơn bắt đầu và kết thúc phải sau bắt
          đầu.
        </p>
      )}
      <fieldset disabled={locked} className="grid min-w-0 grid-cols-2 gap-3">
        {fields.map(({ date, time }, index) => {
          const suggested =
            !!form.prefill[timeKeys[index]] && localDateTime(form.prefill[timeKeys[index]]) === `${date}T${time}`
          return (
            <div key={timeKeys[index]} className="min-w-0 space-y-1">
              <EventField label={`Ngày ${labels[index].toLowerCase()}`} suggested={suggested}>
                <input
                  type="date"
                  className={eventInputClass}
                  value={date}
                  onChange={(e) => {
                    const next = e.target.value
                    setFields((previous) =>
                      previous.map((field, i) => (i === index ? { ...field, date: next } : field)),
                    )
                  }}
                />
              </EventField>
              <EventField label={`Giờ ${labels[index].toLowerCase()}`} suggested={suggested}>
                <input
                  type="time"
                  className={eventInputClass}
                  value={time}
                  onChange={(e) => {
                    const next = e.target.value
                    setFields((previous) =>
                      previous.map((field, i) => (i === index ? { ...field, time: next } : field)),
                    )
                  }}
                />
              </EventField>
            </div>
          )
        })}
      </fieldset>
      <p className="type-caption">
        Sơ đồ: {form.layout.venue} · {form.layout.name} — THEO SỰ KIỆN
      </p>
      <p className="type-caption text-ink-secondary">Giờ Việt Nam (UTC+7)</p>
      {!locked && (
        <Button
          className={eventPrimaryClass}
          disabled={!onEventDraft || awaiting || times.some(Number.isNaN) || wrong.some(Boolean)}
        >
          Xem lại &amp; tạo suất
        </Button>
      )}
      {sent && <output className="block type-caption text-ink-secondary">Đã gửi để xem lại.</output>}
    </form>
  )
}
