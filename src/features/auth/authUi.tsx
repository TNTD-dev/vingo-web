import { useId, type ComponentProps, type ReactNode } from 'react'

import { API_BASE } from '@/api/config'
import { cn } from '@/lib/cn'

import { rememberNext } from './googleCallback'

export function AuthHeading({ eyebrow, title, hint }: { eyebrow: string; title: string; hint?: string }) {
  return (
    <header className="flex flex-col gap-2">
      <p className="type-mono-label tracking-[0.12em] text-agent uppercase">{`// ${eyebrow}`}</p>
      <h1 className="cosmic-display cosmic-text-platinum type-h1 font-bold">{title}</h1>
      {hint && <p className="type-caption text-ink-secondary">{hint}</p>}
    </header>
  )
}

export function AuthField({
  label,
  error,
  className,
  tone = 'surface',
  ...input
}: { label: string; error?: string; tone?: 'surface' | 'canvas' } & Omit<ComponentProps<'input'>, 'className'> & {
    className?: string
  }) {
  const id = useId()
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <label htmlFor={id} className="type-mono-small text-ink-secondary uppercase">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        {...input}
        className={cn(
          'h-[48px] w-full rounded-[14px] border px-4 type-body-m text-foreground transition-colors outline-none placeholder:text-ink-tertiary focus:border-agent/75 focus:shadow-[0_0_20px_rgb(198_242_78/0.12)]',
          tone === 'surface' ? 'border-white/14 bg-white/[0.04]' : 'border-white/10 bg-white/[0.04]',
          error && 'border-danger',
        )}
      />
      {error && (
        <p id={`${id}-err`} className="type-caption text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

export function GoogleButton({ children, next }: { children: ReactNode; next?: string | null }) {
  return (
    <a
      href={`${API_BASE}/auth/google`}
      onClick={() => rememberNext(next)}
      className="cosmic-pill-dark flex h-[54px] items-center justify-center gap-2.5 rounded-[16px] type-body-m-strong text-foreground"
    >
      <span
        aria-hidden
        className="flex size-[22px] items-center justify-center rounded-full bg-white text-[13px] font-bold text-[#05070d]"
      >
        G
      </span>
      {children}
    </a>
  )
}

export function FormError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-[12px] border border-danger/30 bg-danger/10 px-4 py-3 type-body-m text-danger">
      {children}
    </p>
  )
}
