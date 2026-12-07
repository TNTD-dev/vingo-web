import { ArrowUp, Mic } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'

import { IconSweep } from '@/design/IconSweep'
import { QuantumAtomMark } from '@/design/Logo'
import { cn } from '@/lib/cn'
import { useCoarsePointer, usePrefersReducedMotion } from '@/lib/hooks'
import { TYPE_MS, typewriterStart, typewriterStep, typewriterText } from '@/lib/typewriter'

import './vingo-motion.css'

function useTypewriter(sentences: readonly string[], active: boolean) {
  const [text, setText] = useState('')
  useEffect(() => {
    if (!active) return
    let state = typewriterStart
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      const next = typewriterStep(state, sentences)
      state = next.state
      setText(typewriterText(state, sentences))
      timer = setTimeout(tick, next.delay)
    }
    timer = setTimeout(tick, TYPE_MS)
    return () => clearTimeout(timer)
  }, [active, sentences])
  return active ? text : ''
}

type Props = {
  size?: 'hero' | 'cta'
  sentences: readonly string[]
  idleText: string
  typing?: boolean
  focusOnTyping?: boolean
  onSubmit: (question: string) => void
  onListeningChange?: (listening: boolean) => void
  className?: string
  attachButton?: ReactNode
  attachments?: ReactNode
}

/** Trạm Nhập Lệnh Lượng Tử (Spacecraft Command Console AskBar). */
export function AskBar({
  size = 'hero',
  sentences,
  idleText,
  typing = true,
  focusOnTyping = false,
  onSubmit,
  onListeningChange,
  className,
  attachButton,
  attachments,
}: Props) {
  const reduced = usePrefersReducedMotion()
  const coarse = useCoarsePointer()
  const inputRef = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState('')
  const animate = typing && !reduced
  const typed = useTypewriter(sentences, animate)
  const placeholder = animate && typed ? typed : idleText
  const empty = value.length === 0
  const cta = size === 'cta'

  useEffect(() => {
    if (focusOnTyping && typing && !coarse) inputRef.current?.focus({ preventScroll: true })
  }, [focusOnTyping, typing, coarse])

  const change = (next: string) => {
    setValue(next)
    onListeningChange?.(next.length > 0)
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSubmit(value)
  }

  return (
    <form
      onSubmit={submit}
      className={cn(
        'vg-glow-ring relative isolate flex w-full flex-wrap items-center gap-3 rounded-[22px] border border-cyan-400/28 bg-[#050a18]/90 p-2.5 pl-3.5 shadow-[inset_0_1px_0_rgb(186_230_253/0.22),0_28px_72px_rgb(0_0_0/0.8),0_0_48px_rgb(34_211_238/0.14)] backdrop-blur-2xl sm:gap-3.5',
        cta ? 'max-w-[840px] rounded-[24px] sm:gap-4' : 'max-w-[800px]',
        className,
      )}
    >
      {attachments && <div className="w-full pl-1">{attachments}</div>}

      {/* Lõi Phản Ứng AI Xoay Chậm */}
      <span
        aria-hidden
        className={cn(
          'relative flex shrink-0 items-center justify-center rounded-[15px] border border-cyan-400/30 bg-cyan-400/10 shadow-[0_0_24px_rgb(34_211_238/0.22)]',
          cta ? 'size-12 sm:size-[54px]' : 'size-11 sm:size-12',
        )}
      >
        <QuantumAtomMark className="cosmic-spin-slow size-7" />
      </span>

      <div className="relative min-w-0 flex-1">
        <div className="mb-0.5 hidden items-center gap-2 font-mono text-[9px] tracking-[0.16em] text-cyan-300/75 uppercase sm:flex">
          <span>CMD // NEURAL_INPUT</span>
          <span className="text-indigo-400/60">·</span>
          <span className="text-emerald-300/80">READY</span>
        </div>
        <div className="relative">
          <input
            ref={inputRef}
            value={value}
            onChange={(e) => change(e.target.value)}
            maxLength={500}
            aria-label="Hỏi Vingo"
            autoComplete="off"
            enterKeyHint="send"
            className={cn(
              'w-full bg-transparent font-normal tracking-[0.01em] text-foreground outline-none',
              cta ? 'text-base sm:text-[17.5px]' : 'text-base',
            )}
          />
          {empty && (
            <span
              aria-hidden
              className={cn(
                'pointer-events-none absolute inset-0 flex items-center overflow-hidden font-light tracking-[0.01em] whitespace-nowrap text-ink-secondary/75',
                cta ? 'text-base sm:text-[17.5px]' : 'text-base',
              )}
            >
              <span className="truncate">{placeholder}</span>
              {animate && typed && (
                <span className="vg-caret ml-0.5 inline-block h-[1.15em] w-[2px] bg-cyan-300 shadow-[0_0_10px_#22d3ee]" />
              )}
            </span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {attachButton}
        <button
          type="button"
          disabled
          title="Nhập bằng giọng nói: sắp có"
          aria-label="Nhập bằng giọng nói (sắp có)"
          className={cn(
            'hidden items-center justify-center rounded-[14px] border border-cyan-400/18 bg-cyan-400/[0.05] text-ink-secondary disabled:opacity-70 sm:flex',
            cta ? 'size-[54px]' : 'size-12',
          )}
        >
          <Mic className="size-[18px]" />
        </button>
        <button
          type="submit"
          aria-label="Gửi cho Vingo"
          className={cn(
            'group flex items-center justify-center rounded-[14px] bg-linear-to-br from-cyan-300 via-cyan-400 to-indigo-400 text-[#020617] shadow-[0_0_28px_rgb(34_211_238/0.55)] transition-all duration-200 hover:scale-105 hover:shadow-[0_0_42px_rgb(34_211_238/0.85)]',
            cta ? 'size-11 sm:size-[54px]' : 'size-11 sm:size-12',
          )}
        >
          <IconSweep direction="up" className="size-full rounded-[14px]">
            <ArrowUp className="size-5 stroke-[2.5]" />
          </IconSweep>
        </button>
      </div>
    </form>
  )
}
