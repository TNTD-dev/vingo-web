import { ChevronsRight } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { Link } from 'react-router'

import { IconSweep } from '@/design/IconSweep'
import { cn } from '@/lib/cn'

type Common = { variant?: 'primary' | 'secondary'; icon?: string; className?: string; children: ReactNode }
type LinkProps = Common & { to: string } & Omit<ComponentProps<typeof Link>, 'to' | 'className' | 'children'>
type ButtonProps = Common & { to?: undefined } & Omit<ComponentProps<'button'>, 'className' | 'children'>

/**
 * Nút hành động chuẩn GRAINZ × AtomAI: ô icon phần cứng ở trái + hiệu ứng quét tia sáng khi hover.
 * Truyền `to` để render link, không thì là button.
 */
export function ArrowButton(props: LinkProps | ButtonProps) {
  const { variant = 'secondary', icon, className, children } = props
  const primary = variant === 'primary'
  const cls = cn(
    'group relative flex items-center gap-4 rounded-[16px] py-[5px] pr-6 pl-[5px] transition-all duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50',
    primary
      ? 'bg-ink text-on-ink shadow-[inset_0_1.5px_0_rgb(255_255_255/0.8),0_0_28px_rgb(198_242_78/0.18)] hover:shadow-[inset_0_1.5px_0_#fff,0_0_38px_rgb(198_242_78/0.38)]'
      : 'border border-line bg-surface/90 text-foreground shadow-[inset_0_1px_0_rgb(255_255_255/0.12)] backdrop-blur-xl hover:border-agent/45 hover:shadow-[0_0_26px_rgb(198_242_78/0.14)]',
    className,
  )
  const inner = (
    <>
      <span
        className={cn(
          'flex h-11 w-12 shrink-0 items-center justify-center rounded-[11px] transition-colors duration-200',
          primary
            ? 'bg-surface text-agent group-hover:bg-agent group-hover:text-on-ink'
            : 'bg-ink text-on-ink group-hover:bg-agent',
        )}
      >
        {icon ? (
          <img src={icon} alt="" className="size-5" />
        ) : (
          <IconSweep className="size-5">
            <ChevronsRight className="size-5" aria-hidden />
          </IconSweep>
        )}
      </span>
      <span className="type-body-m-strong whitespace-nowrap">{children}</span>
    </>
  )
  if (props.to !== undefined) {
    const { variant: _v, icon: _i, className: _c, children: _ch, ...rest } = props
    return (
      <Link className={cls} {...rest}>
        {inner}
      </Link>
    )
  }
  const { variant: _v, icon: _i, className: _c, children: _ch, to: _t, ...rest } = props
  return (
    <button type="button" className={cls} {...rest}>
      {inner}
    </button>
  )
}
