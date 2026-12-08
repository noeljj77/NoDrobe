import type { LaundryStatus } from '@/features/clothing/options'
import { cn } from '@/utils/cn'

const STYLE: Record<LaundryStatus, { dot: string; label: string }> = {
  clean: { dot: 'bg-clean', label: 'Clean' },
  worn: { dot: 'bg-worn', label: 'Worn' },
  in_laundry: { dot: 'bg-laundry', label: 'In laundry' },
}

export function LaundryDot({ status, className }: { status: LaundryStatus; className?: string }) {
  return <span className={cn('inline-block size-2 rounded-full', STYLE[status].dot, className)} aria-hidden />
}

export function LaundryBadge({ status }: { status: LaundryStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-muted">
      <LaundryDot status={status} />
      {STYLE[status].label}
    </span>
  )
}
