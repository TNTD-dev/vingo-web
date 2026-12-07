import { useEffect, useRef } from 'react'

import { cn } from '@/lib/cn'
import { usePrefersReducedMotion } from '@/lib/hooks'

type Variant = 'hero' | 'ambient' | 'horizon' | 'singularity' | 'command'

type Star = {
  x: number
  y: number
  z: number
  size: number
  hue: 'cyan' | 'indigo' | 'lime' | 'white'
  phase: number
}

type OrbitalNode = {
  theta: number
  phi: number
  speed: number
  ring: number
  hue: 'cyan' | 'indigo' | 'lime' | 'white'
}

const COLORS = {
  cyan: '34, 211, 238',
  indigo: '129, 140, 248',
  lime: '198, 242, 78',
  white: '241, 245, 249',
}

/**
 * Động cơ Đồ họa 3D Lượng Tử & Lỗ Đen Vũ Trụ (Interstellar Singularity × AtomAI Orbital Gyroscope):
 * - Chiếu phối cảnh 3D thực (3D perspective projection) cho Quả cầu Hạt Lượng Tử Fibonacci & Đĩa Bồi Tụ Lỗ Đen
 * - 3 vòng quỹ đạo nguyên tử nghiêng đa trục xoay quanh tâm năng lượng (giống AtomAI + trạm vật lý hạt CERN/NASA)
 * - Trường sao sâu 3D chuyển động warp nhẹ + tương tác nghiêng trọng trường theo tọa độ chuột
 * - An toàn tuyệt đối trong môi trường test JSDOM và tôn trọng `prefers-reduced-motion`.
 */
