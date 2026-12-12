import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/utils/cn'

interface ListRowBaseProps {
  icon?: ReactNode
  /** Background class for the icon, drawn white on a small coloured square as in iOS Settings. */
  color?: string
  label: string
  description?: string
  /** Value or control shown on the right. */
  trailing?: ReactNode
  className?: string
}

const rowClass =
  'flex min-h-12 w-full items-center gap-3.5 px-4 py-2.5 text-left transition-colors duration-150 active:bg-well [&_svg]:shrink-0'

function RowContent({ icon, color, label, description, trailing, chevron }: ListRowBaseProps & { chevron?: boolean }) {
  return (
    <>
      {icon && (
        <span
          className={cn(
            'flex shrink-0 items-center justify-center [&_svg]:stroke-2',
            color ? cn('size-[30px] rounded-[8px] text-white [&_svg]:size-[18px]', color) : 'text-tint [&_svg]:size-[22px]',
          )}
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] leading-snug tracking-[-0.01em]">{label}</span>
        {description && <span className="mt-0.5 block text-[14px] leading-snug text-muted">{description}</span>}
      </span>
      {trailing && <span className="text-[17px] text-muted">{trailing}</span>}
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
      {title && <h2 className="mb-2 px-4 text-[15px] font-semibold text-muted">{title}</h2>}
      <div className="overflow-hidden rounded-[20px] bg-field [&>*+*]:relative [&>*+*]:before:absolute [&>*+*]:before:top-0 [&>*+*]:before:right-4 [&>*+*]:before:left-4 [&>*+*]:before:h-px [&>*+*]:before:bg-line [&>*+*]:before:content-['']">
        {children}
      </div>
    </section>
  )
}
