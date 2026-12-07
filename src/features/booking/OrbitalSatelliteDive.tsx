import { useEffect, useRef } from 'react'

import { cn } from '@/lib/cn'

const DURATION_MS = 3050

// Đường bờ biển & dải đô thị Đông Nam Á / Việt Nam (tọa độ kinh độ - vĩ độ thực tế để chiếu lên quả cầu 3D)
const VIETNAM_COAST: [number, number][] = [
  [108.0, 21.5],
  [106.6, 20.8],
  [105.8, 19.8],
  [106.5, 18.0],
  [107.6, 16.5],
  [108.3, 16.0],
  [109.2, 13.8],
  [109.2, 11.9],
  [108.0, 10.9],
  [106.7, 10.4],
  [105.1, 8.6],
  [104.5, 10.4],
]

const ASIA_LANDMASSES: [number, number][][] = [
  // Đông Á & Bán đảo Đông Dương
  [
    [96, 17],
    [101, 13],
    [103, 10.5],
    [105.1, 8.6],
    [108.9, 11.5],
    [109.2, 14.5],
    [107.5, 17],
    [106.2, 20.5],
    [110, 21.5],
    [114, 22.5],
    [118, 24.5],
    [121.5, 29],
    [120, 35],
    [112, 38],
    [100, 34],
    [95, 24],
  ],
  // Quần đảo Philippines / Borneo lân cận
  [
    [114, 4.5],
    [118, 6.5],
    [117.5, 1.5],
    [111, 1.0],
    [110, 3.5],
  ],
  [
    [120.5, 14.5],
    [122.5, 16.5],
    [124, 12.5],
    [121.5, 11.5],
  ],
]

const CITY_CLUSTERS: { lon: number; lat: number; size: number; bright?: boolean }[] = [
  { lon: 106.7, lat: 10.78, size: 3.2, bright: true }, // TP.HCM
  { lon: 105.85, lat: 21.03, size: 2.8, bright: true }, // Hà Nội
  { lon: 108.2, lat: 16.05, size: 2.4, bright: true }, // Đà Nẵng
  { lon: 100.5, lat: 13.75, size: 2.3 }, // Bangkok
  { lon: 103.8, lat: 1.35, size: 2.3 }, // Singapore
  { lon: 114.17, lat: 22.3, size: 2.6 }, // Hong Kong
  { lon: 121.5, lat: 25.03, size: 2.4 }, // Taipei
  { lon: 121.47, lat: 31.23, size: 2.7 }, // Shanghai
  { lon: 139.69, lat: 35.68, size: 2.6 }, // Tokyo
]

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v))
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp01((x - edge0) / Math.max(0.0001, edge1 - edge0))
  return t * t * (3 - 2 * t)
}

function resolveCoords(venueName?: string) {
  const lower = (venueName ?? '').toLowerCase()
  if (lower.includes('hà nội') || lower.includes('mỹ đình') || lower.includes('hàng đẫy'))
    return { lat: 21.0285, lon: 105.8542, tag: '21.0285° N · 105.8542° E // HANOI SECTOR' }
  if (lower.includes('đà nẵng') || lower.includes('hòa xuân'))
    return { lat: 16.0544, lon: 108.2022, tag: '16.0544° N · 108.2022° E // DANANG SECTOR' }
  return { lat: 10.7608, lon: 106.6625, tag: '10.7608° N · 106.6625° E // SAIGON SECTOR' }
}

/**
 * Hoạt ảnh Đổ Bộ Quang Học Từ Vệ Tinh Quỹ Đạo → Trái Đất 3D → Lưới Đô Thị → Sân Vận Động & Sơ Đồ Ghế:
 * - Chạy ở 60fps trên HTML5 Canvas với `pointer-events: none` (không bao giờ chặn thao tác chọn ghế).
 * - Tự động hủy sạch sẽ khi kết thúc (`onFinish`) hoặc bỏ qua ngay trong JSDOM / `prefers-reduced-motion`.
 */
