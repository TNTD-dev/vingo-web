import { useEffect, useState } from 'react'

/**
 * Thanh Telemetry Khoa Học Vũ Trụ trên đỉnh trang (inspired by SpaceX Dragon HUD & GRAINZ):
 * Hiển thị trạng thái Node quỹ đạo, độ trễ mạng nơ-ron, tọa độ trạm mặt đất và đồng hồ nguyên tử thời gian thực.
 */
export function TelemetryBar() {
  const [clock, setClock] = useState('SYNCING...')

  useEffect(() => {
    const update = () => {
      const now = new Date()
      const h = String(now.getHours()).padStart(2, '0')
      const m = String(now.getMinutes()).padStart(2, '0')
      const s = String(now.getSeconds()).padStart(2, '0')
      setClock(`${h}:${m}:${s} UTC+7`)
    }
    update()
    const id = setInterval(update, 1000)
    return () => clearInterval(id)
  }, [])

  return (
    <div
      aria-hidden
      className="relative z-40 hidden border-b border-cyan-400/15 bg-[#020510]/85 px-4 py-1.5 font-mono text-[10px] tracking-[0.14em] text-ink-tertiary uppercase backdrop-blur-md sm:px-8 md:block"
    >
      <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4">
        <div className="flex items-center gap-5">
          <span className="inline-flex items-center gap-2 text-cyan-300">
            <span className="size-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
            ORBITAL NODE // VN-SGN-01
          </span>
          <span className="hidden lg:inline">NEURAL LATENCY: 0.012s</span>
          <span className="hidden xl:inline">ATOMIC LOCK TTL: 600.00s</span>
        </div>

        <div className="flex items-center gap-2 text-indigo-300/80">
          <span className="inline-flex h-2.5 items-end gap-[2px]">
            {[0.4, 0.9, 0.6, 1, 0.5].map((h, i) => (
              <span
                key={i}
                className="cosmic-wave-bar w-[2px] rounded-full bg-cyan-400"
                style={{ height: `${h * 10}px`, animationDelay: `${i * 140}ms` }}
              />
            ))}
          </span>
          <span>[ QUANTUM TICKETING PROTOCOL v4.2 ]</span>
        </div>

        <div className="flex items-center gap-5">
          <span className="hidden lg:inline">10.7769° N · 106.7009° E</span>
          <span className="text-cyan-200 tabular-nums">{clock}</span>
        </div>
      </div>
    </div>
  )
}
