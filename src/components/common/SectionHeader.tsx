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
      <h2 className="font-display text-[22px] leading-tight tracking-[-0.01em]">{title}</h2>
      {action && (
        <Link to={action.to} className="-my-2 py-2 text-[17px] text-tint transition-opacity active:opacity-50">
          {action.label}
        </Link>
      )}
      {children}
    </div>
  )
}
