import { useEffect, useRef, useState } from 'react'

import { usePrefersReducedMotion } from '@/lib/hooks'

/** Tốc độ tối thiểu (ký tự/giây) và thời gian tối đa để đuổi kịp phần chữ đang dồn lại. */
const MIN_CPS = 70
const CATCH_UP_SECONDS = 0.9

/**
 * Số ký tự hiển thị tiếp theo sau `dt` giây. Model có thể nhả chữ rất nhanh (cả đoạn trong vài trăm ms),
 * nên hiển thị chạy với tốc độ ổn định và tăng dần khi phần dồn lại lớn, không bao giờ chờ quá ~1 giây để đuổi kịp.
 */
export function nextReveal(shown: number, total: number, dt: number): number {
  if (shown >= total) return total
  const backlog = total - shown
  const cps = Math.max(MIN_CPS, backlog / CATCH_UP_SECONDS)
  return Math.min(total, shown + cps * dt)
}

/**
 * Hiện chữ dần như đang gõ. Tin đã có sẵn lúc mở (lịch sử, tải lại trang) hiện ngay, không chạy hiệu ứng;
 * máy bật "giảm chuyển động" cũng hiện ngay.
 */
export function useTypewriter(text: string, { live, streaming }: { live: boolean; streaming: boolean }) {
  const reduced = usePrefersReducedMotion()
  // Chốt lúc đầu: chỉ tin nhận trực tiếp từ stream mới chạy hiệu ứng. Không dựa vào `done`, vì model nhả
  // cả đoạn cùng lúc với turn.completed nên tin có thể đã "xong" ngay ở lần vẽ đầu tiên.
  const [animate] = useState(live)
  const [shown, setShown] = useState(animate ? 0 : text.length)
  const pos = useRef(shown)
  const target = useRef(text.length)
  target.current = text.length

  useEffect(() => {
    if (!animate || reduced) {
      pos.current = text.length
      setShown(text.length)
      return
    }
    let frame = 0
    let last: number | undefined
    const tick = (now: number) => {
      // Mốc thời gian lấy từ chính rAF (không trộn với performance.now) để đồng hồ luôn cùng một hệ quy chiếu.
      const dt = last === undefined ? 0 : Math.min(Math.max((now - last) / 1000, 0), 0.1)
      last = now
      // Chữ bị rút ngắn (agent reset giữa chừng) thì kéo con trỏ về theo.
      pos.current = nextReveal(Math.min(pos.current, target.current), target.current, dt)
      const whole = Math.floor(pos.current)
      setShown((cur) => (cur === whole ? cur : whole))
      if (pos.current < target.current || streaming) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animate, reduced, streaming, text.length > 0])

  const visible = Math.min(shown, text.length)
  return { text: text.slice(0, visible), typing: visible < text.length }
}
