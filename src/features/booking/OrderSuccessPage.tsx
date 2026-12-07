import { Check, Download, Mail } from 'lucide-react'
import { Link, useParams } from 'react-router'

import { useListMyTickets } from '@/api/generated/endpoints/tickets/tickets'
import { ArrowButton } from '@/design/ArrowButton'
import {
  QuantumClamps,
  QuantumGyroCompass,
  QuantumTelemetryStrip,
  trackQuantumSpotlight,
} from '@/design/QuantumAssembly'
import { TicketCard } from '@/design/ticket/TicketCard'
import { useResendTicket } from '@/design/ticket/useResendTicket'
import { Skeleton } from '@/design/ui/skeleton'
import { buildIcs, downloadIcs } from '@/lib/ics'
import { maskEmail } from '@/lib/mask'
import { formatHm } from '@/lib/time'

import { useOrderPolling } from './useOrderPolling'

export default function OrderSuccessPage() {
  const { orderId = '' } = useParams()
  const order = useOrderPolling(orderId)
  const code = order.data?.code
  const tickets = useListMyTickets(undefined, {
    query: {
      enabled: !!code,
      select: (r) => (r.data ?? []).filter((t) => t.order_code === code),
      refetchInterval: (q) => ((q.state.data?.data ?? []).some((t) => t.order_code === code) ? false : 3000),
    },
  })
  const resend = useResendTicket()

  if (order.isPending) return <Skeleton className="h-[320px] rounded-[30px]" />
  const o = order.data
  if (!o) {
    return (
      <div className="cosmic-card rounded-[30px] px-6 py-16 text-center text-foreground">
        <p className="type-h2">Không tìm thấy đơn hàng</p>
        <Link to="/orders" className="mt-4 inline-block type-body-m text-agent underline">
          Về danh sách đơn hàng
        </Link>
      </div>
    )
  }
  const list = tickets.data ?? []
  const email = o.buyer?.email

  const addToCalendar = () => {
    const s = o.showtime
    if (!s?.starts_at) return
    downloadIcs(
      `${o.code}.ics`,
      buildIcs({
        uid: o.id ?? o.code ?? 'order',
        title: o.event?.title ?? 'Sự kiện Vingo',
        startIso: s.starts_at,
        endIso: s.ends_at,
        location: s.venue?.name,
      }),
    )
  }

  return (
    <div className="flex flex-col gap-7">
      <section
        onPointerMove={trackQuantumSpotlight}
        className="cosmic-card qm-assemble qm-spotlight qm-laser-bay relative flex flex-col items-center gap-5 overflow-hidden rounded-[30px] px-6 py-12 text-center sm:px-12 sm:py-16"
      >
        <QuantumClamps variant="lime" />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 left-1/2 h-56 w-96 -translate-x-1/2 rounded-full bg-agent/22 blur-3xl"
        />
        <QuantumTelemetryStrip sector="SECTOR 05 // PHOTON TICKET FORGE" status="ISSUED // VERIFIED" />
        <div className="relative my-2 flex items-center justify-center">
          <QuantumGyroCompass className="pointer-events-none absolute size-52 opacity-75" />
          <span className="relative flex size-[76px] items-center justify-center rounded-pill bg-agent shadow-agent-glow">
            <Check className="size-9 stroke-[3] text-[#04060c]" aria-hidden />
          </span>
        </div>
        <h1 className="cosmic-display cosmic-text-platinum relative type-display-l font-bold max-sm:!text-[40px] max-sm:!leading-[1.1] max-sm:!tracking-[-1.6px]">
          Thanh toán thành công
        </h1>
        <p className="relative max-w-[560px] type-body-l text-ink-secondary">
          Đơn #{o.code} đã thanh toán{o.paid_at ? ` lúc ${formatHm(o.paid_at)}` : ''}.{' '}
          {list.length > 0 ? `${list.length} vé QR đã được phát hành` : 'Vé QR đang được phát hành'}
          {email ? ` và gửi tới ${email}` : ''}.
        </p>
        <div className="relative flex flex-wrap justify-center gap-3">
          <ArrowButton variant="primary" to="/tickets">
            Xem vé của tôi
          </ArrowButton>
          <ArrowButton onClick={addToCalendar}>Thêm vào lịch</ArrowButton>
        </div>
      </section>

      <section aria-label="Vé đã phát hành" className="flex flex-wrap justify-center gap-4">
        {list.length === 0 && tickets.isPending
          ? [0, 1].map((i) => <Skeleton key={i} className="h-[210px] w-full max-w-[420px] rounded-[22px]" />)
          : list.map((t) => <TicketCard key={t.id} ticket={t} className="max-w-[420px]" sentTo={maskEmail(email)} />)}
      </section>

      <div className="flex flex-wrap justify-center gap-4">
        <Link
          to={list[0] ? `/tickets/${list[0].id}` : '/tickets'}
          className="cosmic-pill-dark flex items-center gap-2 rounded-pill px-4 py-2.5 type-body-m-strong text-foreground"
        >
          <Download className="size-4 text-agent" aria-hidden /> Mở mã QR
        </Link>
        <button
          type="button"
          disabled={list.length === 0 || resend.isPending}
          onClick={() => resend.mutate(list.flatMap((t) => (t.id ? [t.id] : [])))}
          className="cosmic-pill-dark flex items-center gap-2 rounded-pill px-4 py-2.5 type-body-m-strong text-foreground disabled:opacity-50"
        >
          <Mail className="size-4 text-agent" aria-hidden /> Gửi lại email
        </button>
      </div>
    </div>
  )
}
