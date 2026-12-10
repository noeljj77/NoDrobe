import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/utils/cn'

interface ListRowBaseProps {
  icon?: ReactNode
  label: string
  description?: string
  /** Value or control shown on the right. */
  trailing?: ReactNode
  className?: string
}

const rowClass =
  'flex min-h-12 w-full items-center gap-3.5 px-4 py-2.5 text-left transition-colors duration-150 active:bg-well [&_svg]:shrink-0'

function RowContent({ icon, label, description, trailing, chevron }: ListRowBaseProps & { chevron?: boolean }) {
  return (
    <>
      {icon && <span className="text-muted [&_svg]:size-5 [&_svg]:stroke-[1.5]">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] leading-snug tracking-[-0.01em]">{label}</span>
        {description && <span className="mt-0.5 block text-sm text-muted">{description}</span>}
      </span>
      {trailing && <span className="text-sm text-muted">{trailing}</span>}
      {chevron && <ChevronRight className="size-[18px] text-muted/70" strokeWidth={2} aria-hidden />}
    </>
  )
}

export function ListRowLink({ to, className, ...props }: ListRowBaseProps & { to: string }) {
  return (
    <Link to={to} className={cn(rowClass, className)}>
      <RowContent {...props} chevron />
    </Link>
  )
}

export function ListRowButton({ onClick, className, ...props }: ListRowBaseProps & { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn(rowClass, className)}>
      <RowContent {...props} />
    </button>
  )
}

export function ListRowStatic({ className, ...props }: ListRowBaseProps) {
  return (
    <div className={cn(rowClass, 'active:bg-transparent', className)}>
      <RowContent {...props} />
    </div>
  )
}

/** Groups rows into one rounded panel with hairline separators. */
export function ListGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="mb-7">
      {title && <h2 className="mb-1.5 px-4 text-[13px] tracking-[0.02em] text-muted uppercase">{title}</h2>}
      <div className="overflow-hidden rounded-[var(--radius-card)] bg-surface shadow-card [&>*+*]:shadow-[inset_0_0.5px_0_var(--c-line)]">
        {children}
      </div>
    </section>
  )
}
