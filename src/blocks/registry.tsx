import { lazy, Suspense, type ComponentType } from 'react'

import { normalizeBlock, type ChatBlockType } from '@/features/chat/chatApi'

import { EventForm } from '@/blocks/EventForm'
import { ShowtimeDraftForm } from '@/blocks/ShowtimeDraftForm'
import { EventPricingForm } from '@/blocks/EventPricingForm'
import { PublishCheck } from '@/blocks/PublishCheck'

import { ActionResult } from './ActionResult'
import { blockView } from './adminPayloads'
import { AdminTable } from './AdminTable'
import { Chart } from './Chart'
import { ConfirmAction } from './ConfirmAction'
import { EventList } from './EventList'
import { OrderSummary } from './OrderSummary'
import { PaymentQR } from './PaymentQR'
import { PaymentStatus } from './PaymentStatus'
import { ReviewTable } from './ReviewTable'
import { SeatLock } from './SeatLock'
import { SeatMap } from './SeatMap'
import { ShowtimeForm } from './ShowtimeForm'
import { ShowtimeList } from './ShowtimeList'
import { StatCards } from './StatCards'
import { Ticket } from './Ticket'
import { TicketList } from './TicketList'
import type { BlockProps } from './types'
import { VenueImportPreview } from '@/blocks/VenueImportPreview'
import { ZoneAvailability } from './ZoneAvailability'

const LazyVenueForm = lazy(() => import('@/blocks/VenueForm').then(({ VenueForm }) => ({ default: VenueForm })))

function VenueForm(props: BlockProps) {
  return (
    <Suspense fallback={<output className="type-caption text-ink-secondary">Đang mở thẻ tạo sân…</output>}>
      <LazyVenueForm {...props} />
    </Suspense>
  )
}

/** Mỗi ChatBlockType trong contract có đúng một component. Thêm type mới → TS báo thiếu ở đây. */
const registry: Record<ChatBlockType, ComponentType<BlockProps>> = {
  SeatMap,
  OrderSummary,
  PaymentQR,
  Ticket,
  ConfirmAction,
  StatCards,
  Chart,
  EventList,
  ShowtimeList,
  ZoneAvailability,
  PaymentStatus,
  TicketList,
  AdminTable,
  ActionResult,
  EventForm,
  ShowtimeDraftForm,
  EventPricingForm,
  PublishCheck,
  VenueForm,
  VenueImportPreview,
}

/**
 * Dạng hiển thị mở rộng của Admin Copilot, chọn bằng `payload.view` trên block có sẵn
 * (contract chưa có block type riêng cho bảng duyệt, form suất, khoá ghế).
 */
const views = {
  review_table: ReviewTable,
  showtime_form: ShowtimeForm,
  seat_lock: SeatLock,
} as const

export function BlockView(props: BlockProps) {
  const block = normalizeBlock(props.block)
  const view = blockView(block)
  const Component = view ? views[view] : block.type ? registry[block.type] : undefined
  if (!Component) return <div className="text-xs text-muted-foreground">Block không hỗ trợ: {block.type}</div>
  return <Component {...props} block={block} />
}