export function CosmicCanvas({
  variant = 'hero',
  className,
  density = 1,
}: {
  variant?: Variant
  className?: string
  density?: number
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reduced = usePrefersReducedMotion()

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || typeof window === 'undefined') return
    let ctx: CanvasRenderingContext2D | null = null
    try {
      ctx = canvas.getContext('2d')
    } catch {
      return
    }
    if (!ctx) return

    let width = 0
    let height = 0
    let dpr = 1
    let raf = 0
    let stars: Star[] = []
    let orbitals: OrbitalNode[] = []
    let warpBoost = 0
    let warpSpinOffset = 0
    const pointer = { nx: 0, ny: 0, tx: 0, ty: 0 }

    const onQuantumWarp = () => {
      if (!reduced) warpBoost = 1
    }

    const initScene = () => {
      const starCount = Math.min(260, Math.max(60, Math.round((variant === 'ambient' ? 85 : 185) * density)))
      const hues: Star['hue'][] = ['white', 'cyan', 'indigo', 'white', 'cyan', 'lime']
      stars = Array.from({ length: starCount }, (_, i) => ({
        x: (Math.random() - 0.5) * width * 1.6,
        y: (Math.random() - 0.5) * height * 1.6,
        z: Math.random() * 1000 + 80,
        size: i % 9 === 0 ? 1.9 : i % 3 === 0 ? 1.3 : 0.85,
        hue: hues[i % hues.length]!,
        phase: (i * 1.19) % (Math.PI * 2),
      }))

      if (variant === 'hero' || variant === 'singularity' || variant === 'command') {
        const nodeCount = variant === 'command' ? 120 : 150
        const golden = Math.PI * (3 - Math.sqrt(5))
        orbitals = Array.from({ length: nodeCount }, (_, i) => {
          const y = 1 - (i / (nodeCount - 1)) * 2
          const phi = Math.acos(Math.max(-1, Math.min(1, y)))
          const theta = golden * i
          return {
            theta,
            phi,
            speed: 0.00035 + (i % 5) * 0.00008,
            ring: i % 3,
            hue: i % 11 === 0 ? 'lime' : i % 2 === 0 ? 'cyan' : i % 3 === 0 ? 'indigo' : 'white',
          }
        })
      } else {
        orbitals = []
      }
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      width = Math.max(1, rect.width)
      height = Math.max(1, rect.height)
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
      initScene()
    }

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      pointer.tx = ((e.clientX - rect.left) / Math.max(1, width) - 0.5) * 2
      pointer.ty = ((e.clientY - rect.top) / Math.max(1, height) - 0.5) * 2
    }

    const onPointerLeave = () => {
      pointer.tx = 0
      pointer.ty = 0
    }

    // Vẽ vòng quỹ đạo elip 3D nghiêng (Quantum Atom / Gyroscope Rings)
    const drawGyroRing = (
      cx: number,
      cy: number,
      radius: number,
      tiltX: number,
      tiltZ: number,
      spin: number,
      rgb: string,
      alpha: number,
    ) => {
      ctx!.save()
      ctx!.translate(cx, cy)
      ctx!.rotate(tiltZ)
      ctx!.beginPath()
      const steps = 96
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2 + spin
        const x = Math.cos(a) * radius
        const y = Math.sin(a) * radius * Math.cos(tiltX)
        if (i === 0) ctx!.moveTo(x, y)
        else ctx!.lineTo(x, y)
      }
      ctx!.strokeStyle = `rgba(${rgb}, ${alpha})`
      ctx!.lineWidth = 1.15
      ctx!.stroke()

      // Hạt photon chạy dọc quỹ đạo
      const px = Math.cos(spin * 2.2) * radius
      const py = Math.sin(spin * 2.2) * radius * Math.cos(tiltX)
      const glow = ctx!.createRadialGradient(px, py, 0, px, py, 14)
      glow.addColorStop(0, `rgba(255, 255, 255, 0.95)`)
      glow.addColorStop(0.35, `rgba(${rgb}, 0.75)`)
      glow.addColorStop(1, `rgba(${rgb}, 0)`)
      ctx!.fillStyle = glow
      ctx!.beginPath()
      ctx!.arc(px, py, 14, 0, Math.PI * 2)
      ctx!.fill()
      ctx!.restore()
    }

    const drawSingularityAndHorizon = (t: number) => {
      if (variant === 'ambient') return

      const isCommand = variant === 'command'
      if (!reduced && warpBoost > 0.005) {
        warpSpinOffset += warpBoost * 0.045
      }
      const spin = (reduced ? 0.5 : t * (isCommand ? 0.00048 : 0.00055)) + warpSpinOffset
      const cx =
        variant === 'singularity'
          ? width * 0.5 + pointer.nx * 22
          : isCommand
            ? (width >= 1024 ? width * 0.78 : width * 0.52) + pointer.nx * 24
            : width >= 1024
              ? width * 0.72 + pointer.nx * 28
              : width * 0.5 + pointer.nx * 18
      const cy =
        variant === 'singularity'
          ? height * 0.48 + pointer.ny * 18
          : isCommand
            ? height * 0.36 + pointer.ny * 18
            : variant === 'hero'
              ? height * 0.44 + pointer.ny * 22
              : height * 0.58 + pointer.ny * 14

      // 1. Vòm chân trời hành tinh lớn dưới đáy (Planetary Limb Glow)
      const limbCx = width * 0.5 + pointer.nx * 20
      const limbR = Math.max(width * 0.95, 820)
      const limbCy = height + limbR * 0.84
      const limbGlow = ctx!.createRadialGradient(limbCx, limbCy - limbR, 4, limbCx, limbCy - limbR * 0.88, limbR * 0.5)
      limbGlow.addColorStop(0, 'rgba(34, 211, 238, 0.28)')
      limbGlow.addColorStop(0.35, 'rgba(99, 102, 241, 0.16)')
      limbGlow.addColorStop(0.7, 'rgba(168, 85, 247, 0.06)')
      limbGlow.addColorStop(1, 'rgba(2, 3, 9, 0)')
      ctx!.fillStyle = limbGlow
      ctx!.fillRect(0, 0, width, height)

      ctx!.save()
      ctx!.beginPath()
      ctx!.arc(limbCx, limbCy, limbR, Math.PI * 1.18, Math.PI * 1.82)
      const arcGrad = ctx!.createLinearGradient(limbCx - limbR * 0.65, 0, limbCx + limbR * 0.65, 0)
      arcGrad.addColorStop(0, 'rgba(34, 211, 238, 0)')
      arcGrad.addColorStop(0.3, 'rgba(56, 189, 248, 0.45)')
      arcGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.95)')
      arcGrad.addColorStop(0.7, 'rgba(129, 140, 248, 0.48)')
      arcGrad.addColorStop(1, 'rgba(129, 140, 248, 0)')
      ctx!.strokeStyle = arcGrad
      ctx!.lineWidth = 1.8
      ctx!.shadowColor = 'rgba(34, 211, 238, 0.75)'
      ctx!.shadowBlur = 28
      ctx!.stroke()
      ctx!.restore()

      if (variant === 'horizon') return

      // 2. Lõi Lượng Tử 3D & Đĩa Bồi Tụ Lỗ Đen (Quantum Singularity Core)
      const baseR = Math.min(width, height) * (variant === 'singularity' ? 0.3 : isCommand ? 0.24 : 0.27)
      const coreR = Math.max(120, Math.min(baseR, isCommand ? 225 : 250))

      // Riêng chế độ Trạm Chỉ Huy 2126 (command): Vòng Radar Thiên Văn & Tia Quét Quỹ Đạo 360°
      if (isCommand) {
        const radarR = coreR * 1.62
        ctx!.save()
        ctx!.translate(cx, cy)

        // Vòng la bàn thiên văn nét đứt xoay ngược chiều
        ctx!.save()
        ctx!.rotate(-spin * 0.55)
        ctx!.setLineDash([4, 10])
        ctx!.strokeStyle = 'rgba(34, 211, 238, 0.2)'
        ctx!.lineWidth = 1
        ctx!.beginPath()
        ctx!.arc(0, 0, radarR, 0, Math.PI * 2)
        ctx!.stroke()
        ctx!.setLineDash([18, 26])
        ctx!.strokeStyle = 'rgba(129, 140, 248, 0.16)'
        ctx!.beginPath()
        ctx!.arc(0, 0, radarR * 1.22, 0, Math.PI * 2)
        ctx!.stroke()
        ctx!.restore()

        // Quạt quét Radar Lượng Tử (360° Orbital Telemetry Sweep)
        const sweepAngle = spin * 2.15
        const sweepSpan = 0.58
        const coneGrad = ctx!.createRadialGradient(0, 0, coreR * 0.2, 0, 0, radarR)
        coneGrad.addColorStop(0, 'rgba(34, 211, 238, 0)')
        coneGrad.addColorStop(0.65, 'rgba(34, 211, 238, 0.07)')
        coneGrad.addColorStop(1, 'rgba(34, 211, 238, 0.14)')
        ctx!.fillStyle = coneGrad
        ctx!.beginPath()
        ctx!.moveTo(0, 0)
        ctx!.arc(0, 0, radarR, sweepAngle - sweepSpan, sweepAngle)
        ctx!.closePath()
        ctx!.fill()

        // Tia dẫn đầu laser của Radar
        ctx!.strokeStyle = 'rgba(103, 232, 249, 0.35)'
        ctx!.lineWidth = 1.1
        ctx!.beginPath()
        ctx!.moveTo(0, 0)
        ctx!.lineTo(Math.cos(sweepAngle) * radarR, Math.sin(sweepAngle) * radarR)
        ctx!.stroke()

        // Trục ngắm chữ thập viễn vọng
        ctx!.strokeStyle = 'rgba(56, 189, 248, 0.1)'
        ctx!.lineWidth = 0.8
        ctx!.beginPath()
        ctx!.moveTo(-radarR * 1.3, 0)
        ctx!.lineTo(radarR * 1.3, 0)
        ctx!.moveTo(0, -radarR * 1.3)
        ctx!.lineTo(0, radarR * 1.3)
        ctx!.stroke()
        ctx!.restore()
      }

      // Quầng hào quang Plasma đa phổ
      const nebula = ctx!.createRadialGradient(cx, cy, coreR * 0.08, cx, cy, coreR * 1.85)
      nebula.addColorStop(0, 'rgba(255, 255, 255, 0.24)')
      nebula.addColorStop(0.16, 'rgba(34, 211, 238, 0.26)')
      nebula.addColorStop(0.42, 'rgba(99, 102, 241, 0.14)')
      nebula.addColorStop(0.72, 'rgba(198, 242, 78, 0.05)')
      nebula.addColorStop(1, 'rgba(2, 3, 9, 0)')
      ctx!.fillStyle = nebula
      ctx!.beginPath()
      ctx!.arc(cx, cy, coreR * 1.85, 0, Math.PI * 2)
      ctx!.fill()

      // Vòng xung kích lượng tử (Quantum Warp Shockwave) khi chuyển trang
      if (warpBoost > 0.03) {
        const shockR = coreR * (0.45 + (1 - warpBoost) * 1.95)
        ctx!.save()
        ctx!.beginPath()
        ctx!.arc(cx, cy, shockR, 0, Math.PI * 2)
        ctx!.strokeStyle = `rgba(34, 211, 238, ${(warpBoost * 0.55).toFixed(3)})`
        ctx!.lineWidth = 1.8 * warpBoost + 0.6
        ctx!.stroke()
        ctx!.restore()
      }

      // 3 Vòng Gyroscope Lượng Tử nghiêng 3D
      drawGyroRing(
        cx,
        cy,
        coreR * 1.32,
        1.18 + pointer.ny * 0.22,
        -0.32 + pointer.nx * 0.15,
        spin * 1.2,
        COLORS.cyan,
        0.34,
      )
      drawGyroRing(
        cx,
        cy,
        coreR * 1.12,
        1.05 - pointer.ny * 0.18,
        0.68 - pointer.nx * 0.12,
        -spin * 1.5,
        COLORS.indigo,
        0.3,
      )
      drawGyroRing(
        cx,
        cy,
        coreR * 0.92,
        1.32 + pointer.nx * 0.15,
        1.45 + pointer.ny * 0.1,
        spin * 1.9,
        COLORS.lime,
        0.24,
      )

      // Lõi đen chân trời sự kiện (Singularity Event Horizon Sphere)
      const innerVoid = ctx!.createRadialGradient(cx, cy, coreR * 0.05, cx, cy, coreR * 0.42)
      innerVoid.addColorStop(0, 'rgba(2, 4, 12, 0.96)')
      innerVoid.addColorStop(0.78, 'rgba(4, 10, 26, 0.9)')
      innerVoid.addColorStop(0.94, 'rgba(34, 211, 238, 0.65)')
      innerVoid.addColorStop(1, 'rgba(34, 211, 238, 0)')
      ctx!.fillStyle = innerVoid
      ctx!.beginPath()
      ctx!.arc(cx, cy, coreR * 0.42, 0, Math.PI * 2)
      ctx!.fill()

      // Quả cầu Hạt 3D Fibonacci xoay quanh Lõi
      const rotY = spin * 0.9 + pointer.nx * 0.55
      const rotX = 0.35 + pointer.ny * 0.45
      const cosY = Math.cos(rotY)
      const sinY = Math.sin(rotY)
      const cosX = Math.cos(rotX)
      const sinX = Math.sin(rotX)
      const projected: { x: number; y: number; z: number; hue: OrbitalNode['hue'] }[] = []

      for (const n of orbitals) {
        const theta = n.theta + (reduced ? 0 : t * n.speed)
        const r = coreR * (0.76 + n.ring * 0.14)
        const x0 = r * Math.sin(n.phi) * Math.cos(theta)
        const y0 = r * Math.cos(n.phi)
        const z0 = r * Math.sin(n.phi) * Math.sin(theta)

        // Xoay quanh trục Y rồi trục X
        const x1 = x0 * cosY - z0 * sinY
        const z1 = x0 * sinY + z0 * cosY
        const y2 = y0 * cosX - z1 * sinX
        const z2 = y0 * sinX + z1 * cosX

        const fov = 520
        const scale = fov / (fov + z2 + coreR)
        const sx = cx + x1 * scale
        const sy = cy + y2 * scale
        projected.push({ x: sx, y: sy, z: z2, hue: n.hue })
      }

      // Vẽ dây thần kinh lượng tử giữa các hạt gần nhau phía mặt trước
      ctx!.lineWidth = 0.65
      for (let i = 0; i < projected.length; i++) {
        const a = projected[i]!
        if (a.z > coreR * 0.25) continue
        for (let j = i + 1; j < projected.length; j += 3) {
          const b = projected[j]!
          const dist = Math.hypot(a.x - b.x, a.y - b.y)
          if (dist < 42) {
            const lineA = (1 - dist / 42) * 0.22
            ctx!.strokeStyle = `rgba(56, 189, 248, ${lineA.toFixed(3)})`
            ctx!.beginPath()
            ctx!.moveTo(a.x, a.y)
            ctx!.lineTo(b.x, b.y)
            ctx!.stroke()
          }
        }
      }

      for (const p of projected) {
        const depthAlpha = Math.max(0.14, Math.min(0.95, 0.62 - p.z / (coreR * 2.2)))
        const radius = p.z < 0 ? 1.85 : 1.05
        ctx!.fillStyle = `rgba(${COLORS[p.hue]}, ${depthAlpha.toFixed(3)})`
        ctx!.beginPath()
        ctx!.arc(p.x, p.y, radius, 0, Math.PI * 2)
        ctx!.fill()
      }
    }

    const render = (t: number) => {
      ctx!.clearRect(0, 0, width, height)
      pointer.nx += (pointer.tx - pointer.nx) * 0.05
      pointer.ny += (pointer.ty - pointer.ny) * 0.05
      if (!reduced && warpBoost > 0.002) {
        warpBoost *= 0.935
      } else {
        warpBoost = 0
      }

      // Trường sao sâu 3D (Warp Starfield + Vệt sáng nhảy bước không gian Hyperspace khi chuyển trang)
      const halfW = width * 0.5
      const halfH = height * 0.5
      const baseSpeed = variant === 'ambient' ? 0.35 : 0.85
      const zStep = baseSpeed + warpBoost * 24

      for (const s of stars) {
        const prevZ = s.z
        if (!reduced) {
          s.z -= zStep
          if (s.z <= 20) {
            s.z = 1000
            s.x = (Math.random() - 0.5) * width * 1.6
            s.y = (Math.random() - 0.5) * height * 1.6
          }
        }
        const k = 420 / s.z
        const sx = halfW + (s.x - pointer.nx * 36) * k
        const sy = halfH + (s.y - pointer.ny * 28) * k
        if (sx < -20 || sx > width + 20 || sy < -20 || sy > height + 20) continue

        const twinkle = reduced ? 1 : 0.65 + 0.35 * Math.sin(t * 0.0025 + s.phase)
        const alpha = Math.min(0.98, (1 - s.z / 1100) * twinkle + warpBoost * 0.25)
        const r = Math.max(0.5, s.size * (1 - s.z / 1350) * 1.35)

        if (warpBoost > 0.06 && prevZ > s.z) {
          const tailZ = Math.min(1050, s.z + warpBoost * 140)
          const tailK = 420 / tailZ
          const tx = halfW + (s.x - pointer.nx * 36) * tailK
          const ty = halfH + (s.y - pointer.ny * 28) * tailK
          ctx!.strokeStyle = `rgba(${COLORS[s.hue]}, ${(alpha * warpBoost * 0.88).toFixed(3)})`
          ctx!.lineWidth = Math.max(0.85, r * 1.2)
          ctx!.beginPath()
          ctx!.moveTo(tx, ty)
          ctx!.lineTo(sx, sy)
          ctx!.stroke()
        }

        ctx!.fillStyle = `rgba(${COLORS[s.hue]}, ${alpha.toFixed(3)})`
        ctx!.beginPath()
        ctx!.arc(sx, sy, r, 0, Math.PI * 2)
        ctx!.fill()
      }

      drawSingularityAndHorizon(t)

      if (!reduced) {
        raf = window.requestAnimationFrame(render)
      }
    }

    resize()
    render(0)

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    ro?.observe(canvas)
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerleave', onPointerLeave, { passive: true })
    window.addEventListener('vingo:quantum-warp', onQuantumWarp)

    return () => {
      if (raf) window.cancelAnimationFrame(raf)
      ro?.disconnect()
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerleave', onPointerLeave)
      window.removeEventListener('vingo:quantum-warp', onQuantumWarp)
    }
  }, [variant, density, reduced])

  return (
    <canvas ref={canvasRef} aria-hidden className={cn('pointer-events-none absolute inset-0 size-full', className)} />
  )
}
