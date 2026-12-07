import type { PointerEvent } from 'react'

import { cn } from '@/lib/cn'

/** Cập nhật tọa độ ánh sáng khúc xạ Hologram theo con trỏ chuột trên các mô-đun Lượng Tử. */
export function trackQuantumSpotlight(event: PointerEvent<HTMLElement>) {
  const rect = event.currentTarget.getBoundingClientRect()
  event.currentTarget.style.setProperty('--qx', `${(event.clientX - rect.left).toFixed(1)}px`)
  event.currentTarget.style.setProperty('--qy', `${(event.clientY - rect.top).toFixed(1)}px`)
}

/**
 * 4 Ngàm Kẹp Cơ Khí Lượng Tử (Mechanical Assembly Corner Clamps):
 * Khi mô-đun xuất hiện, 4 ngàm bay từ ngoài vào và khóa chặt 4 góc thẻ với xung ánh sáng Cyan/Lime;
 * khi di chuột vào thẻ, 4 ngàm siết nhẹ vào tâm như cơ cấu khóa quang học tàu vũ trụ.
 */
export function QuantumClamps({
  variant = 'cyan',
  className,
}: {
  variant?: 'cyan' | 'lime' | 'plasma'
  className?: string
}) {
  return (
    <span aria-hidden="true" data-variant={variant} className={cn('qm-clamps pointer-events-none', className)}>
      <i className="qm-clamp qm-clamp-tl" />
      <i className="qm-clamp qm-clamp-tr" />
      <i className="qm-clamp qm-clamp-bl" />
      <i className="qm-clamp qm-clamp-br" />
    </span>
  )
}

/**
 * Dải Telemetry Sóng Lượng Tử & Piston Hiệu Chuẩn 2126 (hoàn toàn `aria-hidden="true"` để giữ sạch ngữ nghĩa & test).
 */
export function QuantumTelemetryStrip({
  sector,
  status = 'LOCKED // 60HZ',
  className,
}: {
  sector: string
  status?: string
  className?: string
}) {
  return (
    <div aria-hidden="true" className={cn('qm-telemetry-strip', className)}>
      <span className="qm-telemetry-beacon" />
      <span className="qm-telemetry-sector">{sector}</span>
      <svg className="qm-telemetry-wave" viewBox="0 0 92 16" fill="none">
        <path className="qm-wave-base" d="M0 8 H16 L22 2 L28 14 L34 5 L40 11 L46 8 H62 L68 3 L74 13 L80 8 H92" />
        <path className="qm-wave-live" d="M0 8 H16 L22 2 L28 14 L34 5 L40 11 L46 8 H62 L68 3 L74 13 L80 8 H92" />
      </svg>
      <span className="qm-pistons">
        <i style={{ animationDelay: '0ms' }} />
        <i style={{ animationDelay: '180ms' }} />
        <i style={{ animationDelay: '360ms' }} />
        <i style={{ animationDelay: '540ms' }} />
      </span>
      <span className="qm-telemetry-status hidden sm:inline">{status}</span>
    </div>
  )
}

/**
 * Thanh Ray Bản Vẽ Cơ Khí (Mechanical Blueprint Docking Rail):
 * Phân tách các khoang dữ liệu bằng khớp nối cơ khí và xung photon chạy dọc đường ray.
 */
export function QuantumBlueprintRail({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn('qm-blueprint-rail', className)}>
      <span className="qm-rail-node" />
      <span className="qm-rail-track">
        <i className="qm-rail-photon" />
      </span>
      <span className="qm-rail-node" />
    </div>
  )
}

/**
 * La Bàn Gyroscope Thiên Văn Đa Vòng Xoay Ngược Chiều (Astrometric Targeting Gyroscope 2126).
 */
export function QuantumGyroCompass({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 220 220"
      fill="none"
      className={cn('pointer-events-none select-none', className)}
    >
      <g className="qm-gyro-outer" style={{ transformOrigin: '110px 110px' }}>
        <circle cx="110" cy="110" r="100" stroke="rgb(34 211 238 / 0.24)" strokeWidth="1" strokeDasharray="5 9" />
        <circle cx="110" cy="110" r="88" stroke="rgb(129 140 248 / 0.18)" strokeWidth="0.8" />
        <path
          d="M110 4 V16 M110 204 V216 M4 110 H16 M204 110 H216"
          stroke="rgb(103 232 249 / 0.55)"
          strokeWidth="1.5"
        />
      </g>
      <g className="qm-gyro-mid" style={{ transformOrigin: '110px 110px' }}>
        <circle
          cx="110"
          cy="110"
          r="68"
          stroke="rgb(198 242 78 / 0.28)"
          strokeWidth="1.1"
          strokeDasharray="26 14 6 14"
        />
        <circle cx="178" cy="110" r="2.6" fill="#c6f24e" />
        <circle cx="42" cy="110" r="2.2" fill="#22d3ee" />
      </g>
      <g className="qm-gyro-inner" style={{ transformOrigin: '110px 110px' }}>
        <polygon
          points="110,64 150,87 150,133 110,156 70,133 70,87"
          stroke="rgb(34 211 238 / 0.32)"
          strokeWidth="1"
          strokeDasharray="120"
          className="qm-blueprint-poly"
        />
        <circle cx="110" cy="110" r="24" stroke="rgb(186 230 253 / 0.32)" strokeWidth="0.9" strokeDasharray="3 5" />
      </g>
      <circle cx="110" cy="110" r="3.5" fill="#22d3ee" fillOpacity="0.85" />
    </svg>
  )
}
