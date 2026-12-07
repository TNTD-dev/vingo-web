import { Orbit } from 'lucide-react'

import { ArrowButton } from '@/design/ArrowButton'
import { CosmicCanvas } from '@/design/CosmicCanvas'

function StatusPage({ code, eyebrow, message }: { code: string; eyebrow: string; message: string }) {
  return (
    <div className="cosmic-theme relative isolate flex min-h-[75dvh] flex-col items-center justify-center gap-5 overflow-hidden rounded-[28px] bg-canvas p-6 text-center text-foreground">
      <CosmicCanvas variant="horizon" density={0.8} />
      <span className="relative inline-flex items-center gap-2 rounded-pill border border-white/14 bg-white/[0.05] px-3.5 py-1.5 type-mono-small text-agent backdrop-blur-md">
        <Orbit className="size-3.5" aria-hidden />
        {eyebrow}
      </span>
      <p className="cosmic-display cosmic-text-platinum relative text-[clamp(80px,16vw,160px)] leading-none font-bold tracking-[-0.06em]">
        {code}
      </p>
      <p className="relative max-w-[420px] type-body-l text-ink-secondary">{message}</p>
      <div className="relative pt-2">
        <ArrowButton variant="primary" to="/">
          Về trạm điều khiển chính
        </ArrowButton>
      </div>
    </div>
  )
}

export function NotFoundPage() {
  return (
    <StatusPage
      code="404"
      eyebrow="// MẤT TÍN HIỆU QUỸ ĐẠO"
      message="Tọa độ không gian bạn đang tìm không tồn tại hoặc đã di chuyển sang quỹ đạo khác."
    />
  )
}

export function ForbiddenPage() {
  return (
    <StatusPage
      code="403"
      eyebrow="// KHU VỰC GIỚI HẠN QUYỀN TRUY CẬP"
      message="Tài khoản hiện tại không có thẩm quyền truy cập phân khu điều hành này."
    />
  )
}