export function OrbitalSatelliteDive({
  active,
  venueName,
  onFinish,
  className,
}: {
  active: boolean
  venueName?: string
  onFinish: () => void
  className?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const onFinishRef = useRef(onFinish)
  useEffect(() => {
    onFinishRef.current = onFinish
  }, [onFinish])

  useEffect(() => {
    if (!active) return
    const reduced =
      typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)
    if (reduced) {
      onFinishRef.current()
      return
    }
    const canvas = canvasRef.current
    if (!canvas || typeof window === 'undefined') {
      onFinishRef.current()
      return
    }
    let ctx: CanvasRenderingContext2D | null = null
    try {
      ctx = canvas.getContext('2d')
    } catch {
      onFinishRef.current()
      return
    }
    if (!ctx) {
      onFinishRef.current()
      return
    }

    const coords = resolveCoords(venueName)
    const stars = Array.from({ length: 110 }, (_, i) => ({
      angle: ((i * 137.5) % 360) * (Math.PI / 180),
      dist: 0.08 + ((i * 29) % 100) / 105,
      size: i % 5 === 0 ? 1.8 : 1.05,
      cyan: i % 3 === 0,
    }))
    const cityBlocks = Array.from({ length: 54 }, (_, i) => {
      const ring = 1 + Math.floor(i / 10)
      const a = (i % 10) * ((Math.PI * 2) / 10) + ring * 0.27
      const r = ring * 68 + (i % 3) * 18
      return {
        x: Math.cos(a) * r,
        y: Math.sin(a) * r * 0.78,
        w: 22 + (i % 4) * 11,
        h: 14 + (i % 3) * 9,
        lit: i % 4 === 0,
      }
    })

    let width = 1
    let height = 1
    let dpr = 1
    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    ro?.observe(canvas)

    const start = performance.now()
    let raf = 0

    // Phép chiếu cầu 3D Orthographic quay trực diện về tọa độ sân vận động tại Việt Nam
    const projectGlobe = (lonDeg: number, latDeg: number, centerLon: number, centerLat: number, radius: number) => {
      const lam = (lonDeg - centerLon) * (Math.PI / 180)
      const phi = latDeg * (Math.PI / 180)
      const phi0 = centerLat * (Math.PI / 180)
      const cosC = Math.sin(phi0) * Math.sin(phi) + Math.cos(phi0) * Math.cos(phi) * Math.cos(lam)
      if (cosC < -0.05) return null
      const x = radius * Math.cos(phi) * Math.sin(lam)
      const y = -radius * (Math.cos(phi0) * Math.sin(phi) - Math.sin(phi0) * Math.cos(phi) * Math.cos(lam))
      return { x, y, visible: cosC >= 0, depth: cosC }
    }

    const drawFrame = (now: number) => {
      const elapsed = now - start
      const u = clamp01(elapsed / DURATION_MS)
      const cx = width * 0.5
      const cy = height * 0.5
      const minDim = Math.min(width, height)

      // Độ mờ tổng thể: giữ nguyên 1.0 suốt quá trình đổ bộ, sau đó hòa tan mượt sang bản đồ SVG thật từ u = 0.80 -> 1.00
      const masterAlpha = 1 - smoothstep(0.8, 1.0, u)

      ctx!.clearRect(0, 0, width, height)
      ctx!.save()
      ctx!.globalAlpha = masterAlpha

      // Nền không gian sâu (mờ dần ở pha cuối để lộ SVG sân thật bên dưới)
      const bgAlpha = 1 - smoothstep(0.68, 0.92, u)
      if (bgAlpha > 0.01) {
        ctx!.fillStyle = `rgba(2, 5, 16, ${bgAlpha.toFixed(3)})`
        ctx!.fillRect(0, 0, width, height)
      }

      // =======================================================================
      // PHA 1 (u = 0.00 -> 0.48): VỆ TINH QUỸ ĐẠO & QUẢ CẦU TRÁI ĐẤT 3D PHÓNG ĐẠI
      // =======================================================================
      const earthAlpha = 1 - smoothstep(0.38, 0.54, u)
      if (earthAlpha > 0.01) {
        ctx!.save()
        ctx!.globalAlpha = masterAlpha * earthAlpha

        // Trường sao phóng tỏa hướng tâm khi vệ tinh lao vào Trái Đất
        const starZoom = 1 + u * 2.8
        for (const s of stars) {
          const r0 = s.dist * Math.max(width, height) * 0.62 * starZoom
          const r1 = r0 * (1 + u * 0.14)
          const sx0 = cx + Math.cos(s.angle) * r0
          const sy0 = cy + Math.sin(s.angle) * r0
          const sx1 = cx + Math.cos(s.angle) * r1
          const sy1 = cy + Math.sin(s.angle) * r1
          ctx!.strokeStyle = s.cyan ? 'rgba(34, 211, 238, 0.55)' : 'rgba(241, 245, 249, 0.45)'
          ctx!.lineWidth = s.size
          ctx!.beginPath()
          ctx!.moveTo(sx0, sy0)
          ctx!.lineTo(sx1, sy1)
          ctx!.stroke()
        }

        // Bán kính Trái Đất tăng theo hàm mũ khi lao từ quỹ đạo 35,786 km xuống tầng bình lưu
        const earthProgress = smoothstep(0, 0.48, u)
        const earthR = minDim * (0.23 * Math.pow(13.5, earthProgress))
        const centerLon = coords.lon - (1 - smoothstep(0, 0.34, u)) * 26
        const centerLat = coords.lat + (1 - smoothstep(0, 0.34, u)) * 8

        // Quầng khí quyển Rayleigh phát sáng quanh Trái Đất
        const atmo = ctx!.createRadialGradient(cx, cy, earthR * 0.86, cx, cy, earthR * 1.24)
        atmo.addColorStop(0, 'rgba(34, 211, 238, 0)')
        atmo.addColorStop(0.52, 'rgba(34, 211, 238, 0.32)')
        atmo.addColorStop(0.76, 'rgba(99, 102, 241, 0.18)')
        atmo.addColorStop(1, 'rgba(2, 4, 12, 0)')
        ctx!.fillStyle = atmo
        ctx!.beginPath()
        ctx!.arc(cx, cy, earthR * 1.24, 0, Math.PI * 2)
        ctx!.fill()

        // Khối đại dương hành tinh 3D
        const ocean = ctx!.createRadialGradient(cx - earthR * 0.28, cy - earthR * 0.28, earthR * 0.06, cx, cy, earthR)
        ocean.addColorStop(0, '#0c2d59')
        ocean.addColorStop(0.52, '#061733')
        ocean.addColorStop(0.92, '#030a1c')
        ocean.addColorStop(1, '#22d3ee')
        ctx!.fillStyle = ocean
        ctx!.beginPath()
        ctx!.arc(cx, cy, earthR, 0, Math.PI * 2)
        ctx!.fill()

        // Lưới kinh tuyến & vĩ tuyến cầu 3D
        ctx!.save()
        ctx!.beginPath()
        ctx!.arc(cx, cy, earthR, 0, Math.PI * 2)
        ctx!.clip()

        ctx!.strokeStyle = 'rgba(56, 189, 248, 0.16)'
        ctx!.lineWidth = 0.9
        for (let lat = -60; lat <= 60; lat += 15) {
          ctx!.beginPath()
          let started = false
          for (let lon = -180; lon <= 180; lon += 6) {
            const p = projectGlobe(lon, lat, centerLon, centerLat, earthR)
            if (p && p.visible) {
              if (!started) {
                ctx!.moveTo(cx + p.x, cy + p.y)
                started = true
              } else ctx!.lineTo(cx + p.x, cy + p.y)
            } else started = false
          }
          ctx!.stroke()
        }
        for (let lon = -180; lon < 180; lon += 15) {
          ctx!.beginPath()
          let started = false
          for (let lat = -75; lat <= 75; lat += 6) {
            const p = projectGlobe(lon, lat, centerLon, centerLat, earthR)
            if (p && p.visible) {
              if (!started) {
                ctx!.moveTo(cx + p.x, cy + p.y)
                started = true
              } else ctx!.lineTo(cx + p.x, cy + p.y)
            } else started = false
          }
          ctx!.stroke()
        }

        // Lục địa Đông Á / Đông Nam Á phát sáng Hologram
        for (const poly of ASIA_LANDMASSES) {
          ctx!.beginPath()
          let count = 0
          for (const [lon, lat] of poly) {
            const p = projectGlobe(lon, lat, centerLon, centerLat, earthR)
            if (!p) continue
            if (count === 0) ctx!.moveTo(cx + p.x, cy + p.y)
            else ctx!.lineTo(cx + p.x, cy + p.y)
            count++
          }
          if (count > 2) {
            ctx!.closePath()
            ctx!.fillStyle = 'rgba(34, 211, 238, 0.14)'
            ctx!.strokeStyle = 'rgba(103, 232, 249, 0.52)'
            ctx!.lineWidth = 1.3
            ctx!.fill()
            ctx!.stroke()
          }
        }

        // Đường bờ biển chữ S Việt Nam rực sáng Cyber-Lime & Cyan
        ctx!.beginPath()
        VIETNAM_COAST.forEach(([lon, lat], idx) => {
          const p = projectGlobe(lon, lat, centerLon, centerLat, earthR)
          if (!p) return
          if (idx === 0) ctx!.moveTo(cx + p.x, cy + p.y)
          else ctx!.lineTo(cx + p.x, cy + p.y)
        })
        ctx!.strokeStyle = 'rgba(198, 242, 78, 0.92)'
        ctx!.lineWidth = 2.1
        ctx!.shadowColor = 'rgba(198, 242, 78, 0.8)'
        ctx!.shadowBlur = 12
        ctx!.stroke()
        ctx!.shadowBlur = 0

        // Chùm đèn đô thị ban đêm trên bề mặt Trái Đất
        for (const c of CITY_CLUSTERS) {
          const p = projectGlobe(c.lon, c.lat, centerLon, centerLat, earthR)
          if (!p || !p.visible) continue
          const glow = ctx!.createRadialGradient(cx + p.x, cy + p.y, 0, cx + p.x, cy + p.y, c.size * 4.2)
          glow.addColorStop(0, c.bright ? 'rgba(255, 255, 255, 1)' : 'rgba(186, 230, 253, 0.9)')
          glow.addColorStop(0.35, c.bright ? 'rgba(198, 242, 78, 0.85)' : 'rgba(34, 211, 238, 0.65)')
          glow.addColorStop(1, 'rgba(34, 211, 238, 0)')
          ctx!.fillStyle = glow
          ctx!.beginPath()
          ctx!.arc(cx + p.x, cy + p.y, c.size * 4.2, 0, Math.PI * 2)
          ctx!.fill()
        }
        ctx!.restore()

        // Tâm khóa mục tiêu trên bề mặt Việt Nam + Vệ tinh KH-2126 chiếu tia Laser định vị từ quỹ đạo
        const targetP = projectGlobe(coords.lon, coords.lat, centerLon, centerLat, earthR)
        const tx = cx + (targetP?.x ?? 0)
        const ty = cy + (targetP?.y ?? 0)

        for (let ring = 0; ring < 3; ring++) {
          const pulse = ((u * 5 + ring * 0.33) % 1) * 34
          ctx!.strokeStyle = `rgba(198, 242, 78, ${(1 - pulse / 34) * 0.75})`
          ctx!.lineWidth = 1.4
          ctx!.beginPath()
          ctx!.arc(tx, ty, 6 + pulse, 0, Math.PI * 2)
          ctx!.stroke()
        }

        // Hình bóng Vệ tinh Trinh sát Quỹ đạo (bay dạt ra góc trên-trái khi camera lao xuống Trái Đất)
        const satAlpha = 1 - smoothstep(0.18, 0.34, u)
        if (satAlpha > 0.01) {
          const satMove = smoothstep(0, 0.34, u)
          const satX = cx - minDim * (0.24 + satMove * 0.32)
          const satY = cy - minDim * (0.22 + satMove * 0.28)
          const satScale = 1 + satMove * 0.65

          ctx!.save()
          ctx!.globalAlpha *= satAlpha

          // Chùm tia Laser Downlink từ Vệ tinh khóa thẳng xuống Sân vận động trên Trái Đất
          const beam = ctx!.createLinearGradient(satX, satY, tx, ty)
          beam.addColorStop(0, 'rgba(198, 242, 78, 0.95)')
          beam.addColorStop(0.5, 'rgba(34, 211, 238, 0.65)')
          beam.addColorStop(1, 'rgba(198, 242, 78, 0.9)')
          ctx!.strokeStyle = beam
          ctx!.lineWidth = 1.6
          ctx!.setLineDash([7, 5])
          ctx!.beginPath()
          ctx!.moveTo(satX, satY)
          ctx!.lineTo(tx, ty)
          ctx!.stroke()
          ctx!.setLineDash([])

          // Thân vệ tinh & 2 cánh pin mặt trời quang điện
          ctx!.translate(satX, satY)
          ctx!.rotate(0.42)
          ctx!.scale(satScale, satScale)
          ctx!.fillStyle = '#091834'
          ctx!.strokeStyle = '#67e8f9'
          ctx!.lineWidth = 1.3
          // Cánh năng lượng mặt trời trái & phải
          ctx!.fillRect(-48, -7, 32, 14)
          ctx!.strokeRect(-48, -7, 32, 14)
          ctx!.fillRect(16, -7, 32, 14)
          ctx!.strokeRect(16, -7, 32, 14)
          // Chia ô quang điện
          ctx!.beginPath()
          ctx!.moveTo(-37, -7)
          ctx!.lineTo(-37, 7)
          ctx!.moveTo(-26, -7)
          ctx!.lineTo(-26, 7)
          ctx!.moveTo(27, -7)
          ctx!.lineTo(27, 7)
          ctx!.moveTo(38, -7)
          ctx!.lineTo(38, 7)
          ctx!.stroke()
          // Lõi thấu kính quang học trung tâm
          ctx!.fillStyle = '#0f2852'
          ctx!.fillRect(-11, -10, 22, 20)
          ctx!.strokeStyle = '#c6f24e'
          ctx!.strokeRect(-11, -10, 22, 20)
          ctx!.fillStyle = '#c6f24e'
          ctx!.beginPath()
          ctx!.arc(0, 0, 3.5, 0, Math.PI * 2)
          ctx!.fill()
          ctx!.restore()
        }

        ctx!.restore()
      }

      // Lớp mây tầng bình lưu dạt qua ống kính khi xuyên qua khí quyển (u = 0.28 -> 0.58)
      const cloudIn = smoothstep(0.26, 0.4, u)
      const cloudOut = 1 - smoothstep(0.44, 0.6, u)
      const cloudAlpha = cloudIn * cloudOut
      if (cloudAlpha > 0.01) {
        ctx!.save()
        ctx!.globalAlpha = masterAlpha * cloudAlpha * 0.55
        const cloudScale = 0.6 + smoothstep(0.26, 0.6, u) * 2.8
        for (let i = 0; i < 4; i++) {
          const angle = i * 1.57 + u * 0.8
          const ox = cx + Math.cos(angle) * minDim * 0.18 * cloudScale
          const oy = cy + Math.sin(angle) * minDim * 0.14 * cloudScale
          const r = minDim * 0.34 * cloudScale
          const cg = ctx!.createRadialGradient(ox, oy, r * 0.1, ox, oy, r)
          cg.addColorStop(0, 'rgba(186, 230, 253, 0.36)')
          cg.addColorStop(0.5, 'rgba(56, 189, 248, 0.14)')
          cg.addColorStop(1, 'rgba(2, 6, 23, 0)')
          ctx!.fillStyle = cg
          ctx!.beginPath()
          ctx!.arc(ox, oy, r, 0, Math.PI * 2)
          ctx!.fill()
        }
        ctx!.restore()
      }

      // =======================================================================
      // PHA 2 (u = 0.34 -> 0.82): LƯỚI RADAR ĐÔ THỊ, DÒNG SÔNG & ĐẠI LỘ PHÓNG ĐẠI
      // =======================================================================
      const cityIn = smoothstep(0.32, 0.46, u)
      const cityOut = 1 - smoothstep(0.7, 0.86, u)
      const cityAlpha = cityIn * cityOut
      if (cityAlpha > 0.01) {
        const cityT = smoothstep(0.32, 0.84, u)
        const cityScale = 0.38 * Math.pow(13.5, cityT)

        ctx!.save()
        ctx!.globalAlpha = masterAlpha * cityAlpha
        ctx!.translate(cx, cy)
        ctx!.scale(cityScale, cityScale)

        // Dòng sông uốn lượn quanh khu liên hợp thể thao
        ctx!.strokeStyle = 'rgba(14, 116, 144, 0.48)'
        ctx!.lineWidth = 24 / Math.sqrt(cityScale)
        ctx!.lineCap = 'round'
        ctx!.beginPath()
        ctx!.moveTo(-420, -190)
        ctx!.bezierCurveTo(-180, -240, -140, 140, 95, 165)
        ctx!.bezierCurveTo(250, 182, 310, -70, 460, -120)
        ctx!.stroke()

        ctx!.strokeStyle = 'rgba(34, 211, 238, 0.55)'
        ctx!.lineWidth = 2.2 / Math.sqrt(cityScale)
        ctx!.stroke()

        // Lưới đại lộ hướng tâm & đường vành đai đô thị
        ctx!.strokeStyle = 'rgba(56, 189, 248, 0.24)'
        ctx!.lineWidth = 1.2 / Math.sqrt(cityScale)
        for (const r of [56, 118, 196, 290]) {
          ctx!.beginPath()
          ctx!.ellipse(0, 0, r * 1.2, r * 0.9, 0, 0, Math.PI * 2)
          ctx!.stroke()
        }
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
          ctx!.beginPath()
          ctx!.moveTo(Math.cos(a) * 28, Math.sin(a) * 22)
          ctx!.lineTo(Math.cos(a) * 380, Math.sin(a) * 300)
          ctx!.stroke()
        }

        // Các tòa nhà / lô đô thị xung quanh sân vận động
        for (const b of cityBlocks) {
          ctx!.fillStyle = b.lit ? 'rgba(34, 211, 238, 0.16)' : 'rgba(15, 23, 42, 0.65)'
          ctx!.strokeStyle = b.lit ? 'rgba(198, 242, 78, 0.45)' : 'rgba(56, 189, 248, 0.22)'
          ctx!.lineWidth = 0.9 / Math.sqrt(cityScale)
          ctx!.fillRect(b.x - b.w * 0.5, b.y - b.h * 0.5, b.w, b.h)
          ctx!.strokeRect(b.x - b.w * 0.5, b.y - b.h * 0.5, b.w, b.h)
        }

        ctx!.restore()
      }

      // =======================================================================
      // PHA 3 (u = 0.52 -> 0.96): BẢN VẼ HOLOGRAM SÂN VẬN ĐỘNG KHỚP TỶ LỆ 1:1 VỚI SƠ ĐỒ GHẾ
      // =======================================================================
      const stadiumIn = smoothstep(0.48, 0.62, u)
      const stadiumOut = 1 - smoothstep(0.82, 0.98, u)
      const stadiumAlpha = stadiumIn * stadiumOut
      if (stadiumAlpha > 0.01) {
        const stProgress = smoothstep(0.48, 0.86, u)
        // Khớp chính xác từ dấu chấm công trình nhỏ (0.09) lên kích thước toàn cảnh SeatMapView (1.0)
        const stScale = 0.09 + 0.91 * Math.pow(stProgress, 1.55)
        const rx = width * 0.37 * stScale
        const ry = height * 0.41 * stScale

        ctx!.save()
        ctx!.globalAlpha = masterAlpha * stadiumAlpha
        ctx!.translate(cx, cy)

        // Vành mái vòm khán đài ngoài & trong
        ctx!.strokeStyle = 'rgba(34, 211, 238, 0.85)'
        ctx!.lineWidth = 1.8
        ctx!.beginPath()
        ctx!.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
        ctx!.stroke()

        ctx!.strokeStyle = 'rgba(129, 140, 248, 0.7)'
        ctx!.lineWidth = 1.2
        ctx!.beginPath()
        ctx!.ellipse(0, 0, rx * 0.68, ry * 0.66, 0, 0, Math.PI * 2)
        ctx!.stroke()

        // 24 Phân khu khán đài tỏa tia (A1..D5) khớp bố cục sân vận động
        const sectors = 24
        for (let i = 0; i < sectors; i++) {
          const a0 = (i / sectors) * Math.PI * 2
          const a1 = ((i + 0.86) / sectors) * Math.PI * 2
          ctx!.beginPath()
          ctx!.ellipse(0, 0, rx * 0.96, ry * 0.95, 0, a0, a1)
          ctx!.ellipse(0, 0, rx * 0.7, ry * 0.68, 0, a1, a0, true)
          ctx!.closePath()
          ctx!.fillStyle =
            i % 3 === 0
              ? 'rgba(198, 242, 78, 0.16)'
              : i % 2 === 0
                ? 'rgba(34, 211, 238, 0.16)'
                : 'rgba(129, 140, 248, 0.16)'
          ctx!.fill()
          ctx!.strokeStyle = 'rgba(103, 232, 249, 0.42)'
          ctx!.lineWidth = 0.9
          ctx!.stroke()
        }

        // Đường pitch sân cỏ trung tâm, vạch giữa sân & vòng tròn giao bóng
        const pw = rx * 0.78
        const ph = ry * 0.72
        ctx!.strokeStyle = 'rgba(198, 242, 78, 0.88)'
        ctx!.lineWidth = 1.4
        ctx!.strokeRect(-pw * 0.5, -ph * 0.5, pw, ph)
        ctx!.beginPath()
        ctx!.moveTo(0, -ph * 0.5)
        ctx!.lineTo(0, ph * 0.5)
        ctx!.stroke()
        ctx!.beginPath()
        ctx!.arc(0, 0, Math.min(pw, ph) * 0.16, 0, Math.PI * 2)
        ctx!.stroke()

        ctx!.restore()
      }

      // Sóng xung kích hiệu chuẩn cuối cùng tỏa ra từ tâm sân bóng khi khóa vào Sơ đồ ghế (u = 0.76 -> 1.0)
      if (u > 0.76) {
        const shockT = smoothstep(0.76, 1.0, u)
        const shockR = minDim * (0.06 + shockT * 0.68)
        ctx!.strokeStyle = `rgba(198, 242, 78, ${((1 - shockT) * 0.85).toFixed(3)})`
        ctx!.lineWidth = 2.2 * (1 - shockT) + 0.6
        ctx!.beginPath()
        ctx!.arc(cx, cy, shockR, 0, Math.PI * 2)
        ctx!.stroke()
      }

      // =======================================================================
      // LỚP KÍNH NGẮM VỆ TINH QUANG HỌC & THÔNG SỐ ĐỘ CAO THỜI GIAN THỰC (KEYHOLE HUD)
      // =======================================================================
      const altKm = 35786 * Math.pow(0.0000038, smoothstep(0, 0.9, u))
      const zoomX = (35786 / Math.max(0.12, altKm)).toFixed(altKm > 100 ? 1 : 0)
      const altLabel =
        altKm >= 100
          ? `${Math.round(altKm).toLocaleString('en-US')} KM`
          : altKm >= 1
            ? `${altKm.toFixed(2)} KM`
            : `${Math.round(altKm * 1000)} M`
      const stageLabel =
        u < 0.36
          ? 'SAT-LINK // ORBITAL GLOBE LOCK'
          : u < 0.66
            ? 'STRATOSPHERE // VIETNAM URBAN GRID'
            : u < 0.88
              ? 'OPTICAL LOCK // STADIUM ARCHITECTURE'
              : 'HOLO-SEATMAP // CALIBRATED'

      // 4 Ngàm thước ngắm quang học thu hẹp theo từng nấc phóng đại
      const reticleSpan = minDim * (0.34 - smoothstep(0, 0.85, u) * 0.14)
      const bracket = 18
      ctx!.strokeStyle = u > 0.72 ? 'rgba(198, 242, 78, 0.85)' : 'rgba(34, 211, 238, 0.78)'
      ctx!.lineWidth = 1.6
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as const) {
        const bx = cx + sx * reticleSpan
        const by = cy + sy * reticleSpan * 0.76
        ctx!.beginPath()
        ctx!.moveTo(bx - sx * bracket, by)
        ctx!.lineTo(bx, by)
        ctx!.lineTo(bx, by - sy * bracket)
        ctx!.stroke()
      }

      // Dải thông số độ cao & tọa độ GPS ở góc khung ngắm
      ctx!.font = '600 10px "Geist Mono", ui-monospace, monospace'
      ctx!.fillStyle = 'rgba(103, 232, 249, 0.92)'
      ctx!.textAlign = 'left'
      ctx!.fillText(`▸ ${stageLabel}`, 18, 26)
      ctx!.fillStyle = 'rgba(203, 218, 245, 0.78)'
      ctx!.fillText(coords.tag, 18, 42)

      ctx!.textAlign = 'right'
      ctx!.fillStyle = 'rgba(198, 242, 78, 0.95)'
      ctx!.fillText(`ALT: ${altLabel}`, width - 18, 26)
      ctx!.fillStyle = 'rgba(103, 232, 249, 0.82)'
      ctx!.fillText(`OPTICAL: ${zoomX}x`, width - 18, 42)

      ctx!.restore()

      if (u < 1) {
        raf = window.requestAnimationFrame(drawFrame)
      } else {
        onFinishRef.current()
      }
    }

    raf = window.requestAnimationFrame(drawFrame)

    return () => {
      if (raf) window.cancelAnimationFrame(raf)
      ro?.disconnect()
    }
  }, [active, venueName])

  if (!active) return null

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn('pointer-events-none absolute inset-0 z-20 size-full rounded-[18px]', className)}
    />
  )
}
