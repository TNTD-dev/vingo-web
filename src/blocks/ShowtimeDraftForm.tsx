import { useMemo, useState } from 'react'
import { Button } from '@/design/ui/button'
import { formatDateTime } from '@/lib/time'
import { localDateTime, toUtc } from '@/features/admin-catalog/catalog'
import { type ShowtimeDraft, readShowtimeForm, timeKeys } from '@/blocks/eventPayloads'
import { EventField, eventInputClass, useEventPreview, OpenEventPanel } from '@/blocks/eventFormUi'
import type { Showtime } from '@/blocks/eventPanelState'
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
  const [sale_opens_at, sale_closes_at, starts_at, ends_at] = timeKeys.map((key) => draft[key])
  return (
    <form
      aria-label="Soạn suất diễn"
      className="w-full max-w-lg space-y-3 rounded-lg border border-line bg-surface p-4"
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
      <h3 className="type-h4">Soạn suất diễn</h3>
      <OpenEventPanel block={block} />
      <ol aria-label="Trục thời gian" className="grid grid-cols-4 gap-1 type-caption">
        {labels.map((label, i) => (
          <li
            key={label}
            className={`border-t-4 pt-1 ${wrong[i] ? 'border-danger text-danger' : i === 0 ? 'border-agent' : i === 2 ? 'border-ink' : 'border-line'}`}
          >
            {label}
          </li>
        ))}
      </ol>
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
        <Button disabled={!onEventDraft || awaiting || times.some(Number.isNaN) || wrong.some(Boolean)}>
          Xem lại &amp; tạo suất
        </Button>
      )}
      {sent && <p className="type-caption">Đã gửi để xem lại.</p>}
    </form>
  )
}
