import { ChevronsRight } from 'lucide-react'
import { useId, useState } from 'react'
import { Link } from 'react-router'

import { cn } from '@/lib/cn'

import { agentPath } from './agentLink'

const ITEMS = [
  {
    code: 'SPEC // 01',
    q: 'Ghế được giữ trong bao lâu?',
    a: 'Trường khóa nguyên tử duy trì chính xác 600 giây (10 phút) kể từ thời điểm bạn bấm xác nhận. Nếu quá chu kỳ chưa đối soát thanh toán, máy chủ tự động giải phóng tọa độ ghế.',
  },
  {
    code: 'SPEC // 02',
    q: 'Vingo có tự trừ tiền của tôi không?',
    a: 'Không bao giờ. Kiến trúc Human-in-the-loop bắt buộc mọi thao tác giữ chỗ hoặc khởi tạo thanh toán đều chờ chữ ký xác nhận “Đồng ý” của bạn trước khi chuyển sang cổng VNPay.',
  },
  {
    code: 'SPEC // 03',
    q: 'Tôi có thể huỷ hoặc đổi ghế sau khi thanh toán?',
    a: 'Mã vé quang học sau khi phát hành là bất biến (chưa hỗ trợ hoàn/đổi sau thanh toán), vì vậy hệ thống luôn hiển thị bảng đối chiếu khu, hàng ghế và biểu phí minh bạch trước khi chốt.',
  },
  {
    code: 'SPEC // 04',
    q: 'Vé được gửi qua đâu?',
    a: 'Ngay khi VNPay xác nhận giao dịch thành công, vé điện tử Photon QR định danh được truyền thẳng về email đăng ký và đồng bộ tức thời trong phân khu “Vé của tôi”.',
  },
]

export function Faq() {
  const [open, setOpen] = useState<number | null>(0)
  const base = useId()
  return (
    <section
      aria-labelledby="faq-title"
      className="mx-auto flex w-full max-w-[1376px] flex-col gap-10 px-5 py-24 sm:px-8 lg:flex-row lg:gap-16 lg:py-32"
    >
      <div className="flex shrink-0 flex-col items-start gap-5 lg:w-[440px]">
        <p className="font-mono text-[11px] tracking-[0.16em] text-cyan-300 uppercase">
          [ SYS.06 // TÀI LIỆU KỸ THUẬT & VẬN HÀNH ]
        </p>
        <h2 id="faq-title" className="cosmic-display cosmic-text-platinum max-w-[440px] type-h1 font-bold uppercase">
          Thông số giao thức đặt vé.
        </h2>
        <p className="max-w-[390px] type-body-m text-ink-secondary">
          Cần truy vấn trực tiếp trạng thái đơn hàng hoặc cổng kiểm soát? Mở kênh liên lạc với Lõi AI Vingo bất cứ lúc
          nào.
        </p>
        <Link
          to={agentPath()}
          className="cosmic-pill-light group relative flex h-[54px] items-center rounded-[14px] pr-6 pl-[73px] font-mono text-[12px] font-bold tracking-[0.08em] uppercase"
        >
          <span
            aria-hidden
            className="absolute top-[5px] left-[5px] flex h-11 w-12 items-center justify-center rounded-[10px] bg-[#030714] text-cyan-300 transition-[left] duration-500 ease-[cubic-bezier(.2,.8,.2,1)] motion-safe:group-hover:left-[calc(100%-53px)] motion-safe:group-focus-visible:left-[calc(100%-53px)]"
          >
            <ChevronsRight className="size-5" />
          </span>
          <span className="transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] motion-safe:group-hover:-translate-x-[49px] motion-safe:group-focus-visible:-translate-x-[49px]">
            Kết nối Lõi AI
          </span>
        </Link>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {ITEMS.map((it, i) => {
          const isOpen = open === i
          const panel = `${base}-p${i}`
          const btn = `${base}-b${i}`
          return (
            <div
              key={it.q}
              className={cn(
                'cosmic-card rounded-[18px] px-6 py-[22px] transition-all duration-250',
                isOpen ? 'border-cyan-400/50 shadow-[0_0_36px_rgb(34_211_238/0.12)]' : 'hover:border-cyan-400/30',
              )}
            >
              <h3>
                <button
                  id={btn}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panel}
                  onClick={() => setOpen(isOpen ? null : i)}
                  className="flex w-full items-center justify-between gap-4 text-left"
                >
                  <span className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3.5">
                    <span className="font-mono text-[10px] tracking-[0.14em] text-cyan-300">{it.code}</span>
                    <span className="type-h4 text-foreground">{it.q}</span>
                  </span>
                  <span
                    data-open={isOpen}
                    aria-hidden
                    className={cn(
                      'lp-acc-icon relative flex size-8 shrink-0 items-center justify-center rounded-full transition-colors duration-250',
                      isOpen
                        ? 'bg-cyan-400 text-[#020617]'
                        : 'border border-cyan-400/25 bg-cyan-400/[0.06] text-cyan-200',
                    )}
                  >
                    <span className="absolute h-0.5 w-3 rounded-full bg-current" />
                    <span className="lp-acc-bar lp-acc-bar-v absolute h-3 w-0.5 rounded-full bg-current" />
                  </span>
                </button>
              </h3>
              <section id={panel} aria-labelledby={btn} data-open={isOpen} className="lp-acc-body">
                <div className="overflow-hidden">
                  <p className="max-w-[660px] pt-3.5 type-body-m text-ink-secondary">{it.a}</p>
                </div>
              </section>
            </div>
          )
        })}
      </div>
    </section>
  )
}
