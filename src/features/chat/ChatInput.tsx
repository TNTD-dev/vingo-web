import { ArrowUp } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'

import { IconSweep } from '@/design/IconSweep'
import { cn } from '@/lib/cn'

type Props = {
  onSend: (text: string) => void
  onTypingChange?: (typing: boolean) => void
  placeholder: string
  label?: string
  /** Đang chờ agent trả lời: vẫn gõ được nhưng chưa gửi tiếp. */
  busy?: boolean
  /** Chưa đăng nhập: xem được, không gửi được. */
  canSend: boolean
  /** Dòng cam kết dưới ô nhập (mặc định theo buyer). */
  note?: string
  className?: string
  /** Nút đính kèm nằm trong ô nhập, cạnh nút micro. */
  attachButton?: ReactNode
  /** Tệp đã đính kèm, hiện thành hàng chip phía trên dòng nhập. */
  attachments?: ReactNode
}

/** Ô nhập chat (Figma ChatInput 10:376) + dòng cam kết "chỉ giữ ghế khi bạn bấm đồng ý". */
export function ChatInput({
  onSend,
  onTypingChange,
  placeholder,
  label = 'Nhắn Vingo',
  busy,
  canSend,
  note,
  className,
  attachButton,
  attachments,
}: Props) {
  const [value, setValue] = useState('')
  const loc = useLocation()

  const change = (v: string) => {
    setValue(v)
    onTypingChange?.(v.length > 0)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!canSend || busy || !value.trim()) return
    onSend(value)
    change('')
  }

  return (
    <div className={cn('w-full max-w-[760px]', className)}>
      <form
        onSubmit={submit}
        className="vg-glow-ring relative isolate flex flex-wrap items-center gap-2 rounded-[22px] border border-line bg-surface/90 p-2 shadow-sm backdrop-blur-xl transition-shadow focus-within:shadow-float sm:p-2.5"
      >
        {attachments && <div className="order-first w-full pl-1">{attachments}</div>}
        <textarea
          rows={1}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              submit(event)
            }
          }}
          value={value}
          onChange={(e) => {
            change(e.target.value)
            e.target.style.height = 'auto'
            e.target.style.height = `${Math.min(e.target.scrollHeight, 144)}px`
          }}
          maxLength={4000}
          disabled={!canSend}
          aria-label={label}
          autoComplete="off"
          enterKeyHint="send"
          placeholder={canSend ? placeholder : 'Đăng nhập để chat với Vingo'}
          className="order-1 max-h-36 min-h-10 min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-base leading-relaxed text-foreground outline-none placeholder:text-ink-tertiary disabled:cursor-not-allowed"
        />
        {attachButton}
        <button
          type="submit"
          disabled={!canSend || busy || !value.trim()}
          aria-label="Gửi cho Vingo"
          className="order-2 flex size-10 shrink-0 items-center justify-center rounded-full bg-agent text-on-ink shadow-[0_0_20px_rgb(198_242_78/0.35)] transition-all duration-150 enabled:hover:scale-105 enabled:hover:shadow-[0_0_28px_rgb(198_242_78/0.6)] disabled:opacity-40 disabled:shadow-none"
        >
          <IconSweep direction="up" className="size-full rounded-full">
            <ArrowUp className="size-5 stroke-[2.3]" />
          </IconSweep>
        </button>
      </form>
      <p className="mt-2 text-center type-caption text-ink-tertiary">
        {canSend ? (
          (note ?? 'Vingo chỉ giữ ghế hay tạo thanh toán khi bạn bấm đồng ý.')
        ) : (
          <>
            <Link
              to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`}
              className="text-ink underline underline-offset-2"
            >
              Đăng nhập
            </Link>{' '}
            để nhắn Vingo, giữ ghế và thanh toán.
          </>
        )}
      </p>
    </div>
  )
}
