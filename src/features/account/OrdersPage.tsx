import { useInfiniteQuery } from '@tanstack/react-query'
import { ChevronRight, ShieldCheck } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'

import { getListMyOrdersQueryKey, listMyOrders } from '@/api/generated/endpoints/booking/booking'
import type { Order } from '@/api/generated/model'
import { Mascot } from '@/design/Mascot'
import { StatusBadge } from '@/design/StatusBadge'
import { Skeleton } from '@/design/ui/skeleton'
import { formatVnd } from '@/lib/money'
import { matchesQuery } from '@/lib/textMatch'
import { formatDayMonthHm } from '@/lib/time'

import { ORDER_STATUS, ticketCount } from './orderView'
import { SearchChip } from './SearchChip'

const COLS = 'md:grid md:grid-cols-[110px_minmax(0,1fr)_130px_130px_170px_120px] md:items-center md:gap-4'

export default function OrdersPage() {
  const apiParams = { limit: 50 }
  const query = useInfiniteQuery({
    queryKey: [...getListMyOrdersQueryKey(apiParams), 'infinite'],
    queryFn: ({ pageParam, signal }) => listMyOrders({ ...apiParams, cursor: pageParam }, { signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  })
  const q = useSearchParams()[0].get('q') ?? ''
  const orders = (query.data?.pages.flatMap((p) => p.data ?? []) ?? []).filter((o) =>
    matchesQuery(q, o.code, o.event?.title),
  )

  return (
    <section className="flex flex-col gap-8 pt-1">
      <header className="flex flex-col gap-3 border-b border-white/10 pt-6 pb-6">
        <p className="type-mono-label tracking-[0.12em] text-agent uppercase">{'// Lịch sử đơn hàng'}</p>
        <h1 className="cosmic-display cosmic-text-platinum type-display-l font-bold">Đơn hàng</h1>
        <SearchChip />
      </header>

      <div className="cosmic-card rounded-[24px] p-4 sm:p-8">
        {query.isPending ? (
          <div className="flex flex-col gap-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : query.isError ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <Mascot state="sorry" className="size-20" />
            <p className="type-h3">Không tải được đơn hàng</p>
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="cosmic-pill-light rounded-pill px-5 py-2.5 type-body-m-strong"
            >
              Thử lại
            </button>
          </div>
        ) : orders.length === 0 && q ? (
          <p className="py-10 text-center type-body-m text-ink-secondary">Không có đơn nào khớp “{q}”.</p>
        ) : orders.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <Mascot state="asking" className="size-20" />
            <p className="type-h3">Bạn chưa có đơn hàng nào</p>
            <Link to="/events" className="cosmic-pill-light rounded-pill px-5 py-2.5 type-body-m-strong">
              Khám phá sự kiện
            </Link>
          </div>
        ) : (
          <table className="w-full border-collapse text-left max-md:block">
            <thead className="max-md:hidden">
              <tr className={COLS + ' border-b border-line pb-4'}>
                {['Mã đơn', 'Sự kiện', 'Ngày đặt', 'Tổng tiền', 'Trạng thái'].map((h) => (
                  <th key={h} scope="col" className="type-mono-small font-normal text-ink-tertiary uppercase">
                    {h}
                  </th>
                ))}
                <th scope="col" className="sr-only">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="max-md:block">
              {orders.map((o) => (
                <OrderRow key={o.id} order={o} />
              ))}
            </tbody>
          </table>
        )}
        {query.hasNextPage && (
          <button
            type="button"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
            className="cosmic-pill-dark mx-auto mt-4 block rounded-pill px-5 py-2.5 type-body-m-strong text-foreground disabled:opacity-50"
          >
            Tải thêm
          </button>
        )}
      </div>

      <p className="cosmic-card flex items-center gap-3 rounded-[20px] px-6 py-4 type-caption text-ink-secondary">
        <ShieldCheck className="size-4 shrink-0 text-agent" aria-hidden />
        <span>
          Đơn “Đang xem xét”: tiền đã về nhưng đơn hết hạn hoặc lệch số tiền — đội vận hành sẽ xử lý trong 24h, bạn
          không cần thao tác thêm.
        </span>
      </p>
    </section>
  )
}

function OrderRow({ order }: { order: Order }) {
  const status = ORDER_STATUS[order.status ?? 'PENDING']
  const pending = order.status === 'PENDING'
  const count = ticketCount(order)
  return (
    <tr className={COLS + ' border-b border-line py-4 last:border-b-0 max-md:block md:min-h-[48px] md:py-3'}>
      <td className="type-mono-small font-normal text-agent max-md:block">#{order.code}</td>
      <td className="type-body-m text-foreground max-md:mt-1 max-md:block">
        {order.event?.title}
        {count > 0 && ` · ${count} vé`}
      </td>
      <td className="type-body-m text-ink-secondary max-md:hidden">
        {order.created_at ? formatDayMonthHm(order.created_at) : '—'}
      </td>
      <td className="type-body-m-strong text-foreground max-md:mt-1 max-md:block">
        {order.total_amount != null ? formatVnd(order.total_amount) : '—'}
      </td>
      <td className="max-md:mt-2 max-md:block">
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </td>
      <td className="flex justify-end max-md:mt-3">
        {pending ? (
          <Link
            to={`/orders/${order.id}/checkout`}
            className="rounded-pill bg-agent px-5 py-2 type-body-m-strong text-on-ink shadow-[0_0_16px_rgb(198_242_78/0.35)]"
          >
            Thanh toán
          </Link>
        ) : (
          <Link
            to={`/orders/${order.id}`}
            className="flex items-center gap-1 type-body-m-strong text-ink-secondary transition-colors hover:text-foreground"
          >
            Chi tiết <ChevronRight className="size-4" aria-hidden />
          </Link>
        )}
      </td>
    </tr>
  )
}
