import { useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'

import { cn } from '@/lib/cn'

let lastGlobalPathname: string | null = null
let globalWarpSeq = 0

function resolveSectorCode(pathname: string): string {
  if (pathname === '/') return 'SECTOR 00 // ORBITAL_ORIGIN'
  if (pathname === '/events') return 'SECTOR 01 // QUANTUM_DISCOVERY'
  if (/^\/events\/[^/]+\/showtimes\/[^/]+\/seats/.test(pathname)) return 'SECTOR 03 // TACTICAL_SEAT_RADAR'
  if (pathname.startsWith('/events/')) return 'SECTOR 02 // EVENT_HOLODECK'
  if (/^\/orders\/[^/]+\/checkout/.test(pathname)) return 'SECTOR 04 // ATOMIC_SETTLEMENT'
  if (/^\/orders\/[^/]+\/success/.test(pathname) || pathname.startsWith('/tickets'))
    return 'SECTOR 05 // PHOTON_TICKET_VAULT'
  if (pathname.startsWith('/orders')) return 'SECTOR 06 // QUANTUM_ORDER_LEDGER'
  if (pathname.startsWith('/vingo')) return 'SECTOR 07 // NEURAL_AGENT_CORE'
  if (pathname.startsWith('/admin/copilot')) return 'SECTOR 08 // OPS_COPILOT_MATRIX'
  if (pathname.startsWith('/admin')) return 'SECTOR 09 // ORBITAL_COMMAND_DECK'
  if (pathname.startsWith('/checkin')) return 'SECTOR 10 // OPTICAL_GATE_SCANNER'
  if (
    pathname.startsWith('/login') ||
    pathname.startsWith('/register') ||
    pathname.startsWith('/verify-otp') ||
    pathname.startsWith('/forgot-password') ||
    pathname.startsWith('/reset-password')
  )
    return 'SECTOR 00 // BIOMETRIC_AUTH_GATE'
  return 'SECTOR 11 // QUANTUM_NODE_SYNC'
}

/**
 * Buồng Chuyển Trang & Lắp Ghép Cơ Khí Lượng Tử 2126 (Quantum Warp & Mechanical Assembly Portal):
 * Hoạt động xuyên suốt cả khi chuyển route trong cùng Layout lẫn nhảy giữa các Layout khác nhau (`/` ↔ `/events` ↔ `/vingo` ↔ `/admin`):
 * 1. Phát xung `vingo:quantum-warp` tăng tốc trường sao 3D Hyperspace & vòng Gyroscope trên `CosmicCanvas`.
 * 2. Đóng-mở 4 cánh ngàm cơ khí ở 4 cạnh màn hình + quét mặt phẳng Laser chế tạo Hologram từ đỉnh xuống đáy
 *    + khóa tâm ngắm Lục Giác Lượng Tử giải mã tọa độ Sector đích (`pointer-events: none`, không chặn thao tác).
 * 3. Tái lắp ráp đa hướng từng khối mô-đun của trang đích theo chuỗi cơ khí lệch pha (`.qm-route-stage`).
 */
export function QuantumRouteStage({ children, className }: { children: ReactNode; className?: string }) {
  const { pathname } = useLocation()
  const [pulseId, setPulseId] = useState(0)

  useEffect(() => {
    if (lastGlobalPathname === null) {
      lastGlobalPathname = pathname
      return
    }
    if (lastGlobalPathname === pathname) return
    lastGlobalPathname = pathname
    globalWarpSeq += 1
    setPulseId(globalWarpSeq)
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('vingo:quantum-warp', { detail: { pathname } }))
    }
  }, [pathname])

  const sector = resolveSectorCode(pathname)

  return (
    <>
      {pulseId > 0 && (
        <div
          key={pulseId}
          aria-hidden="true"
          className="qm-warp-portal pointer-events-none fixed inset-0 z-[45] overflow-hidden"
        >
          {/* Lưới bản vẽ CAD Hologram nhá sáng khi tái cấu trúc trang */}
          <div className="qm-warp-blueprint" />

          {/* Mặt phẳng tia Laser chế tạo lượng tử quét từ đỉnh xuống đáy màn hình */}
          <div className="qm-warp-laser-plane" />

          {/* Thanh ray hiệu chuẩn Đỉnh & Đáy + Cánh ngàm cơ khí Trái & Phải */}
          <div className="qm-warp-rail-top" />
          <div className="qm-warp-rail-bot" />
          <div className="qm-warp-wing qm-warp-wing-l">
            <span className="qm-warp-wing-pin" />
          </div>
          <div className="qm-warp-wing qm-warp-wing-r">
            <span className="qm-warp-wing-pin" />
          </div>

          {/* Tâm ngắm Lục Giác Lượng Tử & Bộ giải mã Sector đích */}
          <div className="qm-warp-hud-lock">
            <svg className="qm-warp-iris" viewBox="0 0 120 120" fill="none">
              <circle
                cx="60"
                cy="60"
                r="54"
                stroke="#22d3ee"
                strokeOpacity="0.5"
                strokeWidth="1.2"
                strokeDasharray="10 6"
              />
              <polygon
                points="60,16 98,38 98,82 60,104 22,82 22,38"
                stroke="#c6f24e"
                strokeOpacity="0.82"
                strokeWidth="1.5"
              />
              <circle cx="60" cy="60" r="24" stroke="#818cf8" strokeOpacity="0.7" strokeWidth="1.2" />
              <path d="M60 4 V14 M60 106 V116 M4 60 H14 M106 60 H116" stroke="#67e8f9" strokeWidth="1.6" />
              <circle cx="60" cy="60" r="3.5" fill="#c6f24e" />
            </svg>
            <div className="qm-warp-badge">
              <span className="qm-warp-badge-dot" />
              <span>{`ASSEMBLING // ${sector}`}</span>
            </div>
          </div>
        </div>
      )}

      <div key={pathname} className={cn('qm-route-stage', className)}>
        {children}
      </div>
    </>
  )
}
