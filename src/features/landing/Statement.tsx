import { usePrefersReducedMotion, useScrollProgress } from '@/lib/hooks'

const TEXT =
  'Từ trạng thái hỗn loạn của hàng vạn chỗ ngồi rời rạc, lõi trí tuệ lượng tử hội tụ thành một quỹ đạo duy nhất — chính xác đến từng tọa độ ghế và mili-giây khóa chỗ.'

const METRICS = [
  {
    code: 'METRIC // 01',
    value: '0.012s',
    label: 'ĐỘ TRỄ HỘI TỤ NƠ-RON',
    detail: 'Phân tích đồng thời toàn bộ sơ đồ vector và trọng số tầm nhìn sân khấu.',
  },
  {
    code: 'METRIC // 02',
    value: '600.0s',
    label: 'TRƯỜNG KHÓA NGUYÊN TỬ',
    detail: 'Cô lập hoàn toàn ghế đã chọn trên máy chủ, triệt tiêu xung đột giao dịch.',
  },
  {
    code: 'METRIC // 03',
    value: '100.0%',
    label: 'XÁC THỰC ĐỒNG THUẬN',
    detail: 'Mọi lệnh ghi trạng thái và thanh toán đều yêu cầu chữ ký xác nhận của bạn.',
  },
] as const

/**
 * Sơ đồ Tiến Hóa Tín Hiệu 3 Giai Đoạn kiểu GRAINZ (Pointillist Entropy → Wave Synthesis → Quantum Lock)
 * kết hợp Tuyên ngôn bừng sáng theo cuộn & Bảng thông số khoa học.
 */
