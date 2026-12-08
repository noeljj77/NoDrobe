import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description?: ReactNode
  action?: ReactNode
  className?: string
}

/** An empty screen is an invitation to act: say what goes here and how to add it. */
export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-start rounded-[var(--radius-photo)] bg-well/60 px-6 py-8', className)}>
      {icon && <div className="mb-5 text-muted [&_svg]:size-7 [&_svg]:stroke-[1.25]">{icon}</div>}
      <h2 className="font-display text-2xl leading-tight tracking-[-0.01em]">{title}</h2>
      {description && <p className="mt-2 max-w-[34ch] text-[15px] leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}
