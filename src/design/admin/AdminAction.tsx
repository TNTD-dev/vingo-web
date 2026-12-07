import { ChevronsRight } from 'lucide-react'
import type { ComponentProps } from 'react'
import { Link } from 'react-router'

import { Button } from '@/design/ui/button'
import { cn } from '@/lib/cn'

/** Nút điều hành chính/phụ chuẩn Orbital Mission Control. */
export function AdminAction({
  secondary = false,
  children,
  className,
  ...props
}: ComponentProps<typeof Button> & { secondary?: boolean }) {
  return (
    <Button {...props} className={cn('admin-action', secondary && 'admin-action-secondary', className)}>
      <span className="admin-action-icon">
        <ChevronsRight className="size-5" aria-hidden />
      </span>
      <span>{children}</span>
    </Button>
  )
}

export function AdminLinkAction({
  to,
  secondary = false,
  children,
  className,
}: {
  to: string
  secondary?: boolean
  children: React.ReactNode
  className?: string
}) {
  return (
    <Link to={to} className={cn('admin-action', secondary && 'admin-action-secondary', className)}>
      <span className="admin-action-icon">
        <ChevronsRight className="size-5" aria-hidden />
      </span>
      <span>{children}</span>
    </Link>
  )
}