export function Statement() {
  const reduced = usePrefersReducedMotion()
  const ref = useScrollProgress<HTMLParagraphElement>({ startAt: 0.9, endAt: 0.42, enabled: !reduced, fallback: 1 })
  const words = TEXT.split(' ')
  return (
    <section className="relative mx-auto w-full max-w-[1376px] px-5 py-24 sm:px-8 lg:py-32">
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-3 font-mono text-[11px] tracking-[0.16em] text-cyan-300 uppercase">
          <span>[ SYS.02 // VẬT LÝ TÍN HIỆU & ĐỒNG BỘ HÓA ]</span>
          <span className="h-px max-w-[180px] flex-1 bg-linear-to-r from-cyan-400/50 to-transparent" />
        </div>
        <p
          ref={ref}
          className="cosmic-display max-w-[1200px] text-[clamp(26px,3.8vw,50px)] leading-[1.16] font-semibold tracking-[-0.025em]"
        >
          {words.map((w, i) => (
            <span
              key={i}
              style={{
                color: `color-mix(in srgb, #f8fafc calc(clamp(0, (var(--p, 1) * ${words.length} - ${i}), 1) * 100%), rgb(56 189 248 / 22%))`,
              }}
            >
              {w}{' '}
            </span>
          ))}
        </p>
      </div>

      {/* 3 Khối Mô Hình Hạt Khoa Học chuẩn GRAINZ */}
      <div className="mt-14 grid gap-5 md:grid-cols-3">
        {/* Pha 1: Entropy */}
        <div className="cosmic-card cosmic-reticle flex flex-col justify-between rounded-[22px] p-6">
          <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.14em] text-ink-tertiary">
            <span>PHASE // 01 · ENTROPY</span>
            <span className="text-rose-400">RAW NOISE</span>
          </div>
          <svg viewBox="0 0 260 130" className="my-4 h-[120px] w-full" aria-hidden>
            {[
              [28, 24],
              [64, 98],
              [95, 32],
              [132, 82],
              [174, 22],
              [210, 96],
              [238, 44],
              [44, 62],
              [82, 68],
              [118, 46],
              [156, 108],
              [192, 58],
              [52, 112],
              [146, 18],
              [222, 72],
              [108, 94],
              [168, 76],
              [74, 18],
              [202, 28],
              [34, 88],
            ].map(([x, y], idx) => (
              <circle
                key={idx}
                cx={x}
                cy={y}
                r={idx % 3 === 0 ? 2.6 : 1.7}
                fill={idx % 4 === 0 ? '#94a3b8' : '#475569'}
              />
            ))}
          </svg>
          <div>
            <h3 className="cosmic-display text-[19px] font-bold text-foreground uppercase">Nhiễu loạn dữ liệu thô</h3>
            <p className="mt-1 type-caption text-ink-secondary">
              Hàng chục khu vực, mức giá và trạng thái ghế biến động liên tục mỗi giây gây quá tải lựa chọn.
            </p>
          </div>
        </div>

        {/* Pha 2: Neural Wave */}
        <div className="cosmic-card cosmic-reticle flex flex-col justify-between rounded-[22px] p-6">
          <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.14em] text-ink-tertiary">
            <span>PHASE // 02 · SYNTHESIS</span>
            <span className="text-cyan-300">WAVE FILTER</span>
          </div>
          <svg viewBox="0 0 260 130" className="my-4 h-[120px] w-full" aria-hidden>
            <path d="M 10 65 Q 70 10, 130 65 T 250 65" stroke="#22d3ee" strokeWidth="1.5" fill="none" opacity="0.85" />
            <path d="M 10 65 Q 70 120, 130 65 T 250 65" stroke="#818cf8" strokeWidth="1.3" fill="none" opacity="0.7" />
            <path
              d="M 10 65 C 65 40, 195 90, 250 65"
              stroke="#c6f24e"
              strokeWidth="1"
              strokeDasharray="4 4"
              fill="none"
            />
            <circle cx="130" cy="65" r="5" fill="#22d3ee" />
            <circle cx="130" cy="65" r="14" stroke="#22d3ee" strokeOpacity="0.4" fill="none" />
          </svg>
          <div>
            <h3 className="cosmic-display text-[19px] font-bold text-foreground uppercase">Hội tụ phổ Nơ-ron</h3>
            <p className="mt-1 type-caption text-ink-secondary">
              Thuật toán đối chiếu ngân sách, khoảng cách sân khấu và tính liền kề chỉ từ một câu lệnh tiếng Việt.
            </p>
          </div>
        </div>

        {/* Pha 3: Quantum Lock */}
        <div className="cosmic-card cosmic-reticle flex flex-col justify-between rounded-[22px] p-6">
          <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.14em] text-ink-tertiary">
            <span>PHASE // 03 · SINGULARITY</span>
            <span className="text-[#c6f24e]">LOCKED</span>
          </div>
          <svg viewBox="0 0 260 130" className="my-4 h-[120px] w-full" aria-hidden>
            <circle cx="130" cy="65" r="46" stroke="#22d3ee" strokeOpacity="0.35" strokeDasharray="3 3" fill="none" />
            <circle cx="130" cy="65" r="30" stroke="#c6f24e" strokeOpacity="0.55" strokeWidth="1.2" fill="none" />
            <rect x="111" y="57" width="16" height="16" rx="4" fill="#22d3ee" />
            <rect x="133" y="57" width="16" height="16" rx="4" fill="#c6f24e" />
            <line x1="84" y1="65" x2="104" y2="65" stroke="#22d3ee" strokeWidth="1" />
            <line x1="156" y1="65" x2="176" y2="65" stroke="#22d3ee" strokeWidth="1" />
          </svg>
          <div>
            <h3 className="cosmic-display text-[19px] font-bold text-foreground uppercase">Điểm kỳ dị Khóa ghế</h3>
            <p className="mt-1 type-caption text-ink-secondary">
              Cặp ghế tối ưu được đóng băng 600 giây cho riêng bạn, sẵn sàng xuất mã Photon QR ngay sau VNPay.
            </p>
          </div>
        </div>
      </div>

      {/* Bảng Thông Số Đo Lường */}
      <div className="mt-12 grid gap-6 border-t border-cyan-400/15 pt-10 sm:grid-cols-3 sm:gap-0">
        {METRICS.map((m, idx) => (
          <div
            key={m.code}
            className={
              idx > 0
                ? 'flex flex-col gap-2 sm:border-l sm:border-cyan-400/15 sm:pl-8 lg:pl-12'
                : 'flex flex-col gap-2 sm:pr-8'
            }
          >
            <span className="font-mono text-[10px] tracking-[0.15em] text-cyan-300/80">
              {m.code} · {m.label}
            </span>
            <span className="cosmic-display cosmic-text-platinum text-[clamp(40px,4.8vw,64px)] leading-none font-bold tracking-[-0.03em] tabular-nums">
              {m.value}
            </span>
            <p className="max-w-[320px] pt-1 type-body-m text-ink-secondary">{m.detail}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
