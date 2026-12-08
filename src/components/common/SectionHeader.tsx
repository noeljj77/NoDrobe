import type { ReactNode } from 'react'
import { Link } from 'react-router'

interface SectionHeaderProps {
  title: string
  /** Optional link to the full list, e.g. "See all". */
  action?: { label: string; to: string }
  children?: ReactNode
}

export function SectionHeader({ title, action, children }: SectionHeaderProps) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-4">
      <h2 className="font-display text-[1.375rem] leading-tight tracking-[-0.01em]">{title}</h2>
      {action && (
        <Link to={action.to} className="text-sm text-muted underline-offset-4 active:text-text">
          {action.label}
        </Link>
      )}
      {children}
    </div>
  )
}
