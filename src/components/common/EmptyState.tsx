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
    <div className={cn('flex flex-col items-center rounded-[20px] bg-field px-6 py-10 text-center', className)}>
      {icon && <div className="mb-4 text-muted [&_svg]:size-11 [&_svg]:stroke-[1.25]">{icon}</div>}
      <h2 className="font-display text-[22px] leading-tight tracking-[-0.01em]">{title}</h2>
      {description && <p className="mt-2 max-w-[34ch] text-[15px] leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}
